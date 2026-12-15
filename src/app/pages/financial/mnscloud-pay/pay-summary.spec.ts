import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { TenantService } from '../../../services/tenant.service';
import type { FinancialPaySummary } from '../shared/financial-format';
import { FinancialPaySummaryPage } from './pay-summary';

async function setupPaySummary(payload: FinancialPaySummary, language = 'pt-BR') {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
  api.get.and.resolveTo({ data: payload });

  await TestBed.configureTestingModule({
    imports: [FinancialPaySummaryPage, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    providers: [
      provideRouter([]),
      { provide: ApiService, useValue: api },
      { provide: AuthService, useValue: { user: signal({ uuid: 'user-1' }) } },
      { provide: TenantService, useValue: { selectedTenant: signal({ EnvironmentUUID: 'env-1' }) } },
      { provide: AppI18nService, useValue: { language: signal(language) } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(FinancialPaySummaryPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    fixture,
    component: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    api,
  };
}

describe('FinancialPaySummaryPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders KYC status, formatted balances, and Pay navigation links when configured', async () => {
    const { el, api } = await setupPaySummary(
      {
        configured: true,
        kyc: { general: 'APPROVED', documentation: 'PENDING', bankAccount: 'AWAITING_APPROVAL' },
        bankBalance: null,
        balances: {
          subaccount_balance: 1234.56,
          customer_receipts: 5000,
          fees: 120.5,
          payout_in_transit: 400,
          tenant_bank: 3200,
        },
      },
      'en-US',
    );

    expect(api.get).toHaveBeenCalledWith('financial/gateway-accounts/mnscloud-pay/summary');
    expect(el.querySelector('mns-dashboard-page')).not.toBeNull();
    expect(el.querySelector('[data-section="pay-kyc"]')).not.toBeNull();
    expect(el.querySelector('[data-section="pay-balances"]')).not.toBeNull();
    expect(el.textContent).toContain('—');
    expect(el.textContent).toContain('1,234.56');

    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
    expect(links.some((h) => h.includes('/financial/mnscloud-pay/statement'))).toBeTrue();
    expect(links.some((h) => h.includes('/financial/mnscloud-pay/payouts'))).toBeTrue();
  });

  it('renders onboarding prompt when MNSCloud Pay is not configured', async () => {
    const { el } = await setupPaySummary({ configured: false });

    expect(el.querySelector('[data-section="pay-unconfigured"]')).not.toBeNull();
    expect(el.querySelector('[data-section="pay-balances"]')).toBeNull();
    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
    expect(links.some((h) => h.includes('/financial/gateway-accounts'))).toBeTrue();
  });
});
