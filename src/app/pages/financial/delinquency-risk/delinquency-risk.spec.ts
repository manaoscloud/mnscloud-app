import { BreakpointObserver } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { TenantService } from '../../../services/tenant.service';
import {
  FinancialDelinquencyRiskPage,
  riskBandChipClass,
} from './delinquency-risk';
import type {
  FinancialAiStatusResponse,
  FinancialDelinquencyRiskRow,
} from '../shared/financial-ai';

const SAMPLE_ROWS: FinancialDelinquencyRiskRow[] = [
  {
    CustomerUUID: 'cust-1',
    CustomerName: 'Acme Telecom',
    OpenAmount: 5000,
    OverdueAmount: 3500,
    OverdueCount: 2,
    MaxDaysOverdue: 45,
    PaidCount12m: 4,
    OnTimeRatio12m: 0.75,
    AvgDelayDays12m: 5.5,
    ReversalCount12m: 1,
    LastPaymentDate: '2026-11-20',
    RiskScore: 68,
    RiskBand: 'high',
  },
  {
    CustomerUUID: 'cust-2',
    CustomerName: 'Beta Fiber',
    OpenAmount: 1200,
    OverdueAmount: 0,
    OverdueCount: 0,
    MaxDaysOverdue: 0,
    PaidCount12m: 6,
    OnTimeRatio12m: 1,
    AvgDelayDays12m: 0,
    ReversalCount12m: 0,
    LastPaymentDate: '2026-12-01',
    RiskScore: 0,
    RiskBand: 'low',
  },
];

