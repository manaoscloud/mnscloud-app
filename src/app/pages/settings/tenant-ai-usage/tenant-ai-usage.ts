import { Component, signal } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudListSummaryItem,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import { aiUsageConfig } from '../ai-usage/ai-usage';

type UsageBucket = { calls: number; errors: number };
/** `GET ai/usage/summary`: totals of the last days by key source. */
export type TenantAiUsageSummary = {
  days: number;
  totals: UsageBucket;
  bySource: { platform: UsageBucket; tenant: UsageBucket };
};

const config = defineCrud({
  ...aiUsageConfig,
  endpoint: 'ai/usage',
  pageTitle: 'tenantAi.usageTitle',
  pageDescription: 'tenantAi.usageHelp',
  columns: aiUsageConfig.columns
    .filter((column) => column.id !== 'tenant')
    .map((column) =>
      column.id === 'provider'
        ? {
            ...column,
            // Platform calls do not expose the platform provider to the tenant.
            value: (row: ConfigurableCrudRecord, translate: (key: string) => string) =>
              String(row['ProviderName'] ?? '') ||
              (row['KeySource'] === 'tenant' ? '-' : translate('Platform')),
          }
        : column,
    ),
});

/** Summary chips of the last 30 days, in the list summary of the shared CRUD page. */
export function tenantAiUsageSummaryItems(
  summary: TenantAiUsageSummary | null,
): ConfigurableCrudListSummaryItem[] {
  if (!summary) return [];
  const tooltip = 'tenantAi.calls30';
  return [
    {
      key: 'platform',
      label: 'tenantAi.platformCalls',
      value: summary.bySource.platform.calls,
      chipClass: 'chip-info',
      tooltip,
    },
    {
      key: 'tenant',
      label: 'tenantAi.ownCalls',
      value: summary.bySource.tenant.calls,
      chipClass: 'chip-success',
      tooltip,
    },
    {
      key: 'errors',
      label: 'tenantAi.failures',
      value: summary.totals.errors,
      chipClass: summary.totals.errors ? 'chip-failed' : 'chip-skipped',
      tooltip,
    },
  ];
}

@Component({
  selector: 'app-tenant-ai-usage',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class TenantAiUsagePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly summary = signal<TenantAiUsageSummary | null>(null);
  constructor() {
    super(config);
  }

  override listSummary(): readonly ConfigurableCrudListSummaryItem[] {
    return tenantAiUsageSummaryItems(this.summary());
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const [items] = await Promise.all([
      super.fetchItems(filters, abortSignal),
      // The summary is optional: the call log stays usable when it fails.
      this.api
        .get<{ data: TenantAiUsageSummary }>('ai/usage/summary?days=30')
        .then((response) => this.summary.set(response.data?.bySource ? response.data : null))
        .catch(() => this.summary.set(null)),
    ]);
    return items;
  }
}
