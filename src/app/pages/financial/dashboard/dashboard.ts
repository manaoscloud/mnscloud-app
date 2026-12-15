import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import {
  CashFlowChartComponent,
  type CashFlowPoint,
} from '../../../shared/charts/cash-flow-chart';
import {
  HorizontalBarChartComponent,
  type HorizontalBarItem,
  type HorizontalBarTone,
} from '../../../shared/charts/horizontal-bar-chart';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import {
  DashboardRecordListComponent,
  type DashboardRecord,
} from '../../../shared/dashboard/dashboard-record-list';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';
import {
  formatFinancialCurrency,
  formatFinancialNumber,
  formatFinancialPercent,
  resolvePayKycView,
  type FinancialPaySummary,
} from '../shared/financial-format';

export type FinancialAgingBucketKey = '1-15' | '16-30' | '31-60' | '61-90' | '90+';
export type FinancialPeriodKey = 'current' | 'previous' | '3m' | '6m' | '12m';
export type FinancialProjectionHorizon = 30 | 60 | 90;

export interface FinancialPeriodOption {
  key: FinancialPeriodKey;
  label: string;
}

export interface FinancialAgingBucket {
  bucket: FinancialAgingBucketKey;
  amount: number;
  count: number;
}

export interface FinancialTopDebtor {
  customerUUID: string;
  customer: string;
  amount: number;
  count: number;
  oldestDueDate: string;
}

export interface FinancialUpcomingPayable {
  payableUUID: string;
  supplier: string;
  description: string;
  dueDate: string;
  amount: number;
}

export interface FinancialDashboardPeriod {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
}

export interface FinancialTitleSummary {
  openAmount: number;
  openCount: number;
  overdueAmount: number;
  overdueCount: number;
  dueTodayAmount: number;
  dueTodayCount: number;
  due7Amount: number;
  due7Count: number;
  due30Amount: number;
  due30Count: number;
  aging: FinancialAgingBucket[];
}

export interface FinancialReceivableBlock extends FinancialTitleSummary {
  delinquency: {
    rate: number | null;
    overdueAmount: number;
    baseAmount: number;
    windowDays: number;
  };
  dso?: number | null;
  averageDelayDays?: number | null;
  topDebtors: FinancialTopDebtor[];
}

export interface FinancialPayableBlock extends FinancialTitleSummary {
  dpo?: number | null;
  upcoming: FinancialUpcomingPayable[];
}

export interface FinancialCashBlock {
  receivedAmount: number | null;
  receivedPrevious: number | null;
  paidAmount: number | null;
  paidPrevious: number | null;
  netAmount: number | null;
  netPrevious: number | null;
  period?: FinancialDashboardPeriod;
}

export interface FinancialChargesBlock {
  openCount: number;
  openAmount: number;
  overdueCount: number;
  paidPeriodCount: number;
  paidPeriodAmount: number;
  canceledPeriodCount: number;
}

export interface FinancialAttentionItem {
  code: string;
  count: number;
  amount?: number | null;
}

export interface FinancialDashboard {
  generatedAt: string;
  currency: string;
  period?: FinancialDashboardPeriod | null;
  receivable: FinancialReceivableBlock | null;
  payable: FinancialPayableBlock | null;
  cash: FinancialCashBlock | null;
  charges: FinancialChargesBlock | null;
  attention: FinancialAttentionItem[];
}

export interface FinancialSeriesBucket {
  bucket: string;
  amount: number;
  count: number;
}

export interface FinancialSeriesResponse {
  items: FinancialSeriesBucket[];
  metric: 'received' | 'paid' | 'net';
  granularity: 'day' | 'month';
  from: string;
  to: string;
}

export interface FinancialProjectionDay {
  date: string;
  expectedIn: number;
  expectedOut: number;
  net: number;
}

export interface FinancialProjection {
  horizonDays: number;
  overdueReceivable: number;
  overduePayable: number;
  days: FinancialProjectionDay[];
}

export type FinancialCollectionMethodKey = 'PIX' | 'BOLETO' | 'CREDIT_CARD';

export interface FinancialCollectionMethodRow {
  method: FinancialCollectionMethodKey;
  issuedCount: number;
  issuedAmount: number;
  paidCount: number;
  paidAmount: number;
  conversionRate: number | null;
  averageDaysToPay: number | null;
  canceledCount: number;
  canceledAmount: number;
  refundedCount: number;
  refundedAmount: number;
}

