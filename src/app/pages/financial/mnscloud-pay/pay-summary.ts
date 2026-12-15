import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';
import {
  formatFinancialCurrency,
  resolvePayKycView,
  type FinancialPaySummary,
} from '../shared/financial-format';

const EMPTY_PAY_SUMMARY: FinancialPaySummary = {
  configured: false,
  kyc: null,
  bankBalance: null,
  balances: null,
};

/**
 * MNSCloud Pay summary of the tenant (handoff 2026-11-21, G2): verification (KYC), the bank's
 * live subaccount balance and the ledger balances.
 */
@Component({
  selector: 'app-financial-pay-summary',
  standalone: true,
  imports: [DashboardPageComponent, MatIconModule, RouterLink, TranslocoPipe],
  template: `
    <mns-dashboard-page
      [title]="'MNSCloud Pay summary'"
      [description]="
        'Account verification, the balance the bank reports and the MNSCloud Pay ledger of your account.'
      "
      [loading]="summary.isLoading()"
      [error]="summary.error()"
      [hasData]="summary.hasData()"
      (refresh)="summary.reload()"
    >
      @if (data().configured) {
        <section class="dashboard-panel" data-section="pay-kyc">
          <div class="panel-header">
            <div>
              <h2>{{ 'Account verification' | transloco }}</h2>
            </div>
            <span class="status-pill status-chip state-chip" [class]="generalKyc().chipClass">
              {{ generalKyc().labelKey | transloco }}
            </span>
          </div>
          <div class="dashboard-strip">
            <div class="dashboard-strip-item">
              <span>{{ 'Account verification' | transloco }}</span>
              <strong>{{ generalKyc().labelKey | transloco }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Documents' | transloco }}</span>
              <strong>{{ documentationKyc().labelKey | transloco }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Bank account' | transloco }}</span>
              <strong>{{ bankAccountKyc().labelKey | transloco }}</strong>
            </div>
          </div>
        </section>

        <section class="dashboard-panel" data-section="pay-balances">
          <div class="dashboard-strip">
            <div class="dashboard-strip-item">
              <span>{{ 'Balance at the bank' | transloco }}</span>
              <strong>{{
                data().bankBalance === null ? '—' : formatCurrency(data().bankBalance)
              }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Subaccount balance' | transloco }}</span>
              <strong>{{ formatCurrency(data().balances?.subaccount_balance) }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Received from customers' | transloco }}</span>
              <strong>{{ formatCurrency(data().balances?.customer_receipts) }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'MNSCloud Pay fees' | transloco }}</span>
              <strong>{{ formatCurrency(data().balances?.fees) }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Payouts in transit' | transloco }}</span>
              <strong>{{ formatCurrency(data().balances?.payout_in_transit) }}</strong>
            </div>
            <div class="dashboard-strip-item">
              <span>{{ 'Paid out to your bank' | transloco }}</span>
              <strong>{{ formatCurrency(data().balances?.tenant_bank) }}</strong>
            </div>
          </div>

          <nav class="dashboard-navigation" [attr.aria-label]="'MNSCloud Pay' | transloco">
            <a class="dashboard-nav-link" routerLink="/financial/mnscloud-pay/statement">
              <mat-icon aria-hidden="true">receipt_long</mat-icon>
              <span>{{ 'financial.dashboard.pay.link_statement' | transloco }}</span>
              <mat-icon class="dashboard-nav-chevron" aria-hidden="true">chevron_right</mat-icon>
            </a>
            <a class="dashboard-nav-link" routerLink="/financial/mnscloud-pay/payouts">
              <mat-icon aria-hidden="true">payments</mat-icon>
              <span>{{ 'financial.dashboard.pay.link_payouts' | transloco }}</span>
              <mat-icon class="dashboard-nav-chevron" aria-hidden="true">chevron_right</mat-icon>
            </a>
          </nav>
        </section>
      } @else {
        <div class="dashboard-onboarding" data-section="pay-unconfigured">
          <p>{{ 'Not configured. Set it up in Financial > Gateways.' | transloco }}</p>
          <a routerLink="/financial/gateway-accounts">
            {{ 'financial.dashboard.pay.configure_link' | transloco }}
          </a>
        </div>
      }
    </mns-dashboard-page>
  `,
})
export class FinancialPaySummaryPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);

  readonly summary = dashboardResource({
    defaultValue: EMPTY_PAY_SUMMARY,
    loader: async () => {
      const response = await this.api.get<{ data?: FinancialPaySummary }>(
        'financial/gateway-accounts/mnscloud-pay/summary',
      );
      return response?.data ?? EMPTY_PAY_SUMMARY;
    },
  });

  readonly data = computed(() => this.summary.value());
  readonly generalKyc = computed(() => resolvePayKycView(this.data().kyc?.general));
  readonly documentationKyc = computed(() => resolvePayKycView(this.data().kyc?.documentation));
  readonly bankAccountKyc = computed(() => resolvePayKycView(this.data().kyc?.bankAccount));

  formatCurrency(value: number | null | undefined): string {
    return formatFinancialCurrency(value, this.i18n.language(), 'BRL');
  }
}
