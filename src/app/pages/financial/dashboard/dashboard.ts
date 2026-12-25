import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { TenantService } from '../../../services/tenant.service';
import { csvFilename, downloadCsv } from '../../../shared/export/csv';
import { printHtml } from '../../../shared/print/print-html';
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
import {
  EMPTY_FINANCIAL_AI_STATUS,
  type FinancialAiStatusResponse,
} from '../shared/financial-ai';
import { auditFinancialExport } from '../shared/financial-export-audit';
import {
  buildDashboardCsv,
  buildDashboardPrintHtml,
  buildDreCsv,
  buildDrePrintHtml,
  type DashboardExportData,
  type DashboardExportRow,
  type DreExportData,
} from './financial-dashboard-export';
import { FinancialDashboardAiPanelComponent } from './financial-dashboard-ai-panel';
import { FinancialDreExportActionsComponent } from './financial-dre-export-actions';

export type FinancialAgingBucketKey = '1-15' | '16-30' | '31-60' | '61-90' | '90+';
export type FinancialPeriodKey = 'current' | 'previous' | '3m' | '6m' | '12m';
export type FinancialProjectionHorizon = 30 | 60 | 90;
export type FinancialDreRegime = 'cash' | 'accrual';
export type FinancialDreGroupKey =
  | 'revenue'
  | 'deduction'
  | 'cost'
  | 'operating_expense'
  | 'financial'
  | 'other';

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

export interface FinancialAccountBalanceItem {
  accountUUID: string;
  name: string;
  kind: 'bank' | 'cash' | 'pay';
  balance: number;
  isDefault: boolean | number;
}

export interface FinancialAccountsBlock {
  balance: number;
  count: number;
  items: FinancialAccountBalanceItem[];
}

export interface FinancialAttentionItem {
  code: string;
  count: number;
  amount?: number | null;
  date?: string | null;
  params?: Record<string, string | number | null>;
}

export interface FinancialDashboard {
  generatedAt: string;
  currency: string;
  period?: FinancialDashboardPeriod | null;
  receivable: FinancialReceivableBlock | null;
  payable: FinancialPayableBlock | null;
  cash: FinancialCashBlock | null;
  charges: FinancialChargesBlock | null;
  accounts?: FinancialAccountsBlock | null;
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
  forecastIn?: number;
  forecastOut?: number;
  balance?: number | null;
}

