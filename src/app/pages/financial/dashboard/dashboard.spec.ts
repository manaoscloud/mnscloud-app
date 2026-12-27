import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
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
  type FinancialDre,
  type FinancialProjection,
  type FinancialRecurringResponse,
  type FinancialSeriesResponse,
} from './dashboard';
import { financialAiErrorKey, type FinancialAiStatusResponse } from '../shared/financial-ai';
import { FinancialDashboardAiPanelComponent } from './financial-dashboard-ai-panel';
import {
  buildDashboardCsv,
  buildDashboardPrintHtml,
} from './financial-dashboard-export';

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
  dreResponse?: FinancialDre | null | Error;
  aiStatus?: FinancialAiStatusResponse;
}

async function setupDashboard(payload: FinancialDashboard, options: SetupOptions | string = {}) {
  const opts: SetupOptions = typeof options === 'string' ? { initialPeriod: options } : options;
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
  api.get.and.callFake((async (url: string) => {
    if (url.startsWith('financial/ai/status')) {
      return {
        data: opts.aiStatus ?? {
          dashboardSummary: { ready: false, billing: 'unavailable' },
          ask: { ready: false, billing: 'unavailable' },
          delinquencyRisk: { ready: false, billing: 'unavailable' },
        },
      };
    }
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
    if (url.startsWith('financial/dashboard/dre')) {
      if (opts.dreResponse instanceof Error) throw opts.dreResponse;
      return { data: opts.dreResponse ?? null };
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
      {
        provide: AppI18nService,
        useValue: {
          language: signal('en-US'),
          t: (key: string, params?: Record<string, unknown>) =>
            params?.['value'] !== undefined ? `${key}:${params['value']}` : key,
        },
      },
      {
        provide: DateTimeFormatService,
        useValue: {
          formatDate: (v: string) => v.slice(0, 10),
          formatDateTime: (v: string | Date) => new Date(v).toISOString(),
        },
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

  it('renders DRE table with subtotals, negative error styling, expandable categories, uncategorized links, top 5 expenses and regime toggle', async () => {
    const dreData: FinancialDre = {
      regime: 'cash',
      period: { from: '2026-12-01', to: '2026-12-15' },
      groups: [
        {
          group: 'revenue',
          amount: 10000,
          categories: [{ categoryUUID: 'c1', code: '1.1', name: 'Vendas', amount: 10000 }],
        },
        { group: 'deduction', amount: 1000, categories: [] },
        {
          group: 'cost',
          amount: 4000,
          categories: [{ categoryUUID: 'c2', code: '3.1', name: 'Mercadorias', amount: 4000 }],
        },
        {
          group: 'operating_expense',
          amount: 6000,
          categories: [
            { categoryUUID: 'c3', code: '4.1', name: 'Pessoal', amount: 3000 },
            { categoryUUID: 'c4', code: '4.2', name: 'Aluguel', amount: 1200 },
            { categoryUUID: 'c5', code: '4.3', name: 'Energia', amount: 800 },
            { categoryUUID: 'c6', code: '4.4', name: 'Marketing', amount: 500 },
            { categoryUUID: 'c7', code: '4.5', name: 'Software', amount: 300 },
            { categoryUUID: 'c8', code: '4.6', name: 'Outras', amount: 200 },
          ],
        },
        { group: 'financial', amount: -200, categories: [] },
        { group: 'other', amount: 0, categories: [] },
      ],
      uncategorized: { income: 500, expense: 150 },
      totals: {
        grossRevenue: 10500,
        deductions: 1000,
        netRevenue: 9500,
        costs: 4000,
        grossProfit: 5500,
        operatingExpenses: 6150,
        operatingResult: -650,
        financialResult: -200,
        otherResult: 0,
        netResult: -850,
      },
    };

    const { el, component, fixture, api } = await setupDashboard(FULL_DASHBOARD, {
      dreResponse: dreData,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const dreSection = el.querySelector('[data-section="dre"]')!;
    expect(dreSection).not.toBeNull();
    expect(component.dreHasData()).toBeTrue();

    const rows = component.dreRows();
    const rowIds = rows.map((r) => r['id']);
    expect(rowIds).toContain('subtotal:net_revenue');
    expect(rowIds).toContain('subtotal:gross_profit');
    expect(rowIds).toContain('subtotal:operating_result');
    expect(rowIds).toContain('subtotal:financial_result');
    expect(rowIds).toContain('subtotal:net_result');
    expect(rowIds).toContain('uncategorized:income');
    expect(rowIds).toContain('uncategorized:expense');

    // Negative values styled with theme error token class
    expect(dreSection.querySelectorAll('.dre-negative').length).toBeGreaterThan(0);

    // Top 5 expenses bar chart
    expect(component.dreTopExpenses().length).toBe(5);
    expect(component.dreTopExpenses()[0].key).toBe('c2');

    // Uncategorized items render as plain text without links (no uncategorized filter in API)
    const links = Array.from(dreSection.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '');
    expect(links.some((h) => h.includes('/financial/receivables'))).toBeFalse();
    const uncatItems = Array.from(dreSection.querySelectorAll('.dre-uncategorized-item')).map((n) =>
      n.textContent?.trim() ?? '',
    );
    expect(uncatItems.length).toBe(2);

    // Expand group reveals category rows without translating category business data
    component.toggleDreGroup('revenue');
    fixture.detectChanges();
    const catRow = component.dreRows().find((r) => r['id'] === 'cat:revenue:c1');
    expect(catRow).toBeDefined();
    const labelColumn = component.dreTable.columns.find((c) => c.id === 'label')!;
    const translateSpy = jasmine.createSpy('translate').and.callFake((k: string) => `t:${k}`);
    expect(labelColumn.value!(catRow!, translateSpy, {})).toBe('1.1 — Vendas');
    expect(translateSpy).not.toHaveBeenCalled();
    const groupRow = component.dreRows().find((r) => r['id'] === 'group:revenue')!;
    expect(labelColumn.value!(groupRow, translateSpy, {})).toBe('t:financial.dashboard.dre.group.revenue');
    expect(translateSpy).toHaveBeenCalledWith('financial.dashboard.dre.group.revenue');

    // Toggle regime to accrual reloads with regime=accrual
    component.setDreRegime('accrual');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(
      api.get.calls
        .allArgs()
        .some(([u]) => String(u).startsWith('financial/dashboard/dre') && String(u).includes('regime=accrual')),
    ).toBeTrue();
  });

  it('renders DRE empty state with link to Categories when no DRE data exists', async () => {
    const { el, component } = await setupDashboard(FULL_DASHBOARD, { dreResponse: null });
    expect(component.dreHasData()).toBeFalse();
    const dreSection = el.querySelector('[data-section="dre"]')!;
    const link = dreSection.querySelector('a[href="/financial/categories"]');
    expect(link).not.toBeNull();
  });

  it('renders accounts balance tile, empty state, forecast toggle, and projected_negative_balance attention', async () => {
    const dashboardWithAccounts: FinancialDashboard = {
      ...FULL_DASHBOARD,
      accounts: {
        balance: 3500,
        count: 2,
        items: [
          { accountUUID: 'acc-1', name: 'Banco Principal', kind: 'bank', balance: 3000, isDefault: 1 },
          { accountUUID: 'acc-2', name: 'Caixa', kind: 'cash', balance: 500, isDefault: 0 },
        ],
      },
      attention: [
        ...FULL_DASHBOARD.attention,
        { code: 'projected_negative_balance', count: 1, amount: -250, date: '2026-12-28' },
      ],
    };

    const { el, api, component, fixture } = await setupDashboard(dashboardWithAccounts);
    const accountsSection = el.querySelector('[data-section="accounts"]')!;
    expect(accountsSection.textContent).toContain('Banco Principal');
    expect(accountsSection.textContent).toContain('Caixa');
    expect(accountsSection.querySelector('a[href="/financial/accounts"]')).not.toBeNull();

    const negAlert = component.attentionItems().find((i) => i.code === 'projected_negative_balance');
    expect(negAlert).toBeDefined();
    expect(negAlert?.fragment).toBe('projection');
    expect(negAlert?.severity).toBe('warning');

    component.setIncludeForecast(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(
      api.get.calls
        .allArgs()
        .some(([u]) => String(u).includes('financial/dashboard/projection') && String(u).includes('includeForecast=true')),
    ).toBeTrue();
  });

  it('renders accounts empty state with link to create first account when accounts list is empty', async () => {
    const emptyAccountsDashboard: FinancialDashboard = {
      ...FULL_DASHBOARD,
      accounts: { balance: 0, count: 0, items: [] },
    };
    const { el } = await setupDashboard(emptyAccountsDashboard);
    const accountsSection = el.querySelector('[data-section="accounts"]')!;
    const createLink = accountsSection.querySelector('a[href="/financial/accounts"]');
    expect(createLink).not.toBeNull();
  });

  it('hides AI summary and ask panels when features are not ready and never auto-generates', async () => {
    const { el, api } = await setupDashboard(FULL_DASHBOARD);
    expect(el.querySelector('[data-section="ai-summary"]')).toBeNull();
    expect(el.querySelector('[data-section="ai-ask"]')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('generates and renders AI summary with formatted facts and footer on click', async () => {
    const { el, api, fixture } = await setupDashboard(FULL_DASHBOARD, {
      aiStatus: {
        dashboardSummary: { ready: true, billing: 'included' },
        ask: { ready: false, billing: 'unavailable' },
        delinquencyRisk: { ready: false, billing: 'unavailable' },
      },
    });
    expect(el.querySelector('[data-section="ai-summary"]')).not.toBeNull();
    expect(api.post).not.toHaveBeenCalled();

    api.post.and.resolveTo({
      data: {
        period: { from: '2026-12-01', to: '2026-12-15' },
        generatedAt: '2026-12-15T10:05:00Z',
        facts: {
          overdueAmount: { label: 'Overdue', value: 3500, unit: 'brl' },
          delinquencyRate: { label: 'Delinquency', value: 12.5, unit: 'percent' },
          dso: { label: 'DSO', value: 28.4, unit: 'days' },
          overdueCount: { label: 'Titles', value: 3, unit: 'count' },
          minBalanceDate: { label: 'Min date', value: '2026-12-20', unit: 'date' },
        },
        summary: {
          headline: 'Receivables need attention',
          highlights: [{ text: 'Open titles remain healthy', factKeys: ['overdueCount'] }],
          risks: [{ text: 'Overdue share is elevated', factKeys: ['overdueAmount', 'delinquencyRate', 'dso', 'minBalanceDate'] }],
          actions: [{ text: 'Follow up overdue customers' }],
        },
      },
    });

    await (
      fixture.debugElement.query(By.directive(FinancialDashboardAiPanelComponent))
        .componentInstance as FinancialDashboardAiPanelComponent
    ).generateSummary();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledWith(
      'financial/ai/dashboard-summary',
      jasmine.objectContaining({ from: jasmine.any(String), to: jasmine.any(String) }),
      jasmine.any(Object),
    );
    const summaryEl = el.querySelector('[data-section="ai-summary"]')!;
    expect(summaryEl.textContent).toContain('Receivables need attention');
    expect(summaryEl.textContent).toContain('3,500.00');
    expect(summaryEl.textContent).toContain('12.5%');
    expect(summaryEl.textContent).toContain('2026-12-20');
    expect(summaryEl.textContent).toContain('financial.ai.summary.footer');
  });

  it('shows non-blocking error inside AI summary card without breaking the dashboard', async () => {
    const { el, api, fixture } = await setupDashboard(FULL_DASHBOARD, {
      aiStatus: {
        dashboardSummary: { ready: true, billing: 'included' },
        ask: { ready: false, billing: 'unavailable' },
        delinquencyRisk: { ready: false, billing: 'unavailable' },
      },
    });
    api.post.and.rejectWith({ status: 503, error: { code: 'FIN_AI_UNAVAILABLE' } });

    await (
      fixture.debugElement.query(By.directive(FinancialDashboardAiPanelComponent))
        .componentInstance as FinancialDashboardAiPanelComponent
    ).generateSummary();
    fixture.detectChanges();

    const summaryEl = el.querySelector('[data-section="ai-summary"]')!;
    expect(summaryEl.textContent).toContain('financial.ai.error.FIN_AI_UNAVAILABLE');
    expect(el.querySelector('[data-section="dre"]')).not.toBeNull();
  });

  it('validates ask input, submits question, and handles billing blocked states', async () => {
    const { el, api, fixture } = await setupDashboard(FULL_DASHBOARD, {
      aiStatus: {
        dashboardSummary: { ready: false, billing: 'unavailable' },
        ask: { ready: true, billing: 'billable' },
        delinquencyRisk: { ready: false, billing: 'unavailable' },
      },
    });

    const aiPanel = fixture.debugElement.query(
      By.directive(FinancialDashboardAiPanelComponent),
    ).componentInstance as FinancialDashboardAiPanelComponent;

    expect(el.querySelector('#financial-ai-ask-input')).not.toBeNull();
    expect(aiPanel.askForm().invalid()).toBeTrue();

    aiPanel.askModel.set({ question: 'ab' });
    fixture.detectChanges();
    expect(aiPanel.askForm().invalid()).toBeTrue();

    aiPanel.askModel.set({ question: 'x'.repeat(501) });
    fixture.detectChanges();
    expect(aiPanel.askForm().invalid()).toBeTrue();

    aiPanel.askModel.set({ question: 'Which receivables are overdue?' });
    fixture.detectChanges();
    expect(aiPanel.askForm().invalid()).toBeFalse();

    api.post.and.resolveTo({
      data: {
        answer: 'Three receivables are overdue.',
        sources: ['financial_receivables_list'],
      },
    });
    await aiPanel.submitAsk();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledWith(
      'financial/ai/ask',
      { question: 'Which receivables are overdue?' },
      jasmine.any(Object),
    );
    const askEl = el.querySelector('[data-section="ai-ask"]')!;
    expect(askEl.textContent).toContain('Three receivables are overdue.');
    expect(askEl.textContent).toContain('financial_receivables_list');
  });

  it('shows billing reason instead of input when ask billing is no_credit or not_entitled', async () => {
    const noCredit = await setupDashboard(FULL_DASHBOARD, {
      aiStatus: {
        dashboardSummary: { ready: false, billing: 'unavailable' },
        ask: { ready: true, billing: 'no_credit' },
        delinquencyRisk: { ready: false, billing: 'unavailable' },
      },
    });
    expect(noCredit.el.querySelector('#financial-ai-ask-input')).toBeNull();
    expect(noCredit.el.querySelector('[data-section="ai-ask"]')?.textContent).toContain(
      'financial.ai.ask.billing.no_credit',
    );
  });

  it('keeps ask enabled for invalid input and marks the question field on submit', async () => {
    const { el, fixture } = await setupDashboard(FULL_DASHBOARD, {
      aiStatus: {
        dashboardSummary: { ready: false, billing: 'unavailable' },
        ask: { ready: true, billing: 'billable' },
        delinquencyRisk: { ready: false, billing: 'unavailable' },
      },
    });
    const panel = fixture.debugElement.query(
      By.directive(FinancialDashboardAiPanelComponent),
    ).componentInstance as FinancialDashboardAiPanelComponent;
    const send = el.querySelector('[data-section="ai-ask"] button') as HTMLButtonElement;
    expect(send.disabled).toBeFalse();
    await panel.submitAsk();
    fixture.detectChanges();
    expect(send.disabled).toBeFalse();
    expect(panel.askSubmitAttempted()).toBeTrue();
    expect(el.querySelector('[data-field-key="question"]')).not.toBeNull();
    expect(el.querySelector('mat-error')).not.toBeNull();
  });

  it('maps AI error bodies and status fallbacks to translated keys', () => {
    expect(financialAiErrorKey({ error: { error: 'AI_INPUT_TOO_LARGE' } })).toBe(
      'financial.ai.error.AI_INPUT_TOO_LARGE',
    );
    expect(financialAiErrorKey({ error: { error: 'QUESTION_INVALID' } })).toBe(
      'financial.ai.error.QUESTION_INVALID',
    );
    expect(financialAiErrorKey({ status: 400 })).toBe('financial.ai.error.QUESTION_INVALID');
    expect(financialAiErrorKey({ status: 413 })).toBe('financial.ai.error.AI_INPUT_TOO_LARGE');
    expect(financialAiErrorKey({ status: 429 })).toBe('financial.ai.error.AI_RATE_LIMIT');
  });

  it('builds escaped CSV and printable HTML for the dashboard', () => {
    const { csv, rowCount } = buildDashboardCsv({
      title: 'Financial Dashboard',
      tenantName: '=Evil<Tenant>',
      periodLabel: '2026-12-01 – 2026-12-15',
      generatedAt: '2026-12-15 10:00',
      lang: 'pt-BR',
      indicatorHeader: 'Indicador',
      valueHeader: 'Valor',
      tenantLabel: 'Empresa',
      periodHeaderLabel: 'Período',
      generatedAtLabel: 'Emitido em',
      kpisTitle: 'Indicadores',
      kpis: [{ indicator: '=Receivable;Open', value: 'R$ 1.000,00' }],
      receivableAgingTitle: 'Aging Recebíveis',
      receivableAging: [{ indicator: '1-15', value: 'R$ 200,00 (1)' }],
      payableAgingTitle: 'Aging Pagáveis',
      payableAging: [],
      collectionTitle: 'Cobrança',
      collection: [{ indicator: 'Emitido', value: 'R$ 500,00 (2)' }],
      seriesTitle: 'Fluxo',
      seriesHeaders: ['Período', 'Recebido', 'Pago', 'Saldo'],
      series: [{ bucket: '2026-12-01', received: 'R$ 100', paid: 'R$ 50', net: 'R$ 50' }],
    });

    expect(rowCount).toBeGreaterThan(3);
    expect(csv).toContain('Indicador;Valor\r\n');
    expect(csv).toContain('"\'=Receivable;Open";R$ 1.000,00\r\n');

    const html = buildDashboardPrintHtml({
      title: 'Financial Dashboard',
      tenantName: '<script>alert(1)</script>',
      periodLabel: '2026-12-01 – 2026-12-15',
      generatedAt: '2026-12-15 10:00',
      lang: 'pt-BR',
      indicatorHeader: 'Indicador',
      valueHeader: 'Valor',
      tenantLabel: 'Empresa',
      periodHeaderLabel: 'Período',
      generatedAtLabel: 'Emitido em',
      kpisTitle: 'Indicadores',
      kpis: [{ indicator: 'Open', value: 'R$ 1.000,00' }],
      receivableAgingTitle: 'Aging Recebíveis',
      receivableAging: [],
      payableAgingTitle: 'Aging Pagáveis',
      payableAging: [],
      collectionTitle: 'Cobrança',
      collection: [],
      seriesTitle: 'Fluxo',
      seriesHeaders: ['Período', 'Recebido', 'Pago', 'Saldo'],
      series: [],
    });

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('2026-12-01 – 2026-12-15');
    expect(html).toContain('2026-12-15 10:00');
  });

  it('calls financial/exports/audit on dashboard CSV export and downloads even if audit fails', async () => {
    const { component, api } = await setupDashboard(FULL_DASHBOARD);
    api.post.and.rejectWith(new Error('audit down'));
    let exportedBlob: Blob | null = null;
    spyOn(URL, 'createObjectURL').and.callFake(((obj: Blob | MediaSource) => {
      if (obj instanceof Blob) exportedBlob = obj;
      return 'blob:mock';
    }) as typeof URL.createObjectURL);
    spyOn(URL, 'revokeObjectURL');
    const anchor = document.createElement('a');
    spyOn(anchor, 'click');
    const origCreate = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake(((tag: string) =>
      tag === 'a' ? anchor : origCreate(tag)) as typeof document.createElement);

    await component.exportDashboardCsv();

    expect(api.post).toHaveBeenCalledWith(
      'financial/exports/audit',
      jasmine.objectContaining({
        resource: 'dashboard',
        format: 'csv',
        capped: false,
      }),
      { silent: true },
    );
    expect(anchor.click).toHaveBeenCalled();
    expect(exportedBlob).not.toBeNull();
    const csvText = await exportedBlob!.text();
    expect(csvText).toContain('financial.dashboard.kpi.received_period');
    expect(csvText).toContain('financial.dashboard.kpi.paid_period');
    expect(csvText).toContain('financial.dashboard.kpi.net_period');
    expect(csvText).toContain('financial.dashboard.charges.open');
    expect(csvText).toContain('financial.dashboard.charges.overdue');
    expect(csvText).toContain('financial.dashboard.charges.paid_period');
    expect(csvText).toContain('financial.dashboard.recurring.customer_billing');
    expect(csvText).toContain('financial.dashboard.recurring.isp');
    expect(csvText).toContain('financial.dashboard.collection.avg_days');
  });
});
