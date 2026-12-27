import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { FormField, form, validate } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';

/** Row returned by GET/PUT /financial/dashboard-digest. */
export interface FinDashboardDigestSubscription {
  FdsUUID?: string;
  FdsLocale: string;
  FdsTimeZone: string;
  FdsWeekday: number | string;
  FdsLocalTime: string;
  FdsStatus: 'active' | 'paused';
  FdsNextDueAt?: string | null;
  FdsLastSentAt?: string | null;
  FdsLastOutcome?: string | null;
}

export interface DashboardDigestForm {
  enabled: '1' | '0';
  weekday: string;
  localTime: string;
  timeZone: string;
  locale: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function defaultBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    return 'America/Sao_Paulo';
  }
}

export function normalizeDigestLocale(lang: string | null | undefined): 'pt-BR' | 'en' | 'es' {
  const lower = String(lang ?? '').toLowerCase();
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('es')) return 'es';
  return 'pt-BR';
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function supportedTimeZoneOptions(currentTz?: string): { value: string; label: string }[] {
  const intl = Intl as { supportedValuesOf?: (key: string) => string[] };
  const raw =
    typeof intl.supportedValuesOf === 'function'
      ? intl.supportedValuesOf('timeZone')
      : [
          'America/Sao_Paulo',
          'America/Manaus',
          'America/Fortaleza',
          'America/New_York',
          'Europe/Lisbon',
          'Europe/Madrid',
          'UTC',
        ];
  const set = new Set(raw);
  if (currentTz && isValidIanaTimeZone(currentTz)) {
    set.add(currentTz);
  }
  return Array.from(set).map((tz) => ({ value: tz, label: tz }));
}

export function defaultDigestForm(
  appLang: string,
  browserTz = defaultBrowserTimeZone(),
): DashboardDigestForm {
  return {
    enabled: '0',
    weekday: '1',
    localTime: '08:00',
    timeZone: isValidIanaTimeZone(browserTz) ? browserTz : 'America/Sao_Paulo',
    locale: normalizeDigestLocale(appLang),
  };
}

export function readDashboardDigest(
  row: FinDashboardDigestSubscription | null,
  appLang: string,
  browserTz = defaultBrowserTimeZone(),
): DashboardDigestForm {
  const fallback = defaultDigestForm(appLang, browserTz);
  if (!row) return fallback;
  const weekdayNum = Number(row.FdsWeekday);
  const weekday =
    Number.isInteger(weekdayNum) && weekdayNum >= 1 && weekdayNum <= 7
      ? String(weekdayNum)
      : fallback.weekday;
  const rawTime = String(row.FdsLocalTime ?? '').slice(0, 5);
  const localTime = TIME_PATTERN.test(rawTime) ? rawTime : fallback.localTime;
  const tz = String(row.FdsTimeZone ?? '').trim();
  const timeZone = isValidIanaTimeZone(tz) ? tz : fallback.timeZone;
  return {
    enabled: row.FdsStatus === 'active' ? '1' : '0',
    weekday,
    localTime,
    timeZone,
    locale: normalizeDigestLocale(row.FdsLocale || appLang),
  };
}

export function buildDashboardDigestPayload(value: DashboardDigestForm) {
  return {
    locale: normalizeDigestLocale(value.locale),
    timeZone: value.timeZone.trim(),
    weekday: Number(value.weekday),
    localTime: value.localTime.trim(),
    status: value.enabled === '1' ? ('active' as const) : ('paused' as const),
  };
}

/** Per-user weekly financial dashboard summary e-mail preferences. */
@Component({
  selector: 'app-financial-dashboard-digest',
  standalone: true,
  imports: [
    FormField,
    MatFormFieldModule,
    MatInputModule,
    TranslocoPipe,
    FieldHelpComponent,
    MnsSearchSelectFieldComponent,
  ],
  templateUrl: './dashboard-digest.html',
})
export class FinancialDashboardDigestComponent {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly dates = inject(DateTimeFormatService);
  private readonly snack = inject(SnackbarService);

  readonly onOffOptions = [
    { value: '1', label: 'On' },
    { value: '0', label: 'Off' },
  ];

  readonly weekdayOptions = [
    { value: '1', label: 'financial.digest.weekday.1' },
    { value: '2', label: 'financial.digest.weekday.2' },
    { value: '3', label: 'financial.digest.weekday.3' },
    { value: '4', label: 'financial.digest.weekday.4' },
    { value: '5', label: 'financial.digest.weekday.5' },
    { value: '6', label: 'financial.digest.weekday.6' },
    { value: '7', label: 'financial.digest.weekday.7' },
  ];

