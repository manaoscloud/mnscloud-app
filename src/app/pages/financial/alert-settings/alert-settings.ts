import { Component, computed, effect, inject, resource, signal, viewChild } from '@angular/core';
import { FormField, form, max, maxLength, min, validate } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoPipe } from '@jsverse/transloco';

import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { SettingsPageComponent } from '../../../shared/pages/settings-page';
import { FinancialDashboardDigestComponent } from './dashboard-digest';
import { FinancialReminderStepsComponent } from './reminder-steps';

/** Row returned by GET/PUT financial/alert-settings. */
export interface FinAlertSetting {
  FasUUID: string;
  UserUsrUUID: string;
  RegWorkspaceRwkUUID: string;
  FasDelinquencyThresholdPercent: number | string;
  FasNegativeBalanceAlertEnabled: number;
  FasOverdueAlertEnabled: number;
  FasRemindersEnabled: number;
  FasSenderReplyTo: string | null;
}

export type AlertSettingsForm = {
  delinquencyThresholdPercent: number;
  negativeBalanceAlertEnabled: string;
  overdueAlertEnabled: string;
  remindersEnabled: string;
  senderReplyTo: string;
};

const EMPTY_FORM: AlertSettingsForm = {
  delinquencyThresholdPercent: 10,
  negativeBalanceAlertEnabled: '1',
  overdueAlertEnabled: '1',
  remindersEnabled: '0',
  senderReplyTo: '',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Maps API row to form state. */
export function readAlertSettings(row: FinAlertSetting | null): AlertSettingsForm {
  if (!row) return { ...EMPTY_FORM };
  const threshold = Number(row.FasDelinquencyThresholdPercent ?? 10);
  return {
    delinquencyThresholdPercent: Number.isFinite(threshold) ? threshold : 10,
    negativeBalanceAlertEnabled: Number(row.FasNegativeBalanceAlertEnabled ?? 1) === 1 ? '1' : '0',
    overdueAlertEnabled: Number(row.FasOverdueAlertEnabled ?? 1) === 1 ? '1' : '0',
    remindersEnabled: Number(row.FasRemindersEnabled ?? 0) === 1 ? '1' : '0',
    senderReplyTo: String(row.FasSenderReplyTo ?? ''),
  };
}

/** Builds PUT financial/alert-settings payload from the form state. */
export function buildAlertSettingsPayload(value: AlertSettingsForm) {
  const replyTo = value.senderReplyTo.trim();
  return {
    delinquencyThresholdPercent: Number(value.delinquencyThresholdPercent),
    negativeBalanceAlertEnabled: Number(value.negativeBalanceAlertEnabled),
    overdueAlertEnabled: Number(value.overdueAlertEnabled),
    remindersEnabled: Number(value.remindersEnabled),
    senderReplyTo: replyTo || null,
  };
}

/** Financial alerts & dunning configuration page (settings form + reminder steps table). */
@Component({
  selector: 'app-financial-alert-settings',
  standalone: true,
  imports: [
    FormField,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule,
    TranslocoPipe,
    FieldHelpComponent,
    MnsSearchSelectFieldComponent,
    SettingsPageComponent,
    FinancialDashboardDigestComponent,
    FinancialReminderStepsComponent,
  ],
  templateUrl: './alert-settings.html',
})
export class FinancialAlertSettingsPage {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(AppI18nService);
  private readonly snack = inject(SnackbarService);

  readonly digestTab = viewChild(FinancialDashboardDigestComponent);
  readonly canReadDashboardDigest = computed(() =>
    hasEffectivePermission(
      this.auth.user()?.permissions ?? [],
      'tenant.financial.dashboard.read',
    ),
  );

  readonly onOffOptions = [
    { value: '1', label: 'On' },
    { value: '0', label: 'Off' },
  ];

  private readonly settingsResource = resource({
    loader: async () => {
      const response = await this.api.get<{ data?: FinAlertSetting | { item?: FinAlertSetting } }>(
        'financial/alert-settings',
      );
      const data = response?.data;
      if (data && typeof data === 'object' && 'item' in data) {
        return (data as { item?: FinAlertSetting }).item ?? null;
      }
      return (data as FinAlertSetting | undefined) ?? null;
    },
  });

  readonly loading = computed(
    () => this.settingsResource.isLoading() || Boolean(this.digestTab()?.loading()),
  );
  readonly saving = computed(() => this.savingAlerts() || Boolean(this.digestTab()?.saving()));
  private readonly savingAlerts = signal(false);
  readonly apiError = signal<string | null>(null);
  readonly effectiveError = computed(() => this.apiError() || this.digestTab()?.apiError() || null);
  readonly settings = signal<FinAlertSetting | null>(null);

  readonly model = signal<AlertSettingsForm>({ ...EMPTY_FORM });
  private readonly baseline = signal<AlertSettingsForm>({ ...EMPTY_FORM });

  readonly settingsForm = form(this.model, (schema) => {
    min(schema.delinquencyThresholdPercent, 0);
    max(schema.delinquencyThresholdPercent, 100);
    maxLength(schema.senderReplyTo, 254);
    validate(schema.senderReplyTo, ({ value }) => {
      const trimmed = String(value() ?? '').trim();
      if (!trimmed || EMAIL_PATTERN.test(trimmed)) return null;
      return { kind: 'email', message: 'Invalid sender reply-to' };
    });
  });

  readonly alertsDirty = computed(
    () => JSON.stringify(this.model()) !== JSON.stringify(this.baseline()),
  );
  readonly dirty = computed(() => this.alertsDirty() || Boolean(this.digestTab()?.dirty()));
  readonly valid = computed(
    () =>
      this.settingsForm().valid() &&
      (!this.digestTab() || this.digestTab()!.valid()),
  );

  private readonly settingsEffect = effect(() => {
    const settings = this.settingsResource.value();
    if (settings === undefined) return;
    this.apply(settings);
  });

  private readonly errorEffect = effect(() => {
    const error = this.settingsResource.error();
    if (error) this.apiError.set(this.errorMessage(error));
  });

  reload(): void {
    this.apiError.set(null);
    this.settingsResource.reload();
    this.digestTab()?.reload();
  }

  cancel(): void {
    this.model.set({ ...this.baseline() });
    this.digestTab()?.cancel();
  }

  async save(): Promise<void> {
    if (this.saving() || !this.valid()) return;
    if (this.alertsDirty()) {
      this.savingAlerts.set(true);
      this.apiError.set(null);
      try {
        const response = await this.api.put<{
          data?: FinAlertSetting | { item?: FinAlertSetting };
        }>('financial/alert-settings', buildAlertSettingsPayload(this.model()));
        const data = response?.data;
        const saved =
          data && typeof data === 'object' && 'item' in data
            ? ((data as { item?: FinAlertSetting }).item ?? null)
            : ((data as FinAlertSetting | undefined) ?? null);
        this.apply(saved);
        this.snack.success(this.i18n.t('financial.alert_settings.saved'));
      } catch (error) {
        const message = this.errorMessage(error);
        this.apiError.set(message);
        this.snack.error(message);
      } finally {
        this.savingAlerts.set(false);
      }
    }
    const digest = this.digestTab();
    if (digest?.dirty()) {
      await digest.save();
    }
  }

  private apply(settings: FinAlertSetting | null): void {
    this.settings.set(settings);
    const next = readAlertSettings(settings);
    this.baseline.set(next);
    this.model.set({ ...next });
  }

  private errorMessage(error: unknown): string {
    const body = (error as { error?: { error?: string } })?.error;
    const message = body?.error ?? (error instanceof Error ? error.message : '');
    return this.i18n.t(message || 'financial.alert_settings.save_failed');
  }
}
