import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { FieldErrorKeyPipe } from '../../../shared/forms/field-error-key.pipe';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import {
  financialAiErrorKey,
  type FinancialAiAskResponse,
  type FinancialAiFact,
  type FinancialAiStatusResponse,
  type FinancialAiSummaryResponse,
} from '../shared/financial-ai';
import {
  formatFinancialCurrency,
  formatFinancialNumber,
  formatFinancialPercent,
} from '../shared/financial-format';

@Component({
  selector: 'app-financial-dashboard-ai-panel',
  standalone: true,
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    FieldErrorKeyPipe,
    FieldInvalidDirective,
    TranslocoPipe,
  ],
  templateUrl: './financial-dashboard-ai-panel.html',
})
export class FinancialDashboardAiPanelComponent {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly dates = inject(DateTimeFormatService);

  readonly status = input.required<FinancialAiStatusResponse>();
  readonly periodRange = input.required<{ from: string; to: string }>();
  readonly currency = input<string>('BRL');

  readonly summaryReady = computed(() => Boolean(this.status().dashboardSummary?.ready));
  readonly summaryLoading = signal(false);
  readonly summaryError = signal<string | null>(null);
  readonly summaryResult = signal<FinancialAiSummaryResponse | null>(null);

  readonly askReady = computed(() => Boolean(this.status().ask?.ready));
  readonly askBilling = computed(() => this.status().ask?.billing ?? 'unavailable');
  readonly askBillingBlockedReason = computed(() => {
    const billing = this.askBilling();
    return billing === 'no_credit' || billing === 'not_entitled'
      ? `financial.ai.ask.billing.${billing}`
      : null;
  });
  readonly askModel = signal({ question: '' });
  readonly askForm = form(this.askModel, (schema) => {
    required(schema.question);
    minLength(schema.question, 3);
    maxLength(schema.question, 500);
  });
  readonly askSubmitAttempted = signal(false);
  readonly askLoading = signal(false);
  readonly askError = signal<string | null>(null);
  readonly askResult = signal<FinancialAiAskResponse | null>(null);

  constructor() {
    effect(() => {
      this.periodRange();
      this.summaryResult.set(null);
      this.summaryError.set(null);
    });
  }

  async generateSummary(): Promise<void> {
    if (this.summaryLoading()) return;
    this.summaryLoading.set(true);
    this.summaryError.set(null);
    try {
      const { from, to } = this.periodRange();
      const response = await this.api.post<{ data: FinancialAiSummaryResponse }>(
        'financial/ai/dashboard-summary',
        { from, to },
        { silent: true },
      );
      this.summaryResult.set(response.data ?? null);
    } catch (error) {
      this.summaryError.set(financialAiErrorKey(error));
    } finally {
      this.summaryLoading.set(false);
    }
  }

  formatAiFact(
    factKey: string,
    facts: Record<string, FinancialAiFact>,
  ): { label: string; value: string } | null {
    const fact = facts[factKey];
    if (!fact) return null;
    const lang = this.i18n.language();
    let formatted = '—';
    if (fact.value !== null && fact.value !== undefined) {
      switch (fact.unit) {
        case 'brl':
          formatted = formatFinancialCurrency(Number(fact.value), lang, this.currency() || 'BRL');
          break;
        case 'percent':
          formatted = formatFinancialPercent(
            /ratio/i.test(factKey) ? Number(fact.value) * 100 : Number(fact.value),
            lang,
          );
          break;
        case 'days':
          formatted = this.i18n.t('financial.dashboard.kpi.days_value', {
            value: formatFinancialNumber(Number(fact.value), lang, 1),
          });
          break;
        case 'count':
          formatted = formatFinancialNumber(Number(fact.value), lang);
          break;
        case 'date': {
          const raw = String(fact.value);
          formatted = this.dates.formatDate(raw.includes('T') ? raw : `${raw}T00:00:00Z`) || '—';
          break;
        }
        default:
          formatted = String(fact.value);
      }
    }
    return { label: this.factLabel(factKey), value: formatted };
  }

  private factLabel(factKey: string): string {
    const translationKey = `financial.ai.fact.${factKey.replaceAll('.', '_')}`;
    const translated = this.i18n.t(translationKey);
    if (translated !== translationKey) return translated;
    const segment = factKey.split('.').pop() ?? factKey;
    return segment
      .replace(/([a-z\d])([A-Z])/g, '$1 $2')
      .replace(/^./, (value) => value.toUpperCase());
  }

  async submitAsk(): Promise<void> {
    this.askSubmitAttempted.set(true);
    const question = this.askModel().question.trim();
    if (
      this.askLoading() ||
      this.askForm().invalid() ||
      question.length < 3 ||
      question.length > 500
    ) {
      return;
    }
    this.askLoading.set(true);
    this.askError.set(null);
    try {
      const response = await this.api.post<{ data: FinancialAiAskResponse }>(
        'financial/ai/ask',
        { question },
        { silent: true },
      );
      this.askResult.set(response.data ?? null);
    } catch (error) {
      this.askError.set(financialAiErrorKey(error));
    } finally {
      this.askLoading.set(false);
    }
  }
}