export interface FinancialCollectionTotals {
  issuedCount: number;
  issuedAmount: number;
  paidCount: number;
  paidAmount: number;
  conversionRate: number | null;
  averageDaysToPay: number | null;
  canceledCount: number;
  canceledAmount: number;
  refundedCount: number;
  refundedAmount: number;
}

export interface FinancialCollectionBlock {
  period: { from: string; to: string };
  methods: FinancialCollectionMethodRow[];
  totals: FinancialCollectionTotals;
  fees: { amount: number; count: number };
  netReceived: number;
}

export interface FinancialCollectionResponse {
  collection: FinancialCollectionBlock | null;
  pay: FinancialPaySummary | null;
}

export interface FinancialRecurringBillingBlock {
  activeContracts: number;
  suspendedContracts: number;
  mrr: number;
  arpu: number | null;
  churnCount30d: number;
  churnRate30d: number | null;
}

export interface FinancialRecurringIspBlock {
  activeSubscribers: number;
  suspendedSubscribers: number;
  mrr: number;
  arpu: number | null;
  churnCount30d: number;
  churnRate30d: number | null;
}

export interface FinancialRecurringResponse {
  customerBilling: FinancialRecurringBillingBlock | null;
  isp: FinancialRecurringIspBlock | null;
}

export interface DeltaView {
  formatted: string;
  direction: 'up' | 'down' | 'flat';
  toneClass: 'delta-up' | 'delta-down' | 'delta-flat';
  icon: 'trending_up' | 'trending_down' | 'trending_flat';
}

export const FINANCIAL_PERIOD_OPTIONS: FinancialPeriodOption[] = [
  { key: 'current', label: 'financial.dashboard.period.current' },
  { key: 'previous', label: 'financial.dashboard.period.previous' },
  { key: '3m', label: 'financial.dashboard.period.3m' },
  { key: '6m', label: 'financial.dashboard.period.6m' },
  { key: '12m', label: 'financial.dashboard.period.12m' },
];

const VALID_PERIODS = new Set<FinancialPeriodKey>(['current', 'previous', '3m', '6m', '12m']);

const EMPTY_FINANCIAL_DASHBOARD: FinancialDashboard = {
  generatedAt: '',
  currency: 'BRL',
  period: null,
  receivable: null,
  payable: null,
  cash: null,
  charges: null,
  attention: [],
};

const EMPTY_PROJECTION: FinancialProjection = {
  horizonDays: 30,
  overdueReceivable: 0,
  overduePayable: 0,
  days: [],
};

const AGING_LABEL_KEY: Record<FinancialAgingBucketKey, string> = {
  '1-15': 'financial.dashboard.aging.1_15',
  '16-30': 'financial.dashboard.aging.16_30',
  '31-60': 'financial.dashboard.aging.31_60',
  '61-90': 'financial.dashboard.aging.61_90',
  '90+': 'financial.dashboard.aging.90_plus',
};

const COLLECTION_METHOD_LABEL_KEY: Record<FinancialCollectionMethodKey, string> = {
  PIX: 'financial.dashboard.collection.method_pix',
  BOLETO: 'financial.dashboard.collection.method_boleto',
  CREDIT_CARD: 'financial.dashboard.collection.method_credit_card',
};