async function setupRiskPage(
  aiStatus: FinancialAiStatusResponse = {
    dashboardSummary: { ready: false, billing: 'unavailable' },
    ask: { ready: false, billing: 'unavailable' },
    delinquencyRisk: { ready: false, billing: 'unavailable' },
  },
) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
  api.get.and.callFake((async (url: string) => {
    if (url.startsWith('financial/ai/status')) {
      return { data: aiStatus };
    }
    if (url.startsWith('financial/delinquency-risk')) {
      return {
        data: {
          items: SAMPLE_ROWS,
          total: SAMPLE_ROWS.length,
          limit: 100,
          offset: 0,
        },
      };
    }
    return { data: null };
  }) as unknown as ApiService['get']);

  await TestBed.configureTestingModule({
    imports: [FinancialDelinquencyRiskPage, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    providers: [
      provideRouter([]),
      { provide: ApiService, useValue: api },
      {
        provide: SnackbarService,
        useValue: jasmine.createSpyObj<SnackbarService>('SnackbarService', ['warning', 'error', 'success']),
      },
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
        useValue: { formatDate: (v: string) => v.slice(0, 10) },
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(FinancialDelinquencyRiskPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    fixture,
    component: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    api,
    router: TestBed.inject(Router),
  };
}

describe('FinancialDelinquencyRiskPage', () => {
  it('renders global table with paging and hides Explain with AI when not ready', async () => {
    const { el, component } = await setupRiskPage();
    expect(el.querySelector('mns-global-table')).not.toBeNull();
    expect(component.rows().length).toBe(2);
    expect(el.textContent).not.toContain('financial.ai.risk.explain');
    expect(riskBandChipClass('high')).toBe('chip-danger');
    expect(riskBandChipClass('medium')).toBe('chip-warning');
    expect(riskBandChipClass('low')).toBe('chip-success');
  });

  it('navigates to receivables filtered by CustomerUUID when opening customer receivables', async () => {
    const { component, router } = await setupRiskPage();
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
    component.openCustomerReceivables(component.rows()[0]);
    expect(navSpy).toHaveBeenCalledWith(['/financial/receivables'], {
      queryParams: { customerUUID: 'cust-1' },
    });
  });

  it('explains delinquency risk with AI and merges explanation and suggestedAction by CustomerUUID', async () => {
    const { el, api, component, fixture } = await setupRiskPage({
      dashboardSummary: { ready: false, billing: 'unavailable' },
      ask: { ready: false, billing: 'unavailable' },
      delinquencyRisk: { ready: true, billing: 'billable' },
    });

    expect(el.textContent).toContain('financial.ai.risk.explain');
    expect(el.textContent).toContain('financial.ai.risk.creditHint');

    api.post.and.resolveTo({
      data: {
        items: [
          {
            ...SAMPLE_ROWS[0],
            explanation: 'Multiple overdue titles and a recent reversal.',
            suggestedAction: 'call_customer',
          },
        ],
      },
    });

    await component.explainWithAi();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledWith(
      'financial/ai/delinquency-risk',
      { limit: 2 },
      jasmine.any(Object),
    );
    const merged = component.rows();
    expect(merged[0]['explanation']).toBe('Multiple overdue titles and a recent reversal.');
    expect(merged[0]['suggestedAction']).toBe('call_customer');
    expect(merged[1]['explanation']).toBeUndefined();
  });

  it('shows non-blocking error when AI explanation fails', async () => {
    const { el, api, component, fixture } = await setupRiskPage({
      dashboardSummary: { ready: false, billing: 'unavailable' },
      ask: { ready: false, billing: 'unavailable' },
      delinquencyRisk: { ready: true, billing: 'billable' },
    });

    api.post.and.rejectWith({ status: 402, error: { code: 'AI_NO_CREDIT' } });
    await component.explainWithAi();
    fixture.detectChanges();

    expect(el.textContent).toContain('financial.ai.error.AI_NO_CREDIT');
    expect(component.rows().length).toBe(2);
  });

  it('shows the translated billing reason and hides Explain with AI when not entitled', async () => {
    const { el } = await setupRiskPage({
      dashboardSummary: { ready: false, billing: 'unavailable' },
      ask: { ready: false, billing: 'unavailable' },
      delinquencyRisk: { ready: true, billing: 'not_entitled' },
    });

    expect(el.textContent).toContain('financial.ai.risk.billing.not_entitled');
    expect(el.textContent).not.toContain('financial.ai.risk.explain');
  });

  it('audits and exports delinquency risk CSV without sensitive columns and uses mobile card layout', async () => {
    const { el, api, component } = await setupRiskPage();
    expect(el.querySelector('mns-global-table.mns-global-table')).not.toBeNull();

    api.post.and.resolveTo({});
    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL');
    const anchor = document.createElement('a');
    spyOn(anchor, 'click');
    const origCreate = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake(((tag: string) =>
      tag === 'a' ? anchor : origCreate(tag)) as typeof document.createElement);

    await component.exportCsv();
    expect(api.post).toHaveBeenCalledWith(
      'financial/exports/audit',
      jasmine.objectContaining({
        resource: 'delinquency-risk',
        format: 'csv',
        rows: 2,
      }),
      { silent: true },
    );
    expect(anchor.click).toHaveBeenCalled();

    TestBed.resetTestingModule();
    const apiMobile = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    apiMobile.get.and.callFake((async (url: string) => {
      if (url.startsWith('financial/delinquency-risk')) {
        return { data: { items: SAMPLE_ROWS, total: 2, limit: 100, offset: 0 } };
      }
      return { data: { dashboardSummary: { ready: false }, ask: { ready: false }, delinquencyRisk: { ready: false } } };
    }) as unknown as ApiService['get']);

    await TestBed.configureTestingModule({
      imports: [FinancialDelinquencyRiskPage, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: apiMobile },
        { provide: AuthService, useValue: { user: signal({ uuid: 'u1' }), isLoggedIn: () => true, sessionGeneration: signal(1), hasPermission: () => true } },
        { provide: TenantService, useValue: { selectedTenant: signal({ EnvironmentUUID: 'env-1' }) } },
        { provide: AppI18nService, useValue: { language: signal('en-US'), t: (k: string) => k } },
        { provide: DateTimeFormatService, useValue: { formatDate: (v: string) => v.slice(0, 10) } },
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: true, breakpoints: {} }) },
        },
      ],
    }).compileComponents();

    const mobileFixture = TestBed.createComponent(FinancialDelinquencyRiskPage);
    mobileFixture.detectChanges();
    await mobileFixture.whenStable();
    mobileFixture.detectChanges();
    const mobileEl = mobileFixture.nativeElement as HTMLElement;
    expect(mobileEl.querySelector('.crud-card-list')).not.toBeNull();
  });

  it('fetches all pages via fetchAllListPages and warns when capped at 5000 rows', async () => {
    const { api, component } = await setupRiskPage();
    const snack = TestBed.inject(SnackbarService) as jasmine.SpyObj<SnackbarService>;
    const makeRow = (idx: number): FinancialDelinquencyRiskRow => ({
      ...SAMPLE_ROWS[0],
      CustomerUUID: `cust-${idx}`,
      CustomerName: `Customer ${idx}`,
    });

    api.get.and.callFake((async (url: string) => {
      if (url.startsWith('financial/delinquency-risk')) {
        const match = /offset=(\d+)/.exec(url);
        const offset = Number(match?.[1] ?? 0);
        const items = Array.from({ length: 100 }, (_, i) => makeRow(offset + i));
        return { data: { items, total: 5200, limit: 100, offset } };
      }
      return { data: null };
    }) as unknown as ApiService['get']);
    api.post.and.resolveTo({});
    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL');
    const anchor = document.createElement('a');
    spyOn(anchor, 'click');
    const origCreate = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake(((tag: string) =>
      tag === 'a' ? anchor : origCreate(tag)) as typeof document.createElement);

    await component.exportCsv();

    expect(snack.warning).toHaveBeenCalledWith('Export limited to {count} rows.', 8000, {
      count: 5000,
    });
    expect(api.post).toHaveBeenCalledWith(
      'financial/exports/audit',
      jasmine.objectContaining({
        resource: 'delinquency-risk',
        format: 'csv',
        rows: 5000,
        capped: true,
      }),
      { silent: true },
    );
    expect(anchor.click).toHaveBeenCalled();
  });
});
