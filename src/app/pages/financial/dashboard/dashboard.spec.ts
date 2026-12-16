import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { TenantService } from '../../../services/tenant.service';
import {
  FinancialDashboardPage,
  resolvePeriodRange,
  type FinancialCollectionResponse,
  type FinancialDashboard,
  type FinancialProjection,
  type FinancialRecurringResponse,
  type FinancialSeriesResponse,
} from './dashboard';

const FULL_DASHBOARD: FinancialDashboard = {
  generatedAt: '2026-12-15T10:00:00Z',
  currency: 'BRL',
  period: {
    from: '2026-12-01',
    to: '2026-12-15',
    previousFrom: '2026-11-01',
    previousTo: '2026-11-15',
  },
  receivable: {
    openAmount: 15000,
    openCount: 12,
    overdueAmount: 3500,
    overdueCount: 3,
    dueTodayAmount: 800,
    dueTodayCount: 1,
    due7Amount: 2400,
    due7Count: 4,
    due30Amount: 9000,
    due30Count: 8,
    dso: 28.4,
    averageDelayDays: 6.5,
    aging: [
      { bucket: '1-15', amount: 1500, count: 2 },
      { bucket: '16-30', amount: 0, count: 0 },
      { bucket: '31-60', amount: 2000, count: 1 },
      { bucket: '61-90', amount: 0, count: 0 },
      { bucket: '90+', amount: 0, count: 0 },
    ],
    delinquency: { rate: 12.5, overdueAmount: 3500, baseAmount: 28000, windowDays: 90 },
    topDebtors: [
      {
        customerUUID: 'cust-1',
        customer: 'Acme Telecom',
        amount: 2000,
        count: 1,
        oldestDueDate: '2026-11-05',
      },
    ],
  },
  payable: {
    openAmount: 7200,
    openCount: 5,
    overdueAmount: 400,
    overdueCount: 1,
    dueTodayAmount: 0,
    dueTodayCount: 0,
    due7Amount: 1800,
    due7Count: 2,
    due30Amount: 5000,
    due30Count: 4,
    dpo: 19.2,
    aging: [
      { bucket: '1-15', amount: 400, count: 1 },
      { bucket: '16-30', amount: 0, count: 0 },
      { bucket: '31-60', amount: 0, count: 0 },
      { bucket: '61-90', amount: 0, count: 0 },
      { bucket: '90+', amount: 0, count: 0 },
    ],
    upcoming: [
      {
        payableUUID: 'pay-1',
        supplier: 'Cloud Fiber',
        description: 'Link IP',
        dueDate: '2026-12-18',
        amount: 1200,
      },
    ],
  },
  cash: {
    receivedAmount: 22000,
    receivedPrevious: 18000,
    paidAmount: 9000,
    paidPrevious: 8000,
    netAmount: 13000,
    netPrevious: 10000,
  },
  charges: {
    openCount: 6,
    openAmount: 4500,
    overdueCount: 2,
    paidPeriodCount: 14,
    paidPeriodAmount: 19000,
    canceledPeriodCount: 1,
  },
  attention: [
    { code: 'financial.receivables_due_today', count: 1, amount: 800 },
    { code: 'financial.charges_overdue', count: 2 },
  ],
};

const SERIES_BY_METRIC: Record<string, FinancialSeriesResponse> = {
  received: {
    metric: 'received',
    granularity: 'day',
    from: '2026-12-01',
    to: '2026-12-15',
    items: [
      { bucket: '2026-12-01', amount: 5000, count: 2 },
      { bucket: '2026-12-02', amount: 3000, count: 1 },
    ],
  },
  paid: {
    metric: 'paid',
    granularity: 'day',
    from: '2026-12-01',
    to: '2026-12-15',
    items: [
      { bucket: '2026-12-01', amount: 2000, count: 1 },
      { bucket: '2026-12-02', amount: 4000, count: 2 },
    ],
  },
  net: {
    metric: 'net',
    granularity: 'day',
    from: '2026-12-01',
    to: '2026-12-15',
    items: [
      { bucket: '2026-12-01', amount: 3000, count: 3 },
      { bucket: '2026-12-02', amount: -1000, count: 3 },
    ],
  },
};

const PROJECTION_DATA: FinancialProjection = {
  horizonDays: 30,
  overdueReceivable: 3500,
  overduePayable: 400,
  days: [
    { date: '2026-12-15', expectedIn: 800, expectedOut: 0, net: 800 },
    { date: '2026-12-18', expectedIn: 0, expectedOut: 1200, net: -1200 },
  ],
};