function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addIsoDays(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate.slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function resolvePeriodRange(
  period: FinancialPeriodKey,
  now = new Date(),
): { from: string; to: string; granularity: 'day' | 'month' } {
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = formatLocalIso(now);

  switch (period) {
    case 'previous': {
      const from = formatLocalIso(new Date(year, month - 1, 1));
      const to = formatLocalIso(new Date(year, month, 0));
      return { from, to, granularity: 'day' };
    }
    case '3m': {
      const from = formatLocalIso(new Date(year, month - 2, 1));
      return { from, to: today, granularity: 'month' };
    }
    case '6m': {
      const from = formatLocalIso(new Date(year, month - 5, 1));
      return { from, to: today, granularity: 'month' };
    }
    case '12m': {
      const from = formatLocalIso(new Date(year, month - 11, 1));
      return { from, to: today, granularity: 'month' };
    }
    case 'current':
    default: {
      const from = formatLocalIso(new Date(year, month, 1));
      return { from, to: today, granularity: 'day' };
    }
  }
}

export function parsePeriodParam(raw: string | null): FinancialPeriodKey {
  if (raw && VALID_PERIODS.has(raw as FinancialPeriodKey)) {
    return raw as FinancialPeriodKey;
  }
  return 'current';
}

@Component({
  selector: 'app-financial-dashboard',
  standalone: true,
  imports: [
    CashFlowChartComponent,
    DashboardPageComponent,
    DashboardRecordListComponent,
    GlobalTableComponent,
    HorizontalBarChartComponent,
    MatButtonToggleModule,
    MatIconModule,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './dashboard.html',
})
export class FinancialDashboardPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly dates = inject(DateTimeFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly periodOptions = FINANCIAL_PERIOD_OPTIONS;
  readonly period = signal<FinancialPeriodKey>(
    parsePeriodParam(this.route.snapshot.queryParamMap.get('period')),
  );
  readonly projectionDays = signal<FinancialProjectionHorizon>(30);

  readonly periodRange = computed(() => resolvePeriodRange(this.period()));

  readonly dashboard = dashboardResource({
    params: () => this.periodRange(),
    defaultValue: EMPTY_FINANCIAL_DASHBOARD,
    loader: async ({ params }) => {
      const query = new URLSearchParams({ from: params.from, to: params.to }).toString();
      const response = await this.api.get<{ data: FinancialDashboard }>(
        `financial/dashboard?${query}`,
        { timeout: 30000 },
      );
      return response.data ?? EMPTY_FINANCIAL_DASHBOARD;
    },
  });

  readonly cashFlow = dashboardResource({
    params: () => this.periodRange(),
    defaultValue: [] as CashFlowPoint[],
    loader: async ({ params }) => {
      const buildQuery = (metric: 'received' | 'paid' | 'net') =>
        new URLSearchParams({
          metric,
          from: params.from,
          to: params.to,
          granularity: params.granularity,
        }).toString();

      try {
        const [recRes, paidRes, netRes] = await Promise.all([
          this.api.get<{ data: FinancialSeriesResponse }>(
            `financial/dashboard/series?${buildQuery('received')}`,
            { timeout: 30000 },
          ),
          this.api.get<{ data: FinancialSeriesResponse }>(
            `financial/dashboard/series?${buildQuery('paid')}`,
            { timeout: 30000 },
          ),
          this.api.get<{ data: FinancialSeriesResponse }>(
            `financial/dashboard/series?${buildQuery('net')}`,
            { timeout: 30000 },
          ),
        ]);
        const recItems = recRes.data?.items ?? [];
        const paidMap = new Map((paidRes.data?.items ?? []).map((i) => [i.bucket, i.amount]));
        const netMap = new Map((netRes.data?.items ?? []).map((i) => [i.bucket, i.amount]));
        return recItems.map((item) => {
          const inAmount = Number(item.amount) || 0;
          const outAmount = Number(paidMap.get(item.bucket) ?? 0);
          const netAmount = Number(netMap.get(item.bucket) ?? inAmount - outAmount);
          return { bucket: item.bucket, inAmount, outAmount, netAmount };
        });
      } catch {
        return [];
      }
    },
  });

  readonly projection = dashboardResource({
    params: () => this.projectionDays(),
    defaultValue: EMPTY_PROJECTION,
    loader: async ({ params }) => {
      try {
        const response = await this.api.get<{ data: FinancialProjection }>(
          `financial/dashboard/projection?days=${params}`,
          { timeout: 30000 },
        );
        return response.data ?? EMPTY_PROJECTION;
      } catch {
        return EMPTY_PROJECTION;
      }
    },
  });

  readonly collection = dashboardResource({
    params: () => this.periodRange(),
    defaultValue: null as FinancialCollectionResponse | null,
    loader: async ({ params }) => {
      const query = new URLSearchParams({ from: params.from, to: params.to }).toString();
      try {
        const response = await this.api.get<{ data: FinancialCollectionResponse }>(
          `financial/dashboard/collection?${query}`,
          { timeout: 30000, silent: true },
        );
        return response.data ?? null;
      } catch {
        return null;
      }
    },
  });

  readonly recurring = dashboardResource({
    defaultValue: null as FinancialRecurringResponse | null,
    loader: async () => {
      try {
        const response = await this.api.get<{ data: FinancialRecurringResponse }>(
          'financial/dashboard/recurring',
          { timeout: 30000, silent: true },
        );
        return response.data ?? null;
      } catch {
        return null;
      }
    },
  });

  readonly collectionMethodsTable = defineGlobalTable({
    key: 'financial/dashboard/collection-methods',
    uuidField: 'method',
    emptyLabel: 'financial.dashboard.collection.empty',
    pagination: false,
    columns: [
      {
        id: 'method',
        label: 'financial.dashboard.collection.method',
        field: 'methodLabel',
        translateValue: true,
        kind: 'identity',
      },
      { id: 'issued', label: 'financial.dashboard.collection.issued', field: 'issuedDisplay' },
      { id: 'paid', label: 'financial.dashboard.collection.received', field: 'paidDisplay' },
      {
        id: 'conversion',
        label: 'financial.dashboard.collection.conversion',
        field: 'conversionDisplay',
      },
      {
        id: 'avgDays',
        label: 'financial.dashboard.collection.avg_days_short',
        field: 'avgDaysDisplay',
      },
      {
        id: 'canceled',
        label: 'financial.dashboard.collection.canceled',
        field: 'canceledDisplay',
      },
      {
        id: 'refunded',
        label: 'financial.dashboard.collection.refunded',
        field: 'refundedDisplay',
      },
    ],
  });

  readonly data = computed(() => this.dashboard.value());
  readonly currency = computed(() => this.data().currency || 'BRL');
  readonly language = computed(() => this.i18n.language());
  readonly todayIso = computed(
    () => this.data().period?.to || this.data().cash?.period?.to || formatLocalIso(new Date()),
  );
  readonly next7Iso = computed(() => addIsoDays(this.todayIso(), 7));

  readonly cashFlowPoints = computed(() => this.cashFlow.value());
  readonly collectionBlock = computed(() => this.collection.value()?.collection ?? null);
  readonly paySummary = computed(() => {
    const pay = this.collection.value()?.pay ?? null;
    return pay && pay.configured !== false ? pay : null;
  });
  readonly payKyc = computed(() => resolvePayKycView(this.paySummary()?.kyc?.general));
  readonly recurringBilling = computed(() => this.recurring.value()?.customerBilling ?? null);
  readonly recurringIsp = computed(() => this.recurring.value()?.isp ?? null);
  readonly hasRecurring = computed(() => Boolean(this.recurringBilling() || this.recurringIsp()));

  readonly collectionMethodBars = computed<HorizontalBarItem[]>(() => {
    const methods = this.collectionBlock()?.methods ?? [];
    const currency = this.currency();
    return methods.map((m) => ({
      key: m.method,
      label: COLLECTION_METHOD_LABEL_KEY[m.method] ?? m.method,
      value: m.paidAmount,
      formattedValue: this.formatCurrency(m.paidAmount, currency),
      count: m.paidCount,
      formattedCount: this.formatNumber(m.paidCount),
      route: '/financial/payment-charges',
      queryParams: { method: m.method, status: 'paid' },
      tone: 'chart-1',
    }));
  });

  readonly collectionMethodRows = computed<ConfigurableCrudRecord[]>(() => {
    const methods = this.collectionBlock()?.methods ?? [];
    const currency = this.currency();
    return methods.map((m) => ({
      method: m.method,
      methodLabel: COLLECTION_METHOD_LABEL_KEY[m.method] ?? m.method,
      issuedDisplay: this.formatAmountCount(m.issuedAmount, m.issuedCount, currency),
      paidDisplay: this.formatAmountCount(m.paidAmount, m.paidCount, currency),
      conversionDisplay: this.formatPercent(m.conversionRate, 1),
      avgDaysDisplay:
        m.averageDaysToPay !== null && m.averageDaysToPay !== undefined
          ? `${this.formatNumber(m.averageDaysToPay, 1)} d`
          : '—',
      canceledDisplay: this.formatAmountCount(m.canceledAmount, m.canceledCount, currency),
      refundedDisplay: this.formatAmountCount(m.refundedAmount, m.refundedCount, currency),
    }));
  });
  readonly projectionPoints = computed<CashFlowPoint[]>(() =>
    (this.projection.value().days ?? []).map((d) => ({
      bucket: d.date,
      inAmount: Number(d.expectedIn) || 0,
      outAmount: Number(d.expectedOut) || 0,
      netAmount: Number(d.net) || 0,
    })),
  );

  readonly hasEfficiencyMetrics = computed(() => {
    const rec = this.data().receivable;
    const pay = this.data().payable;
    return (
      (rec?.dso !== null && rec?.dso !== undefined) ||
      (rec?.averageDelayDays !== null && rec?.averageDelayDays !== undefined) ||
      (pay?.dpo !== null && pay?.dpo !== undefined)
    );
  });

  readonly cashSummary = computed(() => {
    const cash = this.data().cash;
    if (!cash) return null;
    if (cash.netAmount !== null && cash.netAmount !== undefined) {
      return {
        label: 'financial.dashboard.kpi.net_period',
        amount: cash.netAmount,
        previous: cash.netPrevious,
        route: '/financial/receivables',
        tone: cash.netAmount >= 0 ? 'state-good' : 'state-warn',
      };
    }
    if (cash.receivedAmount !== null && cash.receivedAmount !== undefined) {
      return {
        label: 'financial.dashboard.kpi.received_period',
        amount: cash.receivedAmount,
        previous: cash.receivedPrevious,
        route: '/financial/receivables',
        tone: 'state-good',
      };
    }
    if (cash.paidAmount !== null && cash.paidAmount !== undefined) {
      return {
        label: 'financial.dashboard.kpi.paid_period',
        amount: cash.paidAmount,
        previous: cash.paidPrevious,
        route: '/financial/payables',
        tone: 'state-neutral',
      };
    }
    return null;
  });

  readonly receivableAging = computed(() =>
    this.mapAging(this.data().receivable?.aging ?? [], '/financial/receivables', 'chart-1'),
  );

  readonly payableAging = computed(() =>
    this.mapAging(this.data().payable?.aging ?? [], '/financial/payables', 'chart-2'),
  );

  readonly topDebtors = computed<DashboardRecord[]>(() => {
    const list = this.data().receivable?.topDebtors ?? [];
    const currency = this.currency();
    return list.map((debtor) => ({
      id: debtor.customerUUID,
      name: debtor.customer,
      meta: 'financial.dashboard.debtor_meta',
      translateMeta: true,
      metaParams: { count: this.formatNumber(debtor.count) },
      status: 'financial.dashboard.status.overdue',
      tone: 'danger',
      route: '/financial/receivables',
      queryParams: { status: 'overdue', customerUUID: debtor.customerUUID },
      details: [
        { label: 'Amount', value: this.formatCurrency(debtor.amount, currency) },
        {
          label: 'financial.dashboard.oldest_due',
          value: this.formatDate(debtor.oldestDueDate),
        },
      ],
    }));
  });

  readonly upcomingPayables = computed<DashboardRecord[]>(() => {
    const list = this.data().payable?.upcoming ?? [];
    const currency = this.currency();
    return list.map((item) => {
      const due = item.dueDate?.slice(0, 10) || '';
      return {
        id: item.payableUUID,
        name: item.supplier || item.description,
        meta: item.supplier ? item.description : '',
        status: 'financial.dashboard.status.upcoming',
        tone: 'running',
        route: '/financial/payables',
        queryParams: due ? { dueFrom: due, dueTo: due } : { dueFrom: this.todayIso(), dueTo: this.next7Iso() },
        details: [
          { label: 'Amount', value: this.formatCurrency(item.amount, currency) },
          { label: 'Due date', value: this.formatDate(item.dueDate) },
        ],
      };
    });
  });

  readonly attentionItems = computed(() => {
    const today = this.todayIso();
    const currency = this.currency();
    return (this.data().attention ?? []).map((item) => {
      const target = this.attentionTarget(item.code, today);
      return {
        ...item,
        ...target,
        key: `home.attention.${item.code}`,
        params: {
          count: this.formatNumber(item.count),
          amount: item.amount != null ? this.formatCurrency(item.amount, currency) : '',
        },
      };
    });
  });

  setPeriod(next: FinancialPeriodKey) {
    if (!VALID_PERIODS.has(next) || next === this.period()) return;
    this.period.set(next);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { period: next },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  setProjectionDays(days: number) {
    if (days === 30 || days === 60 || days === 90) {
      this.projectionDays.set(days);
    }
  }

  reloadAll() {
    this.dashboard.reload();
    this.cashFlow.reload();
    this.projection.reload();
    this.collection.reload();
    this.recurring.reload();
  }

  readonly formatAxisCurrency = (value: number): string => {
    if (!Number.isFinite(value)) return '—';
    return new Intl.NumberFormat(this.i18n.language(), {
      style: 'currency',
      currency: this.currency() || 'BRL',
      notation: Math.abs(value) >= 1000 ? 'compact' : 'standard',
      maximumFractionDigits: 1,
    }).format(value);
  };

  formatCurrency(value: number | null | undefined, currency = this.currency()): string {
    return formatFinancialCurrency(value, this.i18n.language(), currency);
  }

  formatNumber(value: number | null | undefined, maximumFractionDigits = 0): string {
    return formatFinancialNumber(value, this.i18n.language(), maximumFractionDigits);
  }

  formatPercent(value: number | null | undefined, maximumFractionDigits = 2): string {
    return formatFinancialPercent(value, this.i18n.language(), maximumFractionDigits);
  }

  formatChurn(count: number, rate: number | null | undefined): string {
    const formattedCount = this.formatNumber(count);
    if (rate === null || rate === undefined) return formattedCount;
    return `${formattedCount} (${this.formatPercent(rate, 1)})`;
  }

  private formatAmountCount(amount: number, count: number, currency: string): string {
    return `${this.formatCurrency(amount, currency)} (${this.formatNumber(count)})`;
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    return this.dates.formatDate(value.includes('T') ? value : `${value}T00:00:00Z`) || '—';
  }

  deltaView(
    current: number | null | undefined,
    previous: number | null | undefined,
    invertPolarity = false,
  ): DeltaView | null {
    if (current == null || previous == null || previous === 0) return null;
    const diff = current - previous;
    const sign = diff > 0 ? '+' : '';
    const formatted = `${sign}${this.formatCurrency(diff)}`;
    if (diff === 0) {
      return {
        formatted,
        direction: 'flat',
        toneClass: 'delta-flat',
        icon: 'trending_flat',
      };
    }
    const isUp = diff > 0;
    const isGood = invertPolarity ? !isUp : isUp;
    return {
      formatted,
      direction: isUp ? 'up' : 'down',
      toneClass: isGood ? 'delta-up' : 'delta-down',
      icon: isUp ? 'trending_up' : 'trending_down',
    };
  }

  private mapAging(
    buckets: FinancialAgingBucket[],
    route: string,
    defaultTone: HorizontalBarTone,
  ): HorizontalBarItem[] {
    const currency = this.currency();
    return buckets.map((b) => ({
      key: b.bucket,
      label: AGING_LABEL_KEY[b.bucket] ?? b.bucket,
      value: b.amount,
      formattedValue: this.formatCurrency(b.amount, currency),
      count: b.count,
      formattedCount: this.formatNumber(b.count),
      route,
      queryParams: { status: 'overdue', aging: b.bucket },
      tone: b.bucket === '90+' ? 'danger' : b.bucket === '61-90' ? 'warning' : defaultTone,
    }));
  }

  private attentionTarget(
    code: string,
    today: string,
  ): { route: string; queryParams: Record<string, string> | null; severity: 'error' | 'warning' } {
    switch (code) {
      case 'financial.receivables_due_today':
        return {
          route: '/financial/receivables',
          queryParams: { dueFrom: today, dueTo: today },
          severity: 'warning',
        };
      case 'financial.payables_due_today':
        return {
          route: '/financial/payables',
          queryParams: { dueFrom: today, dueTo: today },
          severity: 'warning',
        };
      case 'financial.payables_overdue':
        return {
          route: '/financial/payables',
          queryParams: { status: 'overdue' },
          severity: 'error',
        };
      case 'financial.charges_overdue':
        return {
          route: '/financial/payment-charges',
          queryParams: { status: 'overdue' },
          severity: 'error',
        };
      default:
        return {
          route: '/financial/receivables',
          queryParams: { status: 'overdue' },
          severity: 'warning',
        };
    }
  }
}
