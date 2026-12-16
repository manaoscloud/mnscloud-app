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
export type TenantAiSection = 'policy' | 'providers' | 'features' | 'usage';
export const TENANT_AI_SECTIONS: ReadonlyArray<{ id: TenantAiSection; label: string }> = [
  { id: 'policy', label: 'tenantAi.policy' },
  { id: 'providers', label: 'tenantAi.providers' },
  { id: 'features', label: 'tenantAi.features' },
  { id: 'usage', label: 'tenantAi.usage' },
];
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
export type AiFeatureNeed = 'speech' | 'tools' | 'json_schema';
/** What a feature needs from a provider, as the API judges a binding. */
export function aiFeatureNeed(feature: ConfigurableCrudRecord): AiFeatureNeed {
  if (String(feature['capability'] ?? feature['Capability'] ?? '') === 'speech') return 'speech';
  const flag = feature['agentic'] ?? feature['Agentic'];
  const agentic =
    flag !== undefined && flag !== null
      ? flag === true || Number(flag) === 1
      : AGENTIC_AI_FEATURES.includes(String(feature['code'] ?? feature['Code'] ?? ''));
  return agentic ? 'tools' : 'json_schema';
}
/**
 * Same capability rules as the API (400 `AI provider cannot serve this feature`): speech only on
 * kind `openai`; `azure_openai` serves every text feature; `openai_compatible` needs an active
 * catalog endpoint with `SupportsTools` (agentic) or `SupportsJsonSchema` (other text); the other
 * official kinds serve text and agentic features.
 */
export function providerServesFeature(
  provider: ConfigurableCrudRecord,
  feature: ConfigurableCrudRecord,
  endpoints: readonly AiCompatibleEndpoint[],
): boolean {
  const kind = String(provider['Kind'] ?? provider['kind'] ?? '');
  const need = aiFeatureNeed(feature);
  if (need === 'speech') return kind === 'openai';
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
  ): Promise<AiModel[]> {
    const response = apiKey
      ? await this.api.post<{ data: { items: AiModel[] } }>('ai/providers/models', {
          kind,
          apiKey,
          ...(compatibleEndpointCode ? { compatibleEndpointCode } : {}),
        })
      : await this.api.get<{ data: { items: AiModel[] } }>(
          `ai/providers/${encodeURIComponent(providerUUID)}/models`,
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
