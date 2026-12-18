import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import {
  EMPTY_FINANCIAL_AI_STATUS,
  financialAiErrorKey,
  type FinancialAiStatusResponse,
  type FinancialDelinquencyRiskExplainResponse,
  type FinancialDelinquencyRiskListResponse,
  type FinancialDelinquencyRiskRow,
  type FinancialDelinquencySuggestedAction,
} from '../shared/financial-ai';
import { formatFinancialNumber, formatFinancialPercent } from '../shared/financial-format';

export const RISK_BAND_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'high', label: 'financial.ai.risk.band.high' },
  { value: 'medium', label: 'financial.ai.risk.band.medium' },
  { value: 'low', label: 'financial.ai.risk.band.low' },
];

export function riskBandChipClass(value: unknown): string {
  switch (String(value ?? '').toLowerCase()) {
    case 'high':
      return 'chip-danger';
    case 'medium':
      return 'chip-warning';
    case 'low':
      return 'chip-success';
    default:
      return '';
  }
}

export interface DelinquencyRiskAiInsight {
  explanation: string;
  suggestedAction: FinancialDelinquencySuggestedAction;
}

const EMPTY_RISK_LIST: FinancialDelinquencyRiskListResponse = {
  items: [],
  total: 0,
  limit: 20,
  offset: 0,
};

