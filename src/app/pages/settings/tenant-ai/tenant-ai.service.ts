import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../../services/api.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

export type AiModel = { id: string; label: string };
export type AiCompatibleEndpoint = {
  code: string;
  name: string;
  host: string;
  supportsJsonSchema: boolean;
  supportsTools: boolean;
};
export type TenantAiPolicy = {
  mode: 'platform' | 'own_with_fallback' | 'own_only';
  fallbackOnError: boolean;
  defaultProviderUUID: string | null;
  maxCallsPerHour: number | null;
};
export const PLATFORM_POLICY: TenantAiPolicy = {
  mode: 'platform',
  fallbackOnError: false,
  defaultProviderUUID: null,
  maxCallsPerHour: null,
};
export const KEY_SOURCE_OPTIONS = [
  { value: 'platform', label: 'Platform' },
  { value: 'tenant', label: 'tenantAi.own' },
];
/** Chip of a key source: own key in the success palette, platform in the info palette. */
export function keySourceChipClass(value: unknown): string {
  return value === 'tenant' ? 'chip-success' : value === 'platform' ? 'chip-info' : '';
}
function pick(row: ConfigurableCrudRecord, ...keys: string[]): unknown {
  for (const key of keys) if (row[key] !== undefined && row[key] !== null) return row[key];
  return undefined;
}
/**
 * One `GET ai/features` row in the shape the Features page reads. The API returns the procedure
 * columns (`Code`, `Name`, `Capability`, `KeySource`, `ResolveReason`, `BindingUUID`, ...); the
 * matching `GET ai/feature-bindings` row (by feature code) completes the binding for the form.
 */
export function normalizeTenantAiFeature(
  row: ConfigurableCrudRecord,
  bindings: readonly ConfigurableCrudRecord[] = [],
): ConfigurableCrudRecord {
  const code = String(pick(row, 'code', 'Code') ?? '');
  const summary = (row['binding'] as ConfigurableCrudRecord | null | undefined) ?? null;
  const bindingUUID = String(pick(row, 'BindingUUID') ?? summary?.['uuid'] ?? '');
  const stored =
    bindings.find((item) => bindingUUID && item['AiTenantFeatureBindingUUID'] === bindingUUID) ??
    bindings.find((item) => String(item['Feature'] ?? '') === code);
  const uuid = bindingUUID || String(stored?.['AiTenantFeatureBindingUUID'] ?? '');
  return {
    ...row,
    code,
    name: String(pick(row, 'name', 'Name') ?? code),
    capability: String(pick(row, 'capability', 'Capability') ?? 'text'),
    effectiveSource: String(pick(row, 'effectiveSource', 'KeySource') ?? 'platform'),
    resolveReason: String(pick(row, 'resolveReason', 'ResolveReason') ?? 'policy_platform'),
    binding: uuid
      ? {
          ...summary,
          uuid,
          providerUUID:
            pick(row, 'ProviderUUID') ??
            summary?.['providerUUID'] ??
            stored?.['AiTenantProviderAtpUUID'],
          providerName: stored?.['ProviderName'] ?? summary?.['providerName'] ?? null,
          model: pick(row, 'Model') ?? summary?.['model'] ?? stored?.['Model'] ?? null,
          ...(stored
            ? {
                revision: stored['Revision'],
                maxOutputTokens: stored['MaxOutputTokens'],
                maxCallsPerHour: stored['MaxCallsPerHour'],
                promptCache: stored['PromptCache'],
                promptCacheTtl: stored['PromptCacheTtl'],
                voice: stored['Voice'],
                voiceInstructions: stored['VoiceInstructions'],
              }
            : {}),
        }
      : null,
  };
}
export const POLICY_MODE_OPTIONS = [
  { value: 'platform', label: 'tenantAi.platformOnly' },
  { value: 'own_with_fallback', label: 'tenantAi.withFallback' },
  { value: 'own_only', label: 'tenantAi.ownOnly' },
];
export { tenantAiError } from '../../../shared/ai/tenant-ai-error';
/**
 * Features that run a tool loop. Mirrors the API `featureIsAgentic` (features with
 * `maxAgentSteps`); a feature row that carries `agentic`/`Agentic` wins over this list.
 */
