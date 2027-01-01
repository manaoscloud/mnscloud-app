import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { RouteScopeService } from '../../../core/scope/route-scope';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { TrendChartComponent, TrendPoint, TrendSeries } from '../../../shared/charts/trend-chart';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import { LogsCostRatesPage } from './rates';

type UsageRow = {
  key: string;
  day: string;
  tier: string;
  accountUUID?: string | null;
  accountName?: string | null;
  bytes: number;
  events: number;
  gb: number;
};
type UsageSummary = { day: string; tier: string; bytes: number; events: number; gb?: number };
type UsageResponse = {
  rows?: UsageRow[];
  items?: UsageRow[];
  total?: number;
  summary?: UsageSummary[];
};
export type CostModelRow = {
  tier: string;
  tierDays?: number | null;
  cpuSecondsPerGB: number | null;
  physicalBytesPerGB: number | null;
  costPerGB: number | null;
  sampleSize?: number | null;
  windowStart: string | null;
  windowEnd: string | null;
  currency?: string | null;
  cpuCoreHourCost?: number | null;
  storageGiBDayCost?: number | null;
  overheadPercent?: number | null;
  methodology?: string | null;
};

const tiers = ['7d', '30d', '90d', '365d'] as const;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function defaultFrom(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 29);
  return isoDay(date);
}

function numberValue(value: unknown): number {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
}

export function normalizeCostModel(data: unknown): CostModelRow[] {
  if (!Array.isArray(data)) return [];
  return data.map((row) => {
    const item = (row ?? {}) as Record<string, unknown>;
    return {
      tier: String(item['tier'] ?? ''),
      tierDays: item['tierDays'] == null ? null : numberValue(item['tierDays']),
      cpuSecondsPerGB:
        item['cpuSecondsPerGB'] == null ? null : numberValue(item['cpuSecondsPerGB']),
      physicalBytesPerGB:
        item['physicalBytesPerGB'] == null ? null : numberValue(item['physicalBytesPerGB']),
      costPerGB: item['costPerGB'] == null ? null : numberValue(item['costPerGB']),
      sampleSize: item['sampleSize'] == null ? null : numberValue(item['sampleSize']),
      windowStart: item['windowStart'] == null ? null : String(item['windowStart']),
      windowEnd: item['windowEnd'] == null ? null : String(item['windowEnd']),
      currency: item['currency'] == null ? null : String(item['currency']),
      cpuCoreHourCost:
        item['cpuCoreHourCost'] == null ? null : numberValue(item['cpuCoreHourCost']),
      storageGiBDayCost:
        item['storageGiBDayCost'] == null ? null : numberValue(item['storageGiBDayCost']),
      overheadPercent:
        item['overheadPercent'] == null ? null : numberValue(item['overheadPercent']),
      methodology: item['methodology'] == null ? null : String(item['methodology']),
    };
  });
}

export function costModelHasRate(rows: CostModelRow[]): boolean {
  return rows.some(
    (row) =>
      row.costPerGB !== null ||
      row.currency != null ||
      row.cpuCoreHourCost != null ||
      row.storageGiBDayCost != null ||
      row.overheadPercent != null,
  );
}

export function hasResourceError(error: unknown): boolean {
  return error !== null && error !== undefined;
}

export function fillUsageTrend(
  summary: UsageSummary[],
  from: string,
  to: string,
  byTier: boolean,
): TrendPoint[] {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
  const points: TrendPoint[] = [];
  for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const day = isoDay(cursor);
    const values: Record<string, number> = { total: 0 };
    for (const row of summary.filter((item) => item.day === day)) {
      const gb = numberValue(row.gb ?? numberValue(row.bytes) / 1_000_000_000);
      values['total'] += gb;
      if (byTier) values[row.tier] = (values[row.tier] ?? 0) + gb;
    }
    points.push({ day, values });
  }
  return points;
}

@Component({
  selector: 'app-logs-usage',
  standalone: true,
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslocoPipe,
    GlobalTableComponent,
    TrendChartComponent,
    PageShellComponent,
    LogsCostRatesPage,
  ],
  templateUrl: './usage.html',
})
export class LogsUsagePage {
  private readonly api = inject(ApiService);
  private readonly routeScope = inject(RouteScopeService);
  private readonly i18n = inject(AppI18nService);
  readonly platform = this.routeScope.isPlatform();
  readonly from = signal(defaultFrom());
  readonly to = signal(isoDay(new Date()));
  readonly account = signal('');
  readonly tier = signal('');
  readonly byTier = signal(false);
  readonly language = computed(() => this.i18n.language());
  readonly hasError = hasResourceError;
  readonly formatGb = (value: number) => value.toFixed(2);