export interface FinancialProjection {
  horizonDays: number;
  overdueReceivable: number;
  overduePayable: number;
  openingBalance?: number;
  hasAccounts?: boolean;
  includeForecast?: boolean;
  minBalance?: number | null;
  minBalanceDate?: string | null;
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

export interface FinancialDreCategoryItem {
  categoryUUID: string;
  code: string;
  name: string;
  amount: number;
}

export interface FinancialDreGroup {
  group: FinancialDreGroupKey;
  amount: number;
  categories: FinancialDreCategoryItem[];
}

export interface FinancialDreTotals {
  grossRevenue: number;
  deductions: number;
  netRevenue: number;
  costs: number;
  grossProfit: number;
  operatingExpenses: number;
  operatingResult: number;
  financialResult: number;
  otherResult: number;
  netResult: number;
}

export interface FinancialDre {
  regime: FinancialDreRegime;
  period: { from: string; to: string };
  groups: FinancialDreGroup[];
  uncategorized: { income: number; expense: number };
  totals: FinancialDreTotals;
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

const DRE_GROUP_ORDER: readonly FinancialDreGroupKey[] = [
  'revenue',
  'deduction',
  'cost',
  'operating_expense',
  'financial',
  'other',
];

const DRE_EXPENSE_GROUPS = new Set<FinancialDreGroupKey>([
  'deduction',
  'cost',
  'operating_expense',
]);

const DRE_GROUP_LABEL_KEY: Record<FinancialDreGroupKey, string> = {
  revenue: 'financial.dashboard.dre.group.revenue',
  deduction: 'financial.dashboard.dre.group.deduction',
  cost: 'financial.dashboard.dre.group.cost',
  operating_expense: 'financial.dashboard.dre.group.operating_expense',
  financial: 'financial.dashboard.dre.group.financial',
  other: 'financial.dashboard.dre.group.other',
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
    FinancialDashboardAiPanelComponent,
    FinancialDreExportActionsComponent,
    GlobalTableComponent,
    HorizontalBarChartComponent,
    MatButtonToggleModule,
    MatIconModule,
    MatSlideToggleModule,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './dashboard.html',
})
export class FinancialDashboardPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly dates = inject(DateTimeFormatService);
  private readonly snack = inject(SnackbarService);
  private readonly tenants = inject(TenantService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly exporting = signal(false);

  readonly periodOptions = FINANCIAL_PERIOD_OPTIONS;
  readonly period = signal<FinancialPeriodKey>(
    parsePeriodParam(this.route.snapshot.queryParamMap.get('period')),
  );
  readonly projectionDays = signal<FinancialProjectionHorizon>(30);
  readonly includeForecast = signal<boolean>(false);
  readonly dreRegime = signal<FinancialDreRegime>('cash');
  readonly expandedDreGroups = signal<ReadonlySet<FinancialDreGroupKey>>(new Set());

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
    params: () => ({ days: this.projectionDays(), includeForecast: this.includeForecast() }),
    defaultValue: EMPTY_PROJECTION,
    loader: async ({ params }) => {
      try {
        const response = await this.api.get<{ data: FinancialProjection }>(
          `financial/dashboard/projection?days=${params.days}&includeForecast=${params.includeForecast}`,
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

  readonly dre = dashboardResource({
    params: () => ({ ...this.periodRange(), regime: this.dreRegime() }),
    defaultValue: null as FinancialDre | null,
    loader: async ({ params }) => {
      const query = new URLSearchParams({
        from: params.from,
        to: params.to,
        regime: params.regime,
      }).toString();
      try {
        const response = await this.api.get<{ data: FinancialDre }>(
          `financial/dashboard/dre?${query}`,
          { timeout: 30000, silent: true },
        );
        return response.data ?? null;
      } catch {
        return null;
      }
    },
  });

  readonly aiStatus = dashboardResource({
    defaultValue: EMPTY_FINANCIAL_AI_STATUS,
    loader: async () => {
      try {
        const response = await this.api.get<{ data: FinancialAiStatusResponse }>(
          'financial/ai/status',
          { timeout: 15000, silent: true },
        );
        return response.data ?? EMPTY_FINANCIAL_AI_STATUS;
      } catch {
        return EMPTY_FINANCIAL_AI_STATUS;
      }
    },
  });

  readonly dreTable = defineGlobalTable({
    key: 'financial/dashboard/dre',
    uuidField: 'id',
    emptyLabel: 'financial.dashboard.dre.empty',
    pagination: false,
    // crud-page-size-exempt: DRE statement must display all groups, subtotals, and expanded categories together without pagination
    initialPageSize: 100,
    columns: [
      {
        id: 'label',
        label: 'financial.dashboard.dre.line',
        field: 'label',
        value: (row, translate) =>
          row['rowKind'] === 'category'
            ? String(row['label'] ?? '')
            : translate(String(row['label'] ?? '')),
        sortable: false,
        rowAction: 'toggle',
        cellClass: (row) => {
          const kind = String(row['rowKind'] ?? '');
          if (kind === 'subtotal') return 'dre-row-subtotal';
          if (kind === 'category') return 'dre-row-category';
          if (kind === 'group') return 'dre-row-group';
          return '';
        },
      },
      {
        id: 'amount',
        label: 'Amount',
        field: 'amountDisplay',
        sortable: false,
        className: 'dre-amount-col',
        cellClass: (row) => {
          const classes: string[] = [];
          if (row['rowKind'] === 'subtotal') classes.push('dre-row-subtotal');
          if (row['isNegative']) classes.push('dre-negative');
          return classes.join(' ');
        },
      },
    ],
    rowActions: [
      {
        key: 'toggle',
        label: 'financial.dashboard.dre.expand',
        icon: 'expand_more',
        inline: true,
        visible: (row) => Boolean(row['hasChildren']),
        run: (row) => this.toggleDreGroup(row['group'] as FinancialDreGroupKey),
      },
      {
        key: 'view',
        label: 'financial.dashboard.dre.view_titles',
        icon: 'open_in_new',
        inline: true,
        visible: (row) => Boolean(row['route']),
        run: (row) =>
          void this.router.navigate([String(row['route'])], {
            queryParams: (row['queryParams'] as Record<string, string>) ?? {},
          }),
      },
    ],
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

  readonly dreData = computed(() => this.dre.value());
  readonly dreHasData = computed(() => {
    const dre = this.dreData();
    if (!dre || !Array.isArray(dre.groups) || !dre.totals) return false;
    const hasGroups = dre.groups.some(
      (g) => Number(g.amount) !== 0 || (g.categories?.length ?? 0) > 0,
    );
    const hasUncategorized =
      Number(dre.uncategorized?.income ?? 0) !== 0 ||
      Number(dre.uncategorized?.expense ?? 0) !== 0;
    return hasGroups || hasUncategorized;
  });

  readonly dreRows = computed<ConfigurableCrudRecord[]>(() => {
    const dre = this.dreData();
    if (!dre || !this.dreHasData()) return [];
    const currency = this.currency();
    const expanded = this.expandedDreGroups();
    const groupMap = new Map(dre.groups.map((g) => [g.group, g]));
    const rows: ConfigurableCrudRecord[] = [];

    const pushSubtotal = (id: string, label: string, amount: number) => {
      rows.push({
        id,
        rowKind: 'subtotal',
        label,
        rawAmount: amount,
        amountDisplay: this.formatCurrency(amount, currency),
        isNegative: amount < 0,
        hasChildren: false,
      });
    };

    for (const groupKey of DRE_GROUP_ORDER) {
      const group = groupMap.get(groupKey);
      const amount = Number(group?.amount ?? 0);
      const categories = group?.categories ?? [];
      const hasChildren = categories.length > 0;
      const isExpanded = hasChildren && expanded.has(groupKey);

      rows.push({
        id: `group:${groupKey}`,
        group: groupKey,
        rowKind: 'group',
        label: DRE_GROUP_LABEL_KEY[groupKey],
        rawAmount: amount,
        amountDisplay: this.formatCurrency(amount, currency),
        isNegative: amount < 0,
        hasChildren,
        isExpanded,
      });

      if (isExpanded) {
        for (const cat of categories) {
          const catAmount = Number(cat.amount ?? 0);
          rows.push({
            id: `cat:${groupKey}:${cat.categoryUUID}`,
            group: groupKey,
            rowKind: 'category',
            label: cat.code ? `${cat.code} — ${cat.name}` : cat.name,
            rawAmount: catAmount,
            amountDisplay: this.formatCurrency(catAmount, currency),
            isNegative: catAmount < 0,
            hasChildren: false,
          });
        }
      }

      if (groupKey === 'deduction') {
        pushSubtotal('subtotal:net_revenue', 'financial.dashboard.dre.subtotal.net_revenue', Number(dre.totals.netRevenue ?? 0));
      } else if (groupKey === 'cost') {
        pushSubtotal('subtotal:gross_profit', 'financial.dashboard.dre.subtotal.gross_profit', Number(dre.totals.grossProfit ?? 0));
      } else if (groupKey === 'operating_expense') {
        pushSubtotal('subtotal:operating_result', 'financial.dashboard.dre.subtotal.operating_result', Number(dre.totals.operatingResult ?? 0));
      } else if (groupKey === 'financial') {
        pushSubtotal('subtotal:financial_result', 'financial.dashboard.dre.subtotal.financial_result', Number(dre.totals.financialResult ?? 0));
      }
    }

    const uncatIncome = Number(dre.uncategorized?.income ?? 0);
    if (uncatIncome !== 0) {
      rows.push({
        id: 'uncategorized:income',
        rowKind: 'uncategorized',
        label: 'financial.dashboard.dre.uncategorized_income',
        rawAmount: uncatIncome,
        amountDisplay: this.formatCurrency(uncatIncome, currency),
        isNegative: uncatIncome < 0,
        hasChildren: false,
      });
    }

    const uncatExpense = Number(dre.uncategorized?.expense ?? 0);
    if (uncatExpense !== 0) {
      rows.push({
        id: 'uncategorized:expense',
        rowKind: 'uncategorized',
        label: 'financial.dashboard.dre.uncategorized_expense',
        rawAmount: uncatExpense,
        amountDisplay: this.formatCurrency(uncatExpense, currency),
        isNegative: uncatExpense < 0,
        hasChildren: false,
      });
    }

    pushSubtotal('subtotal:net_result', 'financial.dashboard.dre.subtotal.net_result', Number(dre.totals.netResult ?? 0));
    return rows;
  });

  readonly dreTopExpenses = computed<HorizontalBarItem[]>(() => {
    const dre = this.dreData();
    if (!dre || !Array.isArray(dre.groups)) return [];
    const currency = this.currency();
    return dre.groups
      .filter((g) => DRE_EXPENSE_GROUPS.has(g.group))
      .flatMap((g) => g.categories ?? [])
      .filter((c) => Number(c.amount) > 0)
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5)
      .map((c) => ({
        key: c.categoryUUID,
        label: c.code ? `${c.code} — ${c.name}` : c.name,
        translateLabel: false,
        value: Number(c.amount),
        formattedValue: this.formatCurrency(Number(c.amount), currency),
        count: 0,
        formattedCount: '',
        route: '/financial/payables',
        queryParams: { categoryUUID: c.categoryUUID },
        tone: 'chart-2' as HorizontalBarTone,
      }));
  });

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
      balance: d.balance !== undefined && d.balance !== null ? Number(d.balance) : null,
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
      const rawAmount = item.amount ?? item.params?.['amount'];
      const rawDate = item.date ?? (item.params?.['date'] ? String(item.params['date']) : null);
      return {
        ...item,
        ...target,
        key: `home.attention.${item.code}`,
        params: {
          count: this.formatNumber(item.count),
          amount:
            rawAmount !== null && rawAmount !== undefined
              ? this.formatCurrency(Number(rawAmount), currency)
              : '',
          date: rawDate ? this.formatDate(rawDate) : '',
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

  setIncludeForecast(include: boolean) {
    this.includeForecast.set(Boolean(include));
  }

  setDreRegime(regime: FinancialDreRegime) {
    if ((regime === 'cash' || regime === 'accrual') && regime !== this.dreRegime()) {
      this.dreRegime.set(regime);
    }
  }

  toggleDreGroup(group: FinancialDreGroupKey) {
    this.expandedDreGroups.update((current) => {
      const next = new Set(current);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  }

  reloadAll() {
    this.dashboard.reload();
    this.cashFlow.reload();
    this.projection.reload();
    this.collection.reload();
    this.recurring.reload();
    this.dre.reload();
    this.aiStatus.reload();
  }

  async exportDashboardCsv(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const data = this.buildDashboardExportData();
      const { csv, rowCount } = buildDashboardCsv(data);
      const range = this.periodRange();
      await auditFinancialExport(this.api, {
        resource: 'dashboard',
        format: 'csv',
        rows: rowCount,
        capped: false,
        filters: { period: this.period(), from: range.from, to: range.to },
      });
      downloadCsv(csvFilename(data.title), csv);
    } finally {
      this.exporting.set(false);
    }
  }

  async exportDashboardPdf(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const data = this.buildDashboardExportData();
      const { rowCount } = buildDashboardCsv(data);
      const range = this.periodRange();
      await auditFinancialExport(this.api, {
        resource: 'dashboard',
        format: 'pdf',
        rows: rowCount,
        capped: false,
        filters: { period: this.period(), from: range.from, to: range.to },
      });
      await printHtml(buildDashboardPrintHtml(data));
    } catch {
      this.snack.error(this.i18n.t('Failed to open the print dialog.'));
    } finally {
      this.exporting.set(false);
    }
  }

  async exportDreCsv(): Promise<void> {
    if (this.exporting() || !this.dreHasData()) return;
    this.exporting.set(true);
    try {
      const data = this.buildDreExportData();
      const range = this.periodRange();
      await auditFinancialExport(this.api, {
        resource: 'dre',
        format: 'csv',
        rows: data.rows.length,
        capped: false,
        filters: { from: range.from, to: range.to, regime: this.dreRegime() },
      });
      downloadCsv(csvFilename(data.title), buildDreCsv(data));
    } finally {
      this.exporting.set(false);
    }
  }

  async exportDrePdf(): Promise<void> {
    if (this.exporting() || !this.dreHasData()) return;
    this.exporting.set(true);
    try {
      const data = this.buildDreExportData();
      const range = this.periodRange();
      await auditFinancialExport(this.api, {
        resource: 'dre',
        format: 'pdf',
        rows: data.rows.length,
        capped: false,
        filters: { from: range.from, to: range.to, regime: this.dreRegime() },
      });
      await printHtml(buildDrePrintHtml(data));
    } catch {
      this.snack.error(this.i18n.t('Failed to open the print dialog.'));
    } finally {
      this.exporting.set(false);
    }
  }

  private buildDashboardExportData(): DashboardExportData {
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(key, params);
    const current = this.data();
    const currency = this.currency();
    const range = this.periodRange();
    const kpis: DashboardExportRow[] = [];

    if (current.receivable) {
      kpis.push({
        indicator: t('financial.dashboard.kpi.receivable_open'),
        value: this.formatCurrency(current.receivable.openAmount, currency),
      });
      kpis.push({
        indicator: t('financial.dashboard.export.receivable_overdue'),
        value: this.formatAmountCount(
          current.receivable.overdueAmount,
          current.receivable.overdueCount,
          currency,
        ),
      });
      kpis.push({
        indicator: t('financial.dashboard.kpi.delinquency'),
        value: this.formatPercent(current.receivable.delinquency.rate),
      });
      if (current.receivable.dso !== null && current.receivable.dso !== undefined) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.dso'),
          value: t('financial.dashboard.kpi.days_value', {
            value: this.formatNumber(current.receivable.dso, 1),
          }),
        });
      }
      if (
        current.receivable.averageDelayDays !== null &&
        current.receivable.averageDelayDays !== undefined
      ) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.avg_delay'),
          value: t('financial.dashboard.kpi.days_value', {
            value: this.formatNumber(current.receivable.averageDelayDays, 1),
          }),
        });
      }
    }

    if (current.payable) {
      kpis.push({
        indicator: t('financial.dashboard.kpi.payable_open'),
        value: this.formatCurrency(current.payable.openAmount, currency),
      });
      kpis.push({
        indicator: t('financial.dashboard.export.payable_overdue'),
        value: this.formatAmountCount(
          current.payable.overdueAmount,
          current.payable.overdueCount,
          currency,
        ),
      });
      if (current.payable.dpo !== null && current.payable.dpo !== undefined) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.dpo'),
          value: t('financial.dashboard.kpi.days_value', {
            value: this.formatNumber(current.payable.dpo, 1),
          }),
        });
      }
    }

    if (current.cash) {
      if (current.cash.receivedAmount !== null && current.cash.receivedAmount !== undefined) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.received_period'),
          value: this.formatCurrency(current.cash.receivedAmount, currency),
        });
      }
      if (current.cash.paidAmount !== null && current.cash.paidAmount !== undefined) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.paid_period'),
          value: this.formatCurrency(current.cash.paidAmount, currency),
        });
      }
      if (current.cash.netAmount !== null && current.cash.netAmount !== undefined) {
        kpis.push({
          indicator: t('financial.dashboard.kpi.net_period'),
          value: this.formatCurrency(current.cash.netAmount, currency),
        });
      }
    }

    if (current.accounts) {
      kpis.push({
        indicator: t('financial.dashboard.accounts.total'),
        value: this.formatCurrency(current.accounts.balance, currency),
      });
    }

    if (current.charges) {
      kpis.push(
        {
          indicator: t('financial.dashboard.charges.open'),
          value: this.formatAmountCount(
            current.charges.openAmount,
            current.charges.openCount,
            currency,
          ),
        },
        {
          indicator: t('financial.dashboard.charges.overdue'),
          value: this.formatNumber(current.charges.overdueCount),
        },
        {
          indicator: t('financial.dashboard.charges.paid_period'),
          value: this.formatAmountCount(
            current.charges.paidPeriodAmount,
            current.charges.paidPeriodCount,
            currency,
          ),
        },
      );
    }

    const pay = this.paySummary();
    if (pay?.balances) {
      kpis.push(
        {
          indicator: t('financial.dashboard.pay.available'),
          value: this.formatCurrency(pay.balances.subaccount_balance, currency),
        },
        {
          indicator: t('financial.dashboard.pay.in_transit'),
          value: this.formatCurrency(pay.balances.payout_in_transit, currency),
        },
        {
          indicator: t('financial.dashboard.pay.paid_out'),
          value: this.formatCurrency(pay.balances.tenant_bank, currency),
        },
        {
          indicator: t('financial.dashboard.pay.fees'),
          value: this.formatCurrency(pay.balances.fees, currency),
        },
      );
    }

    const pushRecurring = (
      sectionKey: string,
      activeKey: string,
      suspendedKey: string,
      activeCount: number,
      suspendedCount: number,
      block: { mrr: number; arpu: number | null; churnCount30d: number; churnRate30d: number | null },
    ) => {
      const prefix = t(sectionKey);
      kpis.push(
        { indicator: `${prefix} — ${t(activeKey)}`, value: this.formatNumber(activeCount) },
        { indicator: `${prefix} — ${t(suspendedKey)}`, value: this.formatNumber(suspendedCount) },
        {
          indicator: `${prefix} — ${t('financial.dashboard.recurring.mrr')}`,
          value: this.formatCurrency(block.mrr, currency),
        },
        {
          indicator: `${prefix} — ${t('financial.dashboard.recurring.arpu')}`,
          value: this.formatCurrency(block.arpu, currency),
        },
        {
          indicator: `${prefix} — ${t('financial.dashboard.recurring.churn_30d')}`,
          value: this.formatChurn(block.churnCount30d, block.churnRate30d),
        },
      );
    };

    const billing = this.recurringBilling();
    if (billing) {
      pushRecurring(
        'financial.dashboard.recurring.customer_billing',
        'financial.dashboard.recurring.active_contracts',
        'financial.dashboard.recurring.suspended_contracts',
        billing.activeContracts,
        billing.suspendedContracts,
        billing,
      );
    }

    const isp = this.recurringIsp();
    if (isp) {
      pushRecurring(
        'financial.dashboard.recurring.isp',
        'financial.dashboard.recurring.active_subscribers',
        'financial.dashboard.recurring.suspended_subscribers',
        isp.activeSubscribers,
        isp.suspendedSubscribers,
        isp,
      );
    }

    const collection = this.collectionBlock();
    const collectionRows: DashboardExportRow[] = collection
      ? [
          {
            indicator: t('financial.dashboard.collection.issued'),
            value: this.formatAmountCount(
              collection.totals.issuedAmount,
              collection.totals.issuedCount,
              currency,
            ),
          },
          {
            indicator: t('financial.dashboard.collection.paid'),
            value: this.formatAmountCount(
              collection.totals.paidAmount,
              collection.totals.paidCount,
              currency,
            ),
          },
          {
            indicator: t('financial.dashboard.collection.conversion'),
            value: this.formatPercent(collection.totals.conversionRate, 1),
          },
          ...(collection.totals.averageDaysToPay !== null &&
          collection.totals.averageDaysToPay !== undefined
            ? [
                {
                  indicator: t('financial.dashboard.collection.avg_days'),
                  value: t('financial.dashboard.kpi.days_value', {
                    value: this.formatNumber(collection.totals.averageDaysToPay, 1),
                  }),
                },
              ]
            : []),
          {
            indicator: t('financial.dashboard.collection.fees'),
            value: this.formatCurrency(collection.fees.amount, currency),
          },
          {
            indicator: t('financial.dashboard.collection.net_received'),
            value: this.formatCurrency(collection.netReceived, currency),
          },
        ]
      : [];

    return {
      title: t('financial.dashboard.title'),
      tenantName: this.tenants.selectedTenant()?.EnvironmentName ?? '',
      periodLabel: `${this.formatDate(range.from)} – ${this.formatDate(range.to)}`,
      generatedAt: this.dates.formatDateTime(new Date()),
      lang: this.i18n.language(),
      indicatorHeader: t('financial.dashboard.export.indicator'),
      valueHeader: t('financial.dashboard.export.value'),
      tenantLabel: t('financial.dashboard.export.tenant'),
      periodHeaderLabel: t('financial.dashboard.period.label'),
      generatedAtLabel: t('Issued at'),
      kpisTitle: t('financial.dashboard.export.kpis'),
      kpis,
      receivableAgingTitle: t('financial.dashboard.aging.receivable_title'),
      receivableAging: this.receivableAging().map((item) => ({
        indicator: t(item.label),
        value: `${item.formattedValue} (${item.formattedCount})`,
      })),
      payableAgingTitle: t('financial.dashboard.aging.payable_title'),
      payableAging: this.payableAging().map((item) => ({
        indicator: t(item.label),
        value: `${item.formattedValue} (${item.formattedCount})`,
      })),
      collectionTitle: t('financial.dashboard.collection.title'),
      collection: collectionRows,
      seriesTitle: t('financial.dashboard.cashflow.title'),
      seriesHeaders: [
        t('financial.dashboard.export.series_bucket'),
        t('financial.dashboard.cashflow.received'),
        t('financial.dashboard.cashflow.paid'),
        t('financial.dashboard.cashflow.net'),
      ],
      series: this.cashFlow.value().map((point) => ({
        bucket: point.bucket,
        received: this.formatCurrency(point.inAmount, currency),
        paid: this.formatCurrency(point.outAmount, currency),
        net: this.formatCurrency(point.netAmount, currency),
      })),
    };
  }

  private buildDreExportData(): DreExportData {
    const t = (key: string) => this.i18n.t(key);
    const range = this.periodRange();
    const regimeKey =
      this.dreRegime() === 'cash'
        ? 'financial.dashboard.dre.regime.cash'
        : 'financial.dashboard.dre.regime.accrual';
    return {
      title: t('financial.dashboard.dre.title'),
      tenantName: this.tenants.selectedTenant()?.EnvironmentName ?? '',
      periodLabel: `${this.formatDate(range.from)} – ${this.formatDate(range.to)}`,
      regimeLabel: t(regimeKey),
      generatedAt: `${t('Issued at')}: ${this.dates.formatDateTime(new Date())}`,
      lang: this.i18n.language(),
      headers: [
        t('financial.dashboard.dre.columns.item'),
        t('financial.dashboard.dre.columns.amount'),
      ],
      rows: this.dreRows().map((row) => [
        t(String(row['label'] ?? '')),
        String(row['amountDisplay'] ?? ''),
      ]),
    };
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
  ): {
    route: string;
    queryParams: Record<string, string> | null;
    fragment?: string;
    severity: 'error' | 'warning';
  } {
    switch (code) {
      case 'projected_negative_balance':
      case 'financial.projected_negative_balance':
        return {
          route: '/financial/dashboard',
          queryParams: null,
          fragment: 'projection',
          severity: 'warning',
        };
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
