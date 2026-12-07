import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import {
  type DashboardRecord,
  DashboardRecordListComponent,
} from '../../../shared/dashboard/dashboard-record-list';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';
import { aiFeatureLabel } from '../ai-features/ai-features';
import { aiProviderKindLabel } from '../ai-providers/ai-providers';

/** Window of the dashboard (fixed: stated in the panel descriptions). */
export const AI_DASHBOARD_DAYS = 30;

export type AiUsageGroup = {
  feature: string;
  providerName: string | null;
  providerKind: string;
  model: string;
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  cacheHitRate: number;
  cacheSavingsUsd: number | null;
  avgLatencyMs: number | null;
  lastCallAt: string | null;
  estimatedCostUsd: number | null;
  costPerCallUsd: number | null;
};

export type AiUsageTip = {
  code: string;
  severity: 'warning' | 'saving' | 'info';
  feature: string;
  model: string;
  params: Record<string, string | number>;
  savingUsd: number | null;
};

export type AiUsageBySource = {
  feature?: string;
  Feature?: string;
  keySource?: string;
  KeySource?: string;
  calls?: number;
  Calls?: number;
  errors?: number;
  Errors?: number;
  fallbacks?: number;
  Fallbacks?: number;
  inputTokens?: number;
  InputTokens?: number;
  outputTokens?: number;
  OutputTokens?: number;
  estimatedCostUsd?: number | null;
  EstimatedCostUsd?: number | null;
  distinctTenants?: number;
  DistinctTenants?: number;
  tenants?: number;
  Tenants?: number;
};

export type AiUsageBySourceRow = {
  id: string;
  feature: string;
  keySource: string;
  calls: number;
  errors: number;
  fallbacks: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  distinctTenants: number;
};

export type AiUsageSummary = {
  days: number;
  priceCatalogDate: string;
  totals: {
    calls: number;
    errors: number;
    errorRate: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    costCoverage: number;
    avgLatencyMs: number | null;
    cacheHitRate: number;
    cacheSavingsUsd: number;
    tenantKeyCalls?: number;
    fallbackCalls?: number;
    fallbackRate?: number;
  };
  groups: AiUsageGroup[];
  bySource?: AiUsageBySource[];
  tips: AiUsageTip[];
};

/** Normalizes `bySource` rows from the summary endpoint into flat rows for the global table. */
export function normalizeBySourceRows(
  rows: readonly AiUsageBySource[] | null | undefined,
): AiUsageBySourceRow[] {
  return (rows ?? []).map((row, index) => {
    const feature = String(row.feature ?? row.Feature ?? '');
    const keySource = String(row.keySource ?? row.KeySource ?? 'platform');
    const rawCost = row.estimatedCostUsd ?? row.EstimatedCostUsd;
    return {
      id: `${feature}:${keySource}:${index}`,
      feature,
      keySource,
      calls: Number(row.calls ?? row.Calls ?? 0) || 0,
      errors: Number(row.errors ?? row.Errors ?? 0) || 0,
      fallbacks: Number(row.fallbacks ?? row.Fallbacks ?? 0) || 0,
      inputTokens: Number(row.inputTokens ?? row.InputTokens ?? 0) || 0,
      outputTokens: Number(row.outputTokens ?? row.OutputTokens ?? 0) || 0,
      estimatedCostUsd:
        rawCost === null || rawCost === undefined || Number.isNaN(Number(rawCost))
          ? null
          : Number(rawCost),
      distinctTenants:
        Number(row.distinctTenants ?? row.DistinctTenants ?? row.tenants ?? row.Tenants ?? 0) || 0,
    };
  });
}

