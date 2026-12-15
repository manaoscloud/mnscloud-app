import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { TenantService } from '../../../services/tenant.service';
import { FinancialDashboardPage, type FinancialDashboard } from './dashboard';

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

async function setupDashboard(payload: FinancialDashboard) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
  api.get.and.resolveTo({ data: payload });

  await TestBed.configureTestingModule({
    imports: [FinancialDashboardPage, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    providers: [
      provideRouter([]),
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

  const fixture = TestBed.createComponent(FinancialDashboardPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

describe('FinancialDashboardPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders KPIs, aging bars, top debtors, upcoming payables, charges and attention links', async () => {
    const { el, component } = await setupDashboard(FULL_DASHBOARD);

    expect(component.dashboard.hasData()).toBeTrue();
    expect(el.querySelectorAll('.dashboard-metric').length).toBe(4);
    expect(el.querySelectorAll('mns-horizontal-bar-chart').length).toBe(2);
    expect(el.querySelectorAll('mns-dashboard-record-list').length).toBe(2);
    expect(el.querySelectorAll('.dashboard-strip-item').length).toBe(3);
    expect(el.querySelectorAll('.dashboard-alert-link').length).toBe(2);

    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&aging=31-60'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/receivables?status=overdue&customerUUID=cust-1'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payables?dueFrom=2026-12-18&dueTo=2026-12-18'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/payment-charges?status=overdue'))).toBeTrue();
  });

  it('omits null blocks without rendering fake zeroes', async () => {
    const { el, component } = await setupDashboard({
      ...FULL_DASHBOARD,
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
    expect(el.querySelector('.dashboard-strip')).toBeNull();
    expect(el.querySelector('.dashboard-alert-link')).toBeNull();
  });
});
