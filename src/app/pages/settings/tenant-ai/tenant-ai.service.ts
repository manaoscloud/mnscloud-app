import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../../services/api.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

export type AiModel = { id: string; label: string };
export type TenantAiPolicy = {
  mode: 'platform' | 'own_with_fallback' | 'own_only';
  fallbackOnError: boolean;
  defaultProviderUUID: string | null;
  maxCallsPerHour: number | null;
};
export const PLATFORM_POLICY: TenantAiPolicy = {
  mode: 'platform', fallbackOnError: false, defaultProviderUUID: null, maxCallsPerHour: null,
};
export const KEY_SOURCE_OPTIONS = [
  { value: 'platform', label: 'Platform' }, { value: 'tenant', label: 'tenantAi.own' },
];
export const POLICY_MODE_OPTIONS = [
  { value: 'platform', label: 'tenantAi.platformOnly' },
  { value: 'own_with_fallback', label: 'tenantAi.withFallback' },
  { value: 'own_only', label: 'tenantAi.ownOnly' },
];
export function tenantAiError(error: unknown): string | null {
  const body = (error as { error?: { code?: string; error?: string } })?.error;
  const code = body?.code || body?.error?.split(':')[0];
  if (['AI_TENANT_NOT_CONFIGURED','AI_TENANT_KEY_INVALID','AI_TENANT_QUOTA','AI_TENANT_RATE_LIMIT','AI_TENANT_TEST_LIMIT'].includes(code ?? '')) return `tenantAi.errors.${code}`;
  return body?.error === 'AI tenant keys are not contracted' ? 'tenantAi.notContracted' : null;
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
  async features(): Promise<ConfigurableCrudRecord[]> {
    const response = await this.api.get<{data: {items: ConfigurableCrudRecord[]}}>('ai/features');
    return response.data.items;
  }
  async models(providerUUID: string, kind?: string, apiKey?: string): Promise<AiModel[]> {
    const response = apiKey
      ? await this.api.post<{data: {items: AiModel[]}}>('ai/providers/models', {kind, apiKey})
      : await this.api.get<{data: {items: AiModel[]}}>(`ai/providers/${encodeURIComponent(providerUUID)}/models`);
    return response.data.items;
  }
}