  readonly accounts = resource({
    defaultValue: [] as { uuid: string; name: string }[],
    loader: async () => {
      const response = await this.api.get<{ data?: { items?: Record<string, unknown>[] } }>(
        'logs/accounts?limit=500&offset=0',
      );
      return (response.data?.items ?? [])
        .map((row) => ({
          uuid: String(row['LgaUUID'] ?? row['uuid'] ?? ''),
          name: String(row['LgaName'] ?? row['name'] ?? ''),
        }))
        .filter((row) => row.uuid);
    },
  });

  readonly report = resource({
    defaultValue: { rows: [] as UsageRow[], total: 0, summary: [] as UsageSummary[] },
    params: () => ({
      from: this.from(),
      to: this.to(),
      account: this.account(),
      tier: this.tier(),
      platform: this.platform,
    }),
    loader: async ({ params }) => {
      const query = new URLSearchParams({
        from: params.from,
        to: params.to,
        limit: '500',
        offset: '0',
      });
      if (params.account) query.set('accountUUID', params.account);
      if (params.tier) query.set('tier', params.tier);
      if (params.platform) query.set('scope', 'platform');
      const response = await this.api.get<{ data?: UsageResponse }>(`logs/usage?${query}`);
      const data = response.data ?? {};
      const rows = (data.rows ?? data.items ?? []).map((row, index) => ({
        ...row,
        key: row.key ?? `${row.day}:${row.tier}:${row.accountUUID ?? 'internal'}:${index}`,
        bytes: numberValue(row.bytes),
        events: numberValue(row.events),
        gb: numberValue(row.gb ?? numberValue(row.bytes) / 1_000_000_000),
      }));
      return { rows, total: numberValue(data.total), summary: data.summary ?? [] };
    },
  });

  readonly rows = computed(() => this.report.value().rows);
  readonly trend = computed(() =>
    fillUsageTrend(this.report.value().summary, this.from(), this.to(), this.byTier()),
  );
  readonly trendSeries = computed<TrendSeries[]>(() => [
    { key: 'total', label: 'logs.totalGb' },
    ...(this.byTier() ? tiers.map((tier) => ({ key: tier, label: `logs.tiers.${tier}` })) : []),
  ]);
  readonly usageTable = defineGlobalTable({
    key: 'logs/usage',
    uuidField: 'key',
    emptyLabel: 'logs.usageEmpty',
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 25, 50],
    columns: [
      { id: 'day', field: 'day', label: 'logs.day', kind: 'date' },
      { id: 'account', field: 'accountName', label: 'logs.account' },
      {
        id: 'tier',
        field: 'tier',
        label: 'logs.tier',
        options: tiers.map((tier) => ({ value: tier, label: `logs.tiers.${tier}` })),
        translateValue: true,
      },
      { id: 'gb', field: 'gb', label: 'logs.gb', kind: 'number' },
      { id: 'events', field: 'events', label: 'logs.events', kind: 'number' },
    ],
  });
  readonly costModel = resource({
    defaultValue: [] as CostModelRow[],
    params: () => (this.platform ? {} : undefined),
    loader: async () =>
      normalizeCostModel((await this.api.get<{ data?: unknown }>('system/logs/cost-model')).data),
  });

  readonly costModelRows = computed(() => this.costModel.value());
  readonly costModelHasRate = computed(() => costModelHasRate(this.costModelRows()));
  readonly costModelWindow = computed(() => {
    const row = this.costModelRows()[0];
    if (!row?.windowStart || !row.windowEnd) return '—';
    return `${row.windowStart} – ${row.windowEnd}`;
  });
  readonly costModelMethodology = computed(() => this.costModelRows()[0]?.methodology ?? '');
  readonly costModelTable = defineGlobalTable({
    key: 'logs/cost-model',
    uuidField: 'tier',
    emptyLabel: 'logs.noRate',
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 25, 50],
    columns: [
      {
        id: 'tier',
        field: 'tier',
        label: 'logs.tier',
        options: tiers.map((tier) => ({ value: tier, label: `logs.tiers.${tier}` })),
        translateValue: true,
      },
      { id: 'cpu', field: 'cpuSecondsPerGB', label: 'logs.cpuSecondsPerGb', kind: 'number' },
      {
        id: 'physical',
        field: 'physicalBytesPerGB',
        label: 'logs.physicalBytesPerGb',
        kind: 'number',
      },
      { id: 'cost', field: 'costPerGB', label: 'logs.costPerGb', kind: 'number' },
    ],
  });

  setFilter(kind: 'from' | 'to' | 'account' | 'tier', value: string): void {
    if (kind === 'from') this.from.set(value);
    else if (kind === 'to') this.to.set(value);
    else if (kind === 'account') this.account.set(value);
    else this.tier.set(value);
  }

  refresh(): void {
    this.report.reload();
    if (this.platform) this.costModel.reload();
  }
}