  readonly localeOptions = [
    { value: 'pt-BR', label: 'financial.digest.locale.pt-BR' },
    { value: 'en', label: 'financial.digest.locale.en' },
    { value: 'es', label: 'financial.digest.locale.es' },
  ];

  private readonly digestResource = resource({
    loader: async () => {
      const response = await this.api.get<{
        data?: FinDashboardDigestSubscription | { item?: FinDashboardDigestSubscription } | null;
      }>('financial/dashboard-digest');
      const data = response?.data;
      if (data && typeof data === 'object' && 'item' in data) {
        return (data as { item?: FinDashboardDigestSubscription | null }).item ?? null;
      }
      return (data as FinDashboardDigestSubscription | null | undefined) ?? null;
    },
  });

  readonly loading = computed(() => this.digestResource.isLoading());
  readonly saving = signal(false);
  readonly apiError = signal<string | null>(null);
  readonly subscription = signal<FinDashboardDigestSubscription | null>(null);

  private readonly initialForm = defaultDigestForm(this.i18n.language());
  readonly model = signal<DashboardDigestForm>({ ...this.initialForm });
  private readonly baseline = signal<DashboardDigestForm>({ ...this.initialForm });

  readonly timeZoneOptions = computed(() => supportedTimeZoneOptions(this.model().timeZone));

  readonly digestForm = form(this.model, (schema) => {
    validate(schema.weekday, ({ value }) => {
      const num = Number(value());
      if (Number.isInteger(num) && num >= 1 && num <= 7) return null;
      return { kind: 'weekday', message: 'Invalid weekday' };
    });
    validate(schema.localTime, ({ value }) => {
      if (TIME_PATTERN.test(String(value() ?? '').trim())) return null;
      return { kind: 'time', message: 'Invalid time' };
    });
    validate(schema.timeZone, ({ value }) => {
      if (isValidIanaTimeZone(String(value() ?? ''))) return null;
      return { kind: 'timezone', message: 'Invalid timezone' };
    });
  });

  readonly dirty = computed(() => JSON.stringify(this.model()) !== JSON.stringify(this.baseline()));
  readonly valid = computed(() => this.digestForm().valid());

  readonly nextDeliveryDisplay = computed(() => {
    const sub = this.subscription();
    if (!sub || sub.FdsStatus !== 'active' || !sub.FdsNextDueAt) return '—';
    return this.dates.formatDateTime(sub.FdsNextDueAt) || '—';
  });

  private readonly digestEffect = effect(() => {
    const row = this.digestResource.value();
    if (row === undefined) return;
    this.apply(row);
  });

  private readonly errorEffect = effect(() => {
    const error = this.digestResource.error();
    if (error) {
      const body = (error as { error?: { error?: string } })?.error;
      const msg = body?.error ?? (error instanceof Error ? error.message : '');
      this.apiError.set(this.i18n.t(msg || 'financial.digest.load_failed'));
    }
  });

  reload(): void {
    this.apiError.set(null);
    this.digestResource.reload();
  }

  cancel(): void {
    this.model.set({ ...this.baseline() });
  }

  async save(): Promise<boolean> {
    if (this.saving() || !this.valid()) return false;
    this.saving.set(true);
    this.apiError.set(null);
    try {
      const response = await this.api.put<{
        data?: FinDashboardDigestSubscription | { item?: FinDashboardDigestSubscription };
      }>('financial/dashboard-digest', buildDashboardDigestPayload(this.model()));
      const data = response?.data;
      const saved =
        data && typeof data === 'object' && 'item' in data
          ? ((data as { item?: FinDashboardDigestSubscription }).item ?? null)
          : ((data as FinDashboardDigestSubscription | undefined) ?? null);
      this.apply(saved);
      this.snack.success(this.i18n.t('financial.digest.saved'));
      return true;
    } catch (error) {
      const body = (error as { error?: { error?: string } })?.error;
      const msg = body?.error ?? (error instanceof Error ? error.message : '');
      const translated = this.i18n.t(msg || 'financial.digest.save_failed');
      this.apiError.set(translated);
      this.snack.error(translated);
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private apply(row: FinDashboardDigestSubscription | null): void {
    this.subscription.set(row);
    const next = readDashboardDigest(row, this.i18n.language());
    this.baseline.set(next);
    this.model.set({ ...next });
  }
}
