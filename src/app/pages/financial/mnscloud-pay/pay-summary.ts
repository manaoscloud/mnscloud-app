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
  templateUrl: './pay-summary.html',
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