const COLLECTION_DATA: FinancialCollectionResponse = {
  collection: {
    period: { from: '2026-12-01', to: '2026-12-15' },
    methods: [
      {
        method: 'PIX',
        issuedCount: 10,
        issuedAmount: 5000,
        paidCount: 8,
        paidAmount: 4000,
        conversionRate: 80,
        averageDaysToPay: 1.2,
        canceledCount: 1,
        canceledAmount: 500,
        refundedCount: 0,
        refundedAmount: 0,
      },
      {
        method: 'BOLETO',
        issuedCount: 6,
        issuedAmount: 6000,
        paidCount: 4,
        paidAmount: 4000,
        conversionRate: 66.7,
        averageDaysToPay: 3.5,
        canceledCount: 1,
        canceledAmount: 1000,
        refundedCount: 1,
        refundedAmount: 500,
      },
      {
        method: 'CREDIT_CARD',
        issuedCount: 4,
        issuedAmount: 2000,
        paidCount: 3,
        paidAmount: 1500,
        conversionRate: 75,
        averageDaysToPay: 0.5,
        canceledCount: 0,
        canceledAmount: 0,
        refundedCount: 0,
        refundedAmount: 0,
      },
    ],
    totals: {
      issuedCount: 20,
      issuedAmount: 13000,
      paidCount: 15,
      paidAmount: 9500,
      conversionRate: 75,
      averageDaysToPay: 1.7,
      canceledCount: 2,
      canceledAmount: 1500,
      refundedCount: 1,
      refundedAmount: 500,
    },
    fees: { amount: 180, count: 15 },
    netReceived: 8820,
  },
  pay: {
    configured: true,
    kyc: { general: 'APPROVED', documentation: 'APPROVED', bankAccount: 'APPROVED' },
    bankBalance: 12000,
    balances: {
      subaccount_balance: 10500,
      customer_receipts: 15000,
      fees: 320,
      payout_in_transit: 1200,
      tenant_bank: 3000,
    },
  },
};

const RECURRING_DATA: FinancialRecurringResponse = {
  customerBilling: {
    activeContracts: 42,
    suspendedContracts: 3,
    mrr: 18500,
    arpu: 440.48,
    churnCount30d: 2,
    churnRate30d: 4.5,
  },
  isp: {
    activeSubscribers: 120,
    suspendedSubscribers: 5,
    mrr: 14400,
    arpu: 120,
    churnCount30d: 4,
    churnRate30d: 3.2,
  },
};

interface SetupOptions {
  initialPeriod?: string;
  collectionResponse?: FinancialCollectionResponse | Error;
  recurringResponse?: FinancialRecurringResponse | Error;
}

async function setupDashboard(payload: FinancialDashboard, options: SetupOptions | string = {}) {
  const opts: SetupOptions = typeof options === 'string' ? { initialPeriod: options } : options;
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
  api.get.and.callFake((async (url: string) => {
    if (url.startsWith('financial/dashboard/series')) {
      const metric = new URLSearchParams(url.split('?')[1] ?? '').get('metric') ?? 'received';
      return { data: SERIES_BY_METRIC[metric] ?? SERIES_BY_METRIC['received'] };
    }
    if (url.startsWith('financial/dashboard/projection')) {
      return { data: PROJECTION_DATA };
    }
    if (url.startsWith('financial/dashboard/collection')) {
      if (opts.collectionResponse instanceof Error) throw opts.collectionResponse;
      return { data: opts.collectionResponse ?? COLLECTION_DATA };
    }
    if (url.startsWith('financial/dashboard/recurring')) {
      if (opts.recurringResponse instanceof Error) throw opts.recurringResponse;
      return { data: opts.recurringResponse ?? RECURRING_DATA };
    }
    return { data: payload };
  }) as unknown as ApiService['get']);

  await TestBed.configureTestingModule({
    imports: [FinancialDashboardPage, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap(
              opts.initialPeriod ? { period: opts.initialPeriod } : {},
            ),
          },
        },
      },
      { provide: ApiService, useValue: api },
      {
        provide: AuthService,
        useValue: {
          user: signal({ uuid: 'user-1' }),
          isLoggedIn: () => true,
          sessionGeneration: signal(1),
          hasPermission: () => true,
        },
      },
      { provide: TenantService, useValue: { selectedTenant: signal({ EnvironmentUUID: 'env-1' }) } },
      { provide: AppI18nService, useValue: { language: signal('en-US') } },
      {
        provide: DateTimeFormatService,
        useValue: { formatDate: (v: string) => v.slice(0, 10) },
      },
    ],
  }).compileComponents();

  const router = TestBed.inject(Router);
  const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

  const fixture = TestBed.createComponent(FinancialDashboardPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    fixture,
    component: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    api,
    navigateSpy,
  };
}

