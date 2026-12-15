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
  type FinancialDashboard,
  type FinancialProjection,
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

async function setupDashboard(payload: FinancialDashboard, initialPeriod?: string) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
  api.get.and.callFake((async (url: string) => {
    if (url.startsWith('financial/dashboard/series')) {
      const metric = new URLSearchParams(url.split('?')[1] ?? '').get('metric') ?? 'received';
      return { data: SERIES_BY_METRIC[metric] ?? SERIES_BY_METRIC['received'] };
    }
    if (url.startsWith('financial/dashboard/projection')) {
      return { data: PROJECTION_DATA };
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
            queryParamMap: convertToParamMap(initialPeriod ? { period: initialPeriod } : {}),
          },
        },
      },
      { provide: ApiService, useValue: api },
      { provide: AuthService, useValue: { user: signal({ uuid: 'user-1' }) } },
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
    expect(el.querySelectorAll('mns-horizontal-bar-chart').length).toBe(2);
    expect(el.querySelectorAll('mns-dashboard-record-list').length).toBe(2);
    expect(el.querySelectorAll('.dashboard-strip-item').length).toBe(6); // 3 cash + 3 charges
    expect(el.querySelectorAll('.dashboard-alert-link').length).toBe(2);
    expect(el.querySelectorAll('.dashboard-delta.delta-up').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.dashboard-delta.delta-down').length).toBeGreaterThan(0);

    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&aging=31-60'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&customerUUID=cust-1'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payables?dueFrom=2026-12-18&dueTo=2026-12-18'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payment-charges?status=overdue'))).toBeTrue();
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
    expect(el.querySelectorAll('mns-horizontal-bar-chart').length).toBe(1);
    expect(el.querySelectorAll('mns-dashboard-record-list').length).toBe(1);
    expect(el.querySelectorAll('mns-cash-flow-chart').length).toBe(2);
    expect(el.querySelector('.dashboard-alert-link')).toBeNull();
  });
});