// crud-template-exempt: Delinquency risk analysis uses mns-page-shell and read-only mns-global-table with AI explanation merge by CustomerUUID (F7)
@Component({
  selector: 'app-financial-delinquency-risk',
  standalone: true,
  imports: [
    GlobalTableComponent,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageShellComponent,
    TranslocoPipe,
  ],
  templateUrl: './delinquency-risk.html',
})
export class FinancialDelinquencyRiskPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly router = inject(Router);

  readonly listError = signal<string | null>(null);
  readonly explainLoading = signal(false);
  readonly explainError = signal<string | null>(null);
  readonly aiInsightsByCustomer = signal<Readonly<Record<string, DelinquencyRiskAiInsight>>>({});

  readonly aiStatus = resource({
    defaultValue: EMPTY_FINANCIAL_AI_STATUS,
    loader: async (): Promise<FinancialAiStatusResponse> => {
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

  readonly riskResource = resource({
    defaultValue: EMPTY_RISK_LIST,
    loader: async (): Promise<FinancialDelinquencyRiskListResponse> => {
      this.listError.set(null);
      try {
        const response = await this.api.get<{ data: FinancialDelinquencyRiskListResponse }>(
          'financial/delinquency-risk?limit=100&offset=0',
          { timeout: 30000, silent: true },
        );
        return response.data ?? EMPTY_RISK_LIST;
      } catch (error) {
        this.listError.set(financialAiErrorKey(error));
        return EMPTY_RISK_LIST;
      }
    },
  });

  readonly explainReady = computed(() => Boolean(this.aiStatus.value().delinquencyRisk?.ready));
  readonly explainBilling = computed(
    () => this.aiStatus.value().delinquencyRisk?.billing ?? 'unavailable',
  );
  readonly explainBillingBlockedReason = computed(() => {
    const billing = this.explainBilling();
    return billing === 'no_credit' || billing === 'not_entitled'
      ? `financial.ai.risk.billing.${billing}`
      : null;
  });
  readonly loading = computed(() => this.riskResource.isLoading());
  readonly rows = computed<readonly ConfigurableCrudRecord[]>(() => {
    const items = this.riskResource.value().items ?? [];
    const insights = this.aiInsightsByCustomer();
    return items.map((item: FinancialDelinquencyRiskRow) => {
      const insight = insights[item.CustomerUUID];
      return {
        ...item,
        ...(insight
          ? {
              explanation: insight.explanation,
              suggestedAction: insight.suggestedAction,
            }
          : {}),
      };
    });
  });

  readonly riskTable = defineGlobalTable({
    key: 'financial/delinquency-risk',
    uuidField: 'CustomerUUID',
    emptyLabel: 'financial.ai.risk.empty',
    columns: [
      {
        id: 'customer',
        label: 'financial.ai.risk.columns.customer',
        kind: 'identity',
        field: 'CustomerName',
        uuidField: 'CustomerUUID',
        rowAction: 'openReceivables',
      },
      {
        id: 'openAmount',
        label: 'financial.ai.risk.columns.openAmount',
        field: 'OpenAmount',
        kind: 'currency',
      },
      {
        id: 'overdueAmount',
        label: 'financial.ai.risk.columns.overdueAmount',
        field: 'OverdueAmount',
        kind: 'currency',
      },
      {
        id: 'maxDaysOverdue',
        label: 'financial.ai.risk.columns.maxDaysOverdue',
        field: 'MaxDaysOverdue',
        kind: 'number',
      },
      {
        id: 'onTimeRatio',
        label: 'financial.ai.risk.columns.onTimeRatio',
        field: 'OnTimeRatio12m',
        value: (row) =>
          row['OnTimeRatio12m'] !== null && row['OnTimeRatio12m'] !== undefined
            ? formatFinancialPercent(Number(row['OnTimeRatio12m']) * 100, this.i18n.language(), 1)
            : '—',
      },
      {
        id: 'avgDelay',
        label: 'financial.ai.risk.columns.avgDelay',
        field: 'AvgDelayDays12m',
        value: (row) =>
          row['AvgDelayDays12m'] !== null && row['AvgDelayDays12m'] !== undefined
            ? this.i18n.t('financial.dashboard.kpi.days_value', {
                value: formatFinancialNumber(Number(row['AvgDelayDays12m']), this.i18n.language(), 1),
              })
            : '—',
      },
      {
        id: 'riskScore',
        label: 'financial.ai.risk.columns.score',
        field: 'RiskScore',
        kind: 'number',
      },
      {
        id: 'riskBand',
        label: 'financial.ai.risk.columns.band',
        field: 'RiskBand',
        kind: 'status',
        options: RISK_BAND_OPTIONS,
        translateValue: true,
        chipClass: (value) => riskBandChipClass(value),
      },
      {
        id: 'lastPaymentDate',
        label: 'financial.ai.risk.columns.lastPayment',
        field: 'LastPaymentDate',
        kind: 'date',
      },
      {
        id: 'explanation',
        label: 'financial.ai.risk.columns.explanation',
        field: 'explanation',
        value: (row) => String(row['explanation'] ?? '—'),
      },
      {
        id: 'suggestedAction',
        label: 'financial.ai.risk.columns.suggestedAction',
        field: 'suggestedAction',
        value: (row, translate) => {
          const action = row['suggestedAction'];
          return action ? translate(`financial.ai.risk.action.${String(action)}`) : '—';
        },
      },
    ],
    rowActions: [
      {
        key: 'openReceivables',
        label: 'financial.ai.risk.openReceivables',
        icon: 'receipt_long',
        inline: true,
        run: (row) => this.openCustomerReceivables(row),
      },
    ],
  });

  reload(): void {
    this.riskResource.reload();
    this.aiStatus.reload();
  }

  async explainWithAi(): Promise<void> {
    if (this.explainLoading()) return;
    this.explainLoading.set(true);
    this.explainError.set(null);
    try {
      const limit = Math.min(20, Math.max(1, this.rows().length || 10));
      const response = await this.api.post<{ data: FinancialDelinquencyRiskExplainResponse }>(
        'financial/ai/delinquency-risk',
        { limit },
        { silent: true },
      );
      const next: Record<string, DelinquencyRiskAiInsight> = { ...this.aiInsightsByCustomer() };
      for (const item of response.data?.items ?? []) {
        if (item.CustomerUUID && item.explanation && item.suggestedAction) {
          next[item.CustomerUUID] = {
            explanation: item.explanation,
            suggestedAction: item.suggestedAction,
          };
        }
      }
      this.aiInsightsByCustomer.set(next);
    } catch (error) {
      this.explainError.set(financialAiErrorKey(error));
    } finally {
      this.explainLoading.set(false);
    }
  }

  openCustomerReceivables(row: ConfigurableCrudRecord): void {
    const customerUUID = String(row['CustomerUUID'] ?? '').trim();
    if (!customerUUID) return;
    void this.router.navigate(['/financial/receivables'], {
      queryParams: { customerUUID },
    });
  }
}