export const AGENTIC_AI_FEATURES: readonly string[] = [
  'app.assistant.data',
  'app.assistant.portal',
  'support.remote.assist',
  'support.remote.assist.scope',
  'isp.conversations.agent',
  'isp.portal.assistant',
];
export type AiFeatureNeed = 'speech' | 'transcription' | 'tools' | 'json_schema';
/** What a feature needs from a provider, as the API judges a binding. */
export function aiFeatureNeed(feature: ConfigurableCrudRecord): AiFeatureNeed {
  const capability = String(feature['capability'] ?? feature['Capability'] ?? '');
  if (capability === 'speech') return 'speech';
  if (capability === 'transcription') return 'transcription';
  const flag = feature['agentic'] ?? feature['Agentic'];
  const agentic =
    flag !== undefined && flag !== null
      ? flag === true || Number(flag) === 1
      : AGENTIC_AI_FEATURES.includes(String(feature['code'] ?? feature['Code'] ?? ''));
  return agentic ? 'tools' : 'json_schema';
}
/**
 * Same capability rules as the API (400 `AI provider cannot serve this feature`): speech and
 * transcription only on kind `openai`; `azure_openai` serves every text feature;
 * `openai_compatible` needs an active catalog endpoint with `SupportsTools` (agentic) or
 * `SupportsJsonSchema` (other text); the other official kinds serve text and agentic features.
 */
export function providerServesFeature(
  provider: ConfigurableCrudRecord,
  feature: ConfigurableCrudRecord,
  endpoints: readonly AiCompatibleEndpoint[],
): boolean {
  const kind = String(provider['Kind'] ?? provider['kind'] ?? '');
  const need = aiFeatureNeed(feature);
  if (need === 'speech' || need === 'transcription') return kind === 'openai';
  if (kind === 'azure_openai') return true;
  if (kind === 'openai_compatible') {
    const code = String(
      provider['CompatibleEndpointCode'] ?? provider['compatibleEndpointCode'] ?? '',
    ).toLowerCase();
    const endpoint = endpoints.find((entry) => entry.code.toLowerCase() === code);
    if (!code || !endpoint) return false;
    return need === 'tools' ? endpoint.supportsTools : endpoint.supportsJsonSchema;
  }
  return kind === 'openai' || kind === 'anthropic' || kind === 'gemini';
}
/** Tenant endpoints only; session ownership is enforced by the API. Keys stay in memory. */
@Injectable({ providedIn: 'root' })
export class TenantAiService {
  private readonly api = inject(ApiService);
  async policy(): Promise<TenantAiPolicy> {
    const response = await this.api.get<{ data: TenantAiPolicy }>('ai/policy');
    return response.data;
  }
  async savePolicy(policy: TenantAiPolicy): Promise<TenantAiPolicy> {
    const response = await this.api.put<{ data: TenantAiPolicy }>('ai/policy', policy);
    return response.data;
  }
  /** Active tenant providers (binding candidates). */
  async activeProviders(): Promise<ConfigurableCrudRecord[]> {
    const response = await this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>(
      'ai/providers?status=1&limit=100',
    );
    return response.data.items;
  }
  async features(): Promise<ConfigurableCrudRecord[]> {
    const response = await this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>(
      'ai/features',
    );
    return response.data.items;
  }
  async models(
    providerUUID: string,
    kind?: string,
    apiKey?: string,
    compatibleEndpointCode?: string,
    capability?: 'text' | 'speech' | 'transcription',
  ): Promise<AiModel[]> {
    const query = capability ? `?capability=${encodeURIComponent(capability)}` : '';
    const response = apiKey
      ? await this.api.post<{ data: { items: AiModel[] } }>(`ai/providers/models${query}`, {
          kind,
          apiKey,
          ...(compatibleEndpointCode ? { compatibleEndpointCode } : {}),
        })
      : await this.api.get<{ data: { items: AiModel[] } }>(
          `ai/providers/${encodeURIComponent(providerUUID)}/models${query}`,
        );
    return response.data.items;
  }
  /** Active master-approved OpenAI-compatible endpoints the tenant may pick (never a typed URL). */
  async compatibleEndpoints(): Promise<AiCompatibleEndpoint[]> {
    const response = await this.api.get<{
      data?: ConfigurableCrudRecord[] | { items?: ConfigurableCrudRecord[] };
    }>('ai/compatible-endpoints');
    const data = response.data;
    const rows = Array.isArray(data) ? data : (data?.items ?? []);
    return rows
      .map((row) => ({
        code: String(row['Code'] ?? row['code'] ?? ''),
        name: String(row['Name'] ?? row['name'] ?? row['Code'] ?? row['code'] ?? ''),
        host: String(row['Host'] ?? row['host'] ?? ''),
        supportsJsonSchema: Number(row['SupportsJsonSchema'] ?? row['supportsJsonSchema']) === 1,
        supportsTools: Number(row['SupportsTools'] ?? row['supportsTools']) === 1,
      }))
      .filter((endpoint) => endpoint.code);
  }
}
