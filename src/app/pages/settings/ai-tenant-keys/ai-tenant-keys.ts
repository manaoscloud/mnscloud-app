import { Component, computed, inject, resource, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { DetailPageComponent } from '../../../shared/pages/detail-page';
import { aiProviderKindLabel } from '../ai-providers/ai-providers';
import { PROVIDER_HEALTH_OPTIONS } from '../platform-provider-crud';
import { POLICY_MODE_OPTIONS } from '../tenant-ai/tenant-ai.service';

export type RawFailingTenantProvider = Record<string, unknown>;

export type FailingTenantProviderRow = {
  id: string;
  TenantUUID: string;
  TenantName: string;
  ProviderName: string;
  Kind: string;
  ConsecutiveFailures: number;
  LastHealthStatus: string;
  LastHealthAt: string | null;
  LastHealthError: string;
};

type FailingProvidersResponse = {
  data?: RawFailingTenantProvider[] | { items?: RawFailingTenantProvider[] };
};

/** Normalizes `/system/ai/tenant-keys/failing` items for the global table (never includes keys). */
export function normalizeFailingProviders(
  response: FailingProvidersResponse | null | undefined,
): FailingTenantProviderRow[] {
  const data = response?.data;
  const rows = Array.isArray(data) ? data : (data?.items ?? []);
  return rows.map((row, index) => {
    const tenantUUID = String(
      row['TenantUUID'] ?? row['EnvironmentUUID'] ?? row['tenantUUID'] ?? '',
    );
    const tenantName = String(
      row['TenantName'] ?? row['EnvironmentName'] ?? row['tenantName'] ?? '',
    );
    const providerName = String(
      row['ProviderName'] ?? row['Name'] ?? row['providerName'] ?? row['name'] ?? '',
    );
    const kind = String(
      row['Kind'] ?? row['ProviderKind'] ?? row['kind'] ?? row['providerKind'] ?? '',
    );
    const failures =
      Number(
        row['ConsecutiveFailures'] ??
          row['Failures'] ??
          row['consecutiveFailures'] ??
          row['failures'] ??
          0,
      ) || 0;
    const status = String(row['LastHealthStatus'] ?? row['lastHealthStatus'] ?? 'failed');
    const lastHealthAtRaw = row['LastHealthAt'] ?? row['lastHealthAt'];
    const lastHealthError = String(row['LastHealthError'] ?? row['lastHealthError'] ?? '');
    const uuid = String(
      row['AiTenantProviderUUID'] ??
        row['ProviderUUID'] ??
        row['aiTenantProviderUUID'] ??
        row['providerUUID'] ??
        '',
    );
    return {
      id: uuid || `${tenantUUID}:${providerName}:${index}`,
      TenantUUID: tenantUUID,
      TenantName: tenantName,
      ProviderName: providerName,
      Kind: kind,
      ConsecutiveFailures: failures,
      LastHealthStatus: status,
      LastHealthAt: lastHealthAtRaw ? String(lastHealthAtRaw) : null,
      LastHealthError: lastHealthError,
    };
  });
}

export const failingTenantProvidersTable = defineGlobalTable({
  key: 'system/ai/tenant-keys/failing',
  uuidField: 'id',
  emptyLabel: 'tenantAi.noFailingProviders',
  columns: [
    {
      id: 'tenant',
      field: 'TenantName',
      label: 'Tenant',
      kind: 'identity',
      detail: (row) => String(row['TenantUUID'] ?? ''),
    },
    {
      id: 'provider',
      field: 'ProviderName',
      label: 'Provider',
      kind: 'related',
      detail: (row, translate) => translate(aiProviderKindLabel(row['Kind'])),
    },
    {
      id: 'failures',
      field: 'ConsecutiveFailures',
      label: 'tenantAi.failures',
      kind: 'number',
    },
    {
      id: 'health',
      field: 'LastHealthStatus',
      label: 'Connection',
      kind: 'status',
      options: PROVIDER_HEALTH_OPTIONS,
      translateValue: true,
      chipClass: (value) =>
        value === 'healthy' ? 'chip-success' : value === 'failed' ? 'chip-failed' : 'chip-skipped',
    },
    {
      id: 'reason',
      field: 'LastHealthError',
      label: 'Failure reason',
      width: 'xl',
      value: (row) => String(row['LastHealthError'] ?? '') || '-',
    },
    { id: 'tested', field: 'LastHealthAt', label: 'Last test', kind: 'datetime' },
  ],
});

export function tenantKeysOverviewTable() {
  return defineGlobalTable({
    key: 'system/ai/tenant-keys',
    endpoint: 'system/ai/tenant-keys',
    uuidField: 'TenantUUID',
    emptyLabel: 'No records found.',
    serverSidePagination: true,
    columns: [
      {
        id: 'tenant',
        field: 'TenantName',
        label: 'Tenant',
        kind: 'identity',
        detail: (row) => String(row['TenantUUID'] ?? ''),
      },
      {
        id: 'mode',
        field: 'Mode',
        label: 'tenantAi.mode',
        options: POLICY_MODE_OPTIONS,
        translateValue: true,
      },
      { id: 'fallback', field: 'FallbackOnError', label: 'tenantAi.fallback', kind: 'boolean' },
      { id: 'providers', field: 'ProvidersCount', label: 'tenantAi.providers', kind: 'number' },
      { id: 'failed', field: 'FailedProviders', label: 'tenantAi.failures', kind: 'number' },
      { id: 'calls', field: 'TenantCallsLast30Days', label: 'tenantAi.calls30', kind: 'number' },
    ],
  });
}

// crud-template-exempt: read-only master overview of tenant AI keys and failing providers using DetailPageComponent and mns-global-table
@Component({
  selector: 'app-ai-tenant-keys',
  standalone: true,
  imports: [DetailPageComponent, GlobalTableComponent, TranslocoPipe],
  templateUrl: './ai-tenant-keys.html',
})
export class AiTenantKeysPage {
  private readonly api = inject(ApiService);
  private readonly overviewRefresh = signal(0);

  readonly failingTable = failingTenantProvidersTable;
  readonly overviewTable = computed(() => {
    this.overviewRefresh();
    return tenantKeysOverviewTable();
  });

  readonly failing = resource({
    defaultValue: [] as FailingTenantProviderRow[],
    loader: async () => {
      const response = await this.api.get<FailingProvidersResponse>(
        'system/ai/tenant-keys/failing',
        { timeout: 30000 },
      );
      return normalizeFailingProviders(response);
    },
  });

  readonly failingRows = computed(() => this.failing.value());

  reload(): void {
    this.overviewRefresh.update((value) => value + 1);
    this.failing.reload();
  }
}