describe('FinancialDashboardPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('resolves period ranges with day granularity for months and month granularity for 3m/6m/12m', () => {
    const ref = new Date(2026, 11, 15); // 2026-12-15
    expect(resolvePeriodRange('current', ref)).toEqual({
      from: '2026-12-01',
      to: '2026-12-15',
      granularity: 'day',
    });
    expect(resolvePeriodRange('previous', ref)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
      granularity: 'day',
    });
    expect(resolvePeriodRange('3m', ref)).toEqual({
      from: '2026-10-01',
      to: '2026-12-15',
      granularity: 'month',
    });
    expect(resolvePeriodRange('6m', ref)).toEqual({
      from: '2026-07-01',
      to: '2026-12-15',
      granularity: 'month',
    });
    expect(resolvePeriodRange('12m', ref)).toEqual({
      from: '2026-01-01',
      to: '2026-12-15',
      granularity: 'month',
    });
  });

  it('renders KPIs, DSO/DPO/delay tiles, cash-flow and projection charts, aging, lists and attention', async () => {
    const { el, component } = await setupDashboard(FULL_DASHBOARD);

    expect(component.dashboard.hasData()).toBeTrue();
    expect(el.querySelectorAll('.dashboard-metric').length).toBe(7); // 4 main + DSO/avgDelay/DPO
    expect(el.querySelectorAll('mns-cash-flow-chart').length).toBe(2);
    expect(el.querySelectorAll('mns-horizontal-bar-chart').length).toBe(3); // receivable + payable + collection
    expect(el.querySelectorAll('mns-global-table').length).toBe(1);
    expect(el.querySelectorAll('mns-dashboard-record-list').length).toBe(2);
    expect(el.querySelectorAll('.dashboard-strip-item').length).toBe(26);
    expect(el.querySelectorAll('.dashboard-alert-link').length).toBe(2);
    expect(el.querySelectorAll('.dashboard-delta.delta-up').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.dashboard-delta.delta-down').length).toBeGreaterThan(0);
    expect(el.querySelector('[data-section="collection"]')).not.toBeNull();
    expect(el.querySelector('[data-section="pay"]')).not.toBeNull();
    expect(el.querySelector('[data-section="recurring"]')).not.toBeNull();

    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&aging=31-60'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&customerUUID=cust-1'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payables?dueFrom=2026-12-18&dueTo=2026-12-18'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payment-charges?status=overdue'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/mnscloud-pay/summary'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/mnscloud-pay/statement'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/mnscloud-pay/payouts'))).toBeTrue();
  });

  it('reads initial period from query params and persists period changes to URL', async () => {
    const { component, fixture, api, navigateSpy } = await setupDashboard(FULL_DASHBOARD, '3m');

    expect(component.period()).toBe('3m');
    expect(component.periodRange().granularity).toBe('month');

    api.get.calls.reset();
    component.setPeriod('6m');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.period()).toBe('6m');
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { period: '6m' },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
    expect(api.get.calls.allArgs().some(([url]) => url.startsWith('financial/dashboard?from='))).toBeTrue();
    expect(
      api.get.calls
        .allArgs()
        .some(([url]) => url.includes('financial/dashboard/series') && url.includes('granularity=month')),
    ).toBeTrue();
  });

  it('hides collection on 403 without error banner and renders only non-null pay and recurring blocks', async () => {
    const { el, api } = await setupDashboard(FULL_DASHBOARD, {
      collectionResponse: Object.assign(new Error('Forbidden'), { status: 403 }),
      recurringResponse: { customerBilling: RECURRING_DATA.customerBilling, isp: null },
    });

    expect(api.get.calls.allArgs().some(([u, opts]) => u.startsWith('financial/dashboard/collection') && opts?.silent === true)).toBeTrue();
    expect(el.querySelector('[data-section="collection"]')).toBeNull();
    expect(el.querySelector('[data-section="pay"]')).toBeNull();
    expect(el.querySelector('[data-section="recurring-billing"]')).not.toBeNull();
    expect(el.querySelector('[data-section="recurring-isp"]')).toBeNull();
    expect(el.querySelector('.dashboard-message')).toBeNull();
  });

  it('hides pay and recurring sections when both are null', async () => {
    const { el } = await setupDashboard(FULL_DASHBOARD, {
      collectionResponse: { collection: COLLECTION_DATA.collection, pay: null },
      recurringResponse: { customerBilling: null, isp: null },
    });

    expect(el.querySelector('[data-section="collection"]')).not.toBeNull();
    expect(el.querySelector('[data-section="pay"]')).toBeNull();
    expect(el.querySelector('[data-section="recurring"]')).toBeNull();
  });

  it('omits null blocks and null DSO/DPO/averageDelay without rendering fake zeroes', async () => {
    const { el, component } = await setupDashboard({
      ...FULL_DASHBOARD,
      receivable: {
        ...FULL_DASHBOARD.receivable!,
        dso: null,
        averageDelayDays: null,
      },
      payable: null,
      charges: null,
      cash: {
        receivedAmount: 22000,
        receivedPrevious: 18000,
        paidAmount: null,
        paidPrevious: null,
        netAmount: null,
        netPrevious: null,
      },
      attention: [],
    });

    expect(component.cashSummary()?.label).toBe('financial.dashboard.kpi.received_period');
    expect(el.querySelectorAll('.dashboard-metric').length).toBe(3);
    expect(el.querySelectorAll('mns-horizontal-bar-chart').length).toBe(2); // receivable + collection
    expect(el.querySelectorAll('mns-dashboard-record-list').length).toBe(1);
    expect(el.querySelectorAll('mns-cash-flow-chart').length).toBe(2);
    expect(el.querySelector('.dashboard-alert-link')).toBeNull();
  });
});
