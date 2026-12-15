import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import {
  HorizontalBarChartComponent,
  type HorizontalBarItem,
  type HorizontalBarTone,
} from '../../../shared/charts/horizontal-bar-chart';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import {
  DashboardRecordListComponent,
  type DashboardRecord,
} from '../../../shared/dashboard/dashboard-record-list';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';

export type FinancialAgingBucketKey = '1-15' | '16-30' | '31-60' | '61-90' | '90+';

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
  topDebtors: FinancialTopDebtor[];
}

export interface FinancialPayableBlock extends FinancialTitleSummary {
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

const AGING_LABEL_KEY: Record<FinancialAgingBucketKey, string> = {
  '1-15': 'financial.dashboard.aging.1_15',
  '16-30': 'financial.dashboard.aging.16_30',
  '31-60': 'financial.dashboard.aging.31_60',
  '61-90': 'financial.dashboard.aging.61_90',
  '90+': 'financial.dashboard.aging.90_plus',
};

function addIsoDays(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate.slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-financial-dashboard',
  standalone: true,
  imports: [
    DashboardPageComponent,
    DashboardRecordListComponent,
    HorizontalBarChartComponent,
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

  readonly dashboard = dashboardResource({
    defaultValue: EMPTY_FINANCIAL_DASHBOARD,
    loader: async () => {
      const response = await this.api.get<{ data: FinancialDashboard }>('financial/dashboard', {
        timeout: 30000,
      });
      return response.data ?? EMPTY_FINANCIAL_DASHBOARD;
    },
  });

  readonly data = computed(() => this.dashboard.value());
  readonly currency = computed(() => this.data().currency || 'BRL');
  readonly todayIso = computed(
    () => this.data().period?.to || this.data().cash?.period?.to || localTodayIso(),
  );
  readonly next7Iso = computed(() => addIsoDays(this.todayIso(), 7));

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

  formatCurrency(value: number | null | undefined, currency = this.currency()): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return new Intl.NumberFormat(this.i18n.language(), {
      style: 'currency',
      currency: currency || 'BRL',
    }).format(Number(value));
  }

  formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return new Intl.NumberFormat(this.i18n.language()).format(Number(value));
  }

  formatPercent(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return `${new Intl.NumberFormat(this.i18n.language(), { maximumFractionDigits: 2 }).format(Number(value))}%`;
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    return this.dates.formatDate(value.includes('T') ? value : `${value}T00:00:00Z`) || '—';
  }

  formatDelta(current: number | null | undefined, previous: number | null | undefined): string {
    if (current == null || previous == null || previous === 0) return '';
    const diff = current - previous;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${this.formatCurrency(diff)}`;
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
      case 'financial.receivables_overdue_30':
        return {
          route: '/financial/receivables',
          queryParams: { status: 'overdue' },
          severity: 'error',
        };
      case 'financial.charges_overdue':
        return {
          route: '/financial/payment-charges',
          queryParams: { status: 'overdue' },
          severity: 'error',
        };
      case 'financial.pay_payout_failed':
        return {
          route: '/financial/mnscloud-pay/payouts',
          queryParams: null,
          severity: 'error',
        };
      case 'financial.pay_kyc_pending':
        return {
          route: '/financial/mnscloud-pay/summary',
          queryParams: null,
          severity: 'warning',
        };
      default:
        return {
          route: '/financial/receivables',
          queryParams: null,
          severity: 'warning',
        };
    }
  }
}