/** Normalizes tip interpolation params across insight codes (including BYOK operational tips). */
export function normalizeTipParams(
  tip: AiUsageTip,
  totals?: AiUsageSummary['totals'] | null,
): Record<string, string | number> {
  const params: Record<string, string | number> = { ...tip.params, model: tip.model };
  if (tip.code === 'AI_TIP_TENANT_KEYS_FAILING') {
    params['count'] =
      tip.params['count'] ?? tip.params['failingCount'] ?? tip.params['providers'] ?? 0;
  } else if (tip.code === 'AI_TIP_FALLBACK_HIGH') {
    const directPercent = tip.params['percent'] ?? tip.params['fallbackPercent'];
    const rawRate = tip.params['rate'] ?? tip.params['fallbackRate'];
    const percent =
      directPercent != null
        ? Number(directPercent)
        : rawRate != null
          ? Number(rawRate) <= 1
            ? Math.round(Number(rawRate) * 100)
            : Math.round(Number(rawRate))
          : totals?.fallbackRate != null
            ? Math.round(totals.fallbackRate * 100)
            : 0;
    params['percent'] = percent;
    params['fallbacks'] =
      tip.params['fallbacks'] ??
      tip.params['fallbackCalls'] ??
      tip.params['count'] ??
      totals?.fallbackCalls ??
      0;
    params['calls'] =
      tip.params['calls'] ??
      tip.params['total'] ??
      tip.params['tenantPolicyCalls'] ??
      tip.params['tenantCalls'] ??
      (totals?.tenantKeyCalls ?? 0) + (totals?.fallbackCalls ?? 0);
  }
  return params;
}

/** USD with cents, or a few more digits for sub-cent amounts. */
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const digits = value !== 0 && Math.abs(value) < 0.01 ? 4 : 2;
  return `US$ ${value.toFixed(digits)}`;
}

