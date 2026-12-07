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
export const POLICY_MODE_OPTIONS = [
  { value: 'platform', label: 'tenantAi.platformOnly' },
  { value: 'own_with_fallback', label: 'tenantAi.withFallback' },
  { value: 'own_only', label: 'tenantAi.ownOnly' },
];
export { tenantAiError } from '../../../shared/ai/tenant-ai-error';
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