/** Compact token count (1.2k, 3.4M). */
export function formatTokens(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

const TIP_TONE: Record<AiUsageTip['severity'], DashboardRecord['tone']> = {
  warning: 'danger',
  saving: 'running',
  info: 'skipped',
};
const TIP_STATUS: Record<AiUsageTip['severity'], string> = {
  warning: 'Attention',
  saving: 'Saving',
  info: 'Information',
};

const KEY_SOURCE_OPTIONS = [
  { value: 'platform', label: 'Platform' },
  { value: 'tenant', label: 'tenantAi.allowed' },
];

export const aiUsageBySourceTable = defineGlobalTable({
  key: 'system/ai/usage/by-source',
  uuidField: 'id',
  emptyLabel: 'No AI calls in the last 30 days.',
  columns: [
    {
      id: 'source',
      field: 'keySource',
      label: 'tenantAi.source',
      kind: 'status',
      options: KEY_SOURCE_OPTIONS,
      translateValue: true,
      chipClass: (value) => (value === 'tenant' ? 'chip-success' : 'chip-skipped'),
    },
    {
      id: 'feature',
      field: 'feature',
      label: 'Feature',
      kind: 'identity',
      value: (row, translate) => translate(aiFeatureLabel(row['feature'])),
      detail: (row) => String(row['feature'] ?? ''),
    },
    { id: 'calls', field: 'calls', label: 'Calls', kind: 'number' },
    { id: 'errors', field: 'errors', label: 'tenantAi.errors', kind: 'number' },
    { id: 'fallbacks', field: 'fallbacks', label: 'tenantAi.fallbacks', kind: 'number' },
    { id: 'tenants', field: 'distinctTenants', label: 'Tenants', kind: 'number', optional: true },
    {
      id: 'tokens',
      field: 'inputTokens',
      label: 'Tokens (input / output)',
      optional: true,
      value: (row) =>
        `${formatTokens(Number(row['inputTokens'] ?? 0))} / ${formatTokens(Number(row['outputTokens'] ?? 0))}`,
    },
    {
      id: 'cost',
      field: 'estimatedCostUsd',
      label: 'Estimated cost',
      value: (row) => formatUsd(row['estimatedCostUsd'] as number | null | undefined),
    },
  ],
});

/** Settings › AI › Dashboard: AI usage, estimated cost and where to save, from the usage log. */
@Component({
  selector: 'app-ai-dashboard',
  standalone: true,
  imports: [
    DashboardPageComponent,
    DashboardRecordListComponent,
    GlobalTableComponent,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './ai-dashboard.html',
})
export class AiDashboardPage {
  private readonly api = inject(ApiService);
  private readonly transloco = inject(TranslocoService);
  readonly bySourceTable = aiUsageBySourceTable;

  readonly dashboard = dashboardResource({
    defaultValue: null as AiUsageSummary | null,
    loader: async () => {
      const response = await this.api.get<{ data: AiUsageSummary }>(
        `system/ai/usage/summary?days=${AI_DASHBOARD_DAYS}`,
        { timeout: 30000 },
      );
      return response.data;
    },
  });

  readonly metrics = computed(() => {
    const totals = this.dashboard.value()?.totals;
    return [
      { label: 'Calls', value: totals ? String(totals.calls) : '—', hint: '' },
      {
        label: 'Estimated cost',
        value: totals ? formatUsd(totals.estimatedCostUsd) : '—',
        hint:
          totals && totals.costCoverage < 1
            ? 'Some models have no catalog price'
            : 'List prices; the provider invoice prevails',
      },
      {
        label: 'Tokens (input / output)',
        value: totals
          ? `${formatTokens(totals.inputTokens)} / ${formatTokens(totals.outputTokens)}`
          : '—',
        hint: '',
      },
      {
        label: 'Error rate',
        value: totals ? `${(totals.errorRate * 100).toFixed(1)}%` : '—',
        hint: totals ? `${totals.errors}` : '',
      },
      {
        label: 'Average latency',
        value: totals?.avgLatencyMs != null ? `${(totals.avgLatencyMs / 1000).toFixed(1)} s` : '—',
        hint: '',
      },
      {
        label: 'Saved with prompt cache',
        value: totals ? formatUsd(totals.cacheSavingsUsd) : '—',
        hint: totals
          ? `${(totals.cacheHitRate * 100).toFixed(0)}% ${this.t('of input from cache')}`
          : '',
      },
      {
        label: 'tenantAi.tenantKeyCalls',
        value: totals?.tenantKeyCalls != null ? String(totals.tenantKeyCalls) : '—',
        hint:
          totals && totals.calls > 0 && totals.tenantKeyCalls != null
            ? `${((totals.tenantKeyCalls / totals.calls) * 100).toFixed(1)}%`
            : '',
      },
      {
        label: 'tenantAi.fallbackRate',
        value: totals?.fallbackRate != null ? `${(totals.fallbackRate * 100).toFixed(1)}%` : '—',
        hint: totals?.fallbackCalls != null ? String(totals.fallbackCalls) : '',
      },
    ];
  });

  readonly bySourceRows = computed(() => normalizeBySourceRows(this.dashboard.value()?.bySource));

  readonly consumption = computed<DashboardRecord[]>(() =>
    (this.dashboard.value()?.groups ?? []).map((group) => {
      const errorRate = group.calls ? group.errors / group.calls : 0;
      return {
        id: `${group.feature}:${group.model}:${group.providerName ?? ''}`,
        name: this.t(aiFeatureLabel(group.feature)),
        meta: `${group.providerName ?? this.t(aiProviderKindLabel(group.providerKind))} · ${group.model}`,
        status: errorRate >= 0.05 ? 'With errors' : 'Healthy',
        tone: errorRate >= 0.05 ? 'danger' : 'success',
        details: [
          { label: 'Calls', value: String(group.calls) },
          { label: 'Estimated cost', value: formatUsd(group.estimatedCostUsd) },
          { label: 'Cost per call', value: formatUsd(group.costPerCallUsd) },
          {
            label: 'Tokens (input / output)',
            value: `${formatTokens(group.inputTokens)} / ${formatTokens(group.outputTokens)}`,
          },
          {
            label: 'Average latency',
            value: group.avgLatencyMs != null ? `${(group.avgLatencyMs / 1000).toFixed(1)} s` : '—',
          },
          {
            label: 'Prompt cache',
            value: `${(group.cacheHitRate * 100).toFixed(0)}% · ${formatUsd(group.cacheSavingsUsd)}`,
          },
          { label: 'Last call', value: group.lastCallAt ?? '', format: 'datetime' },
        ],
      };
    }),
  );

  readonly improvements = computed<DashboardRecord[]>(() => {
    const totals = this.dashboard.value()?.totals;
    return (this.dashboard.value()?.tips ?? []).map((tip, index) => ({
      id: `${tip.code}:${tip.feature}:${tip.model}:${index}`,
      name: this.t(`aiTip.${tip.code}`, normalizeTipParams(tip, totals)),
      meta: [tip.feature ? this.t(aiFeatureLabel(tip.feature)) : '', tip.model || '']
        .filter(Boolean)
        .join(' · '),
      status: TIP_STATUS[tip.severity],
      tone: TIP_TONE[tip.severity],
      details: tip.savingUsd
        ? [{ label: 'Estimated saving', value: formatUsd(tip.savingUsd) }]
        : [],
    }));
  });

  private t(key: string, params?: Record<string, unknown>): string {
    return this.transloco.translate(key, params);
  }
}
