import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';

import { apiErrorMessage } from '../../../../core/api-error-message';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { CONFIGURABLE_CRUD_EMBEDDED } from '../../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { FieldHelpComponent } from '../../../../shared/forms/field-help';

export interface VoipPabxAnomalySettings {
  enabled: boolean;
  aiReview: boolean;
  callSummary: boolean;
  businessStart: string;
  businessEnd: string;
  businessDays: number[];
  internationalMax: number;
  offHoursMax: number;
  failureMinCalls: number;
  failurePercent: number;
  burstMinCalls: number;
  burstMultiplier: number;
}

const DEFAULT_SETTINGS: VoipPabxAnomalySettings = {
  enabled: false,
  aiReview: false,
  callSummary: false,
  businessStart: '08:00',
  businessEnd: '18:00',
  businessDays: [1, 2, 3, 4, 5],
  internationalMax: 0,
  offHoursMax: 5,
  failureMinCalls: 20,
  failurePercent: 60,
  burstMinCalls: 30,
  burstMultiplier: 5,
};

const BUSINESS_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Alertas tab inside the PABX account edit dialog: per-account traffic anomaly thresholds and AI review. */
@Component({
  selector: 'mns-voip-pabx-account-anomaly-settings-tab',
  standalone: true,
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    TranslocoModule,
    FieldHelpComponent,
  ],
  template: `
    <div class="tab-content anomaly-settings-tab">
      @if (loading()) {
        <div class="anomaly-loading">
          <mat-spinner diameter="28" />
        </div>
      } @else if (loadError()) {
        <div class="anomaly-error-banner" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ loadError() | transloco }}</span>
        </div>
      } @else {
        <div class="anomaly-toggles">
          <div class="anomaly-toggle-row">
            <mat-slide-toggle
              [checked]="form().enabled"
              (change)="patchForm({ enabled: $event.checked })"
              data-field-key="anomalyEnabled"
            >
              {{ 'voipPabx.anomalyAlertsEnabled' | transloco }}
            </mat-slide-toggle>
            <p class="anomaly-help">{{ 'voipPabx.anomalyAlertsEnabledHelp' | transloco }}</p>
          </div>

          <div class="anomaly-toggle-row">
            <mat-slide-toggle
              [checked]="form().aiReview"
              (change)="patchForm({ aiReview: $event.checked })"
              data-field-key="anomalyAiReview"
            >
              {{ 'voipPabx.anomalyAiReview' | transloco }}
            </mat-slide-toggle>
            <p class="anomaly-help">{{ 'voipPabx.anomalyAiReviewHelp' | transloco }}</p>
          </div>

          <div class="anomaly-toggle-row">
            <mat-slide-toggle
              [checked]="form().callSummary"
              (change)="patchForm({ callSummary: $event.checked })"
              data-field-key="callSummary"
            >
              {{ 'voipPabx.callSummaryEnabled' | transloco }}
            </mat-slide-toggle>
            <p class="anomaly-help">{{ 'voipPabx.callSummaryEnabledHelp' | transloco }}</p>
          </div>
        </div>

        <div class="anomaly-section-title">
          {{ 'voipPabx.anomalyBusinessHoursSection' | transloco }}
        </div>
        <div class="form-grid">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyBusinessStart' | transloco }}</mat-label>
            <input
              matInput
              type="time"
              data-field-key="businessStart"
              [value]="form().businessStart"
              (input)="patchForm({ businessStart: $any($event.target).value })"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyBusinessEnd' | transloco }}</mat-label>
            <input
              matInput
              type="time"
              data-field-key="businessEnd"
              [value]="form().businessEnd"
              (input)="patchForm({ businessEnd: $any($event.target).value })"
            />
          </mat-form-field>
        </div>

        <div class="anomaly-days-group">
          <span class="anomaly-days-label">{{ 'voipPabx.anomalyBusinessDays' | transloco }}</span>
          <div class="anomaly-days-list">
            @for (day of businessDaysList; track day) {
              <mat-checkbox
                [checked]="form().businessDays.includes(day)"
                (change)="toggleDay(day, $event.checked)"
                [attr.data-day]="day"
              >
                {{ 'voipPabx.anomalyDay' + day | transloco }}
              </mat-checkbox>
            }
          </div>
        </div>

        <div class="anomaly-section-title">
          {{ 'voipPabx.anomalyThresholdsSection' | transloco }}
        </div>
        <div class="form-grid">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyInternationalMax' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="0"
              max="100000"
              data-field-key="internationalMax"
              [value]="form().internationalMax"
              (input)="setNumber('internationalMax', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyInternationalMax' | transloco"
              [text]="'voipPabx.anomalyInternationalMaxHelp' | transloco"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyOffHoursMax' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="0"
              max="100000"
              data-field-key="offHoursMax"
              [value]="form().offHoursMax"
              (input)="setNumber('offHoursMax', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyOffHoursMax' | transloco"
              [text]="'voipPabx.anomalyOffHoursMaxHelp' | transloco"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyFailureMinCalls' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="0"
              max="100000"
              data-field-key="failureMinCalls"
              [value]="form().failureMinCalls"
              (input)="setNumber('failureMinCalls', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyFailureMinCalls' | transloco"
              [text]="'voipPabx.anomalyFailureMinCallsHelp' | transloco"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyFailurePercent' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="1"
              max="100"
              data-field-key="failurePercent"
              [value]="form().failurePercent"
              (input)="setNumber('failurePercent', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyFailurePercent' | transloco"
              [text]="'voipPabx.anomalyFailurePercentHelp' | transloco"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyBurstMinCalls' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="0"
              max="100000"
              data-field-key="burstMinCalls"
              [value]="form().burstMinCalls"
              (input)="setNumber('burstMinCalls', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyBurstMinCalls' | transloco"
              [text]="'voipPabx.anomalyBurstMinCallsHelp' | transloco"
            />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'voipPabx.anomalyBurstMultiplier' | transloco }}</mat-label>
            <input
              matInput
              type="number"
              min="2"
              max="100"
              data-field-key="burstMultiplier"
              [value]="form().burstMultiplier"
              (input)="setNumber('burstMultiplier', $any($event.target).value)"
            />
            <mns-field-help
              matIconSuffix
              [label]="'voipPabx.anomalyBurstMultiplier' | transloco"
              [text]="'voipPabx.anomalyBurstMultiplierHelp' | transloco"
            />
          </mat-form-field>
        </div>

        @if (saveError()) {
          <div class="anomaly-error-banner" role="alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ saveError() }}</span>
          </div>
        }

        <div class="anomaly-actions">
          <button
            mat-flat-button
            color="primary"
            type="button"
            data-action="save-anomaly-settings"
            [disabled]="saving()"
            (click)="save()"
          >
            {{ 'Save' | transloco }}
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .anomaly-settings-tab {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .anomaly-loading {
      display: flex;
      justify-content: center;
      padding: 24px 0;
    }
    .anomaly-toggles {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .anomaly-toggle-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .anomaly-help {
      margin: 0;
      font-size: 12px;
      color: var(--mat-sys-on-surface-variant, rgba(0, 0, 0, 0.6));
    }
    .anomaly-section-title {
      font-size: 13px;
      font-weight: 600;
      margin-top: 4px;
    }
    .anomaly-days-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .anomaly-days-label {
      font-size: 12px;
      color: var(--mat-sys-on-surface-variant, rgba(0, 0, 0, 0.6));
    }
    .anomaly-days-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
    }
    .anomaly-error-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--mat-sys-error, #b3261e) 12%, transparent);
      color: var(--mat-sys-error, #b3261e);
      font-size: 13px;
    }
    .anomaly-actions {
      display: flex;
      justify-content: flex-end;
      padding-top: 4px;
    }
  `,
})
export class VoipPabxAccountAnomalySettingsTab {
  private readonly embeddedHost = inject(CONFIGURABLE_CRUD_EMBEDDED, { optional: true });
  private readonly fallbackApi = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  /** Optional explicit account UUID (used in tests; in the form tab it comes from the embedded host endpoint). */
  readonly accountUUID = input<string>('');

  readonly businessDaysList = BUSINESS_DAYS;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly form = signal<VoipPabxAnomalySettings>({ ...DEFAULT_SETTINGS });

  private get api(): ApiService {
    return this.embeddedHost?.config.requestApi ?? this.fallbackApi;
  }

  private get endpoint(): string {
    const hostEndpoint = this.embeddedHost?.config.endpoint;
    if (hostEndpoint) return hostEndpoint;
    return `voip/pabx/accounts/${encodeURIComponent(this.accountUUID())}/anomaly-settings`;
  }

  constructor() {
    // Loads once inputs are bound, and again if the explicit account changes.
    effect(() => {
      this.accountUUID();
      untracked(() => void this.load());
    });
  }

  patchForm(patch: Partial<VoipPabxAnomalySettings>): void {
    this.form.update((current) => ({ ...current, ...patch }));
  }

  setNumber(
    key:
      | 'internationalMax'
      | 'offHoursMax'
      | 'failureMinCalls'
      | 'failurePercent'
      | 'burstMinCalls'
      | 'burstMultiplier',
    raw: string,
  ): void {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    this.patchForm({ [key]: Math.trunc(parsed) });
  }

  toggleDay(day: number, checked: boolean): void {
    const current = this.form().businessDays;
    const next = checked
      ? Array.from(new Set([...current, day])).sort((a, b) => a - b)
      : current.filter((item) => item !== day);
    this.patchForm({ businessDays: next });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const response = await this.api.get<unknown>(this.endpoint);
      this.form.set(normalizeSettings(response));
    } catch {
      this.loadError.set('voipPabx.anomalySettingsLoadFailed');
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.saveError.set(null);
    try {
      const current = this.form();
      const response = await this.api.put<unknown>(
        this.endpoint,
        {
          enabled: current.enabled,
          aiReview: current.aiReview,
          callSummary: current.callSummary,
          businessStart: normalizeTime(current.businessStart, DEFAULT_SETTINGS.businessStart),
          businessEnd: normalizeTime(current.businessEnd, DEFAULT_SETTINGS.businessEnd),
          businessDays: current.businessDays,
          internationalMax: current.internationalMax,
          offHoursMax: current.offHoursMax,
          failureMinCalls: current.failureMinCalls,
          failurePercent: current.failurePercent,
          burstMinCalls: current.burstMinCalls,
          burstMultiplier: current.burstMultiplier,
        },
        { handledErrors: true },
      );
      if (response && typeof response === 'object') {
        const record = extractItem(response);
        if (record) this.form.set(normalizeSettings(response));
      }
      this.snack.success('voipPabx.anomalySettingsSaved');
    } catch (error) {
      const message = this.resolveSaveError(error);
      this.saveError.set(message);
      this.snack.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  private resolveSaveError(error: unknown): string {
    if (isAiFeatureUnavailableError(error)) {
      return this.transloco.translate('voipPabx.anomalyAiUnavailable');
    }
    const resolved = apiErrorMessage(error);
    return this.transloco.translate(resolved.key, resolved.params);
  }
}

function extractItem(response: unknown): Record<string, unknown> | null {
  if (!response || typeof response !== 'object') return null;
  const obj = response as Record<string, unknown>;
  const data = obj['data'];
  if (data && typeof data === 'object') {
    const dataObj = data as Record<string, unknown>;
    if (dataObj['item'] && typeof dataObj['item'] === 'object') {
      return dataObj['item'] as Record<string, unknown>;
    }
    return dataObj;
  }
  return obj;
}

function normalizeSettings(response: unknown): VoipPabxAnomalySettings {
  const item = extractItem(response) ?? {};
  return {
    enabled: toBool(item['enabled'] ?? item['VasEnabled'], DEFAULT_SETTINGS.enabled),
    aiReview: toBool(item['aiReview'] ?? item['VasAiReview'], DEFAULT_SETTINGS.aiReview),
    callSummary: toBool(item['callSummary'] ?? item['VasCallSummary'], DEFAULT_SETTINGS.callSummary),
    businessStart: normalizeTime(
      item['businessStart'] ?? item['VasBusinessStart'],
      DEFAULT_SETTINGS.businessStart,
    ),
    businessEnd: normalizeTime(
      item['businessEnd'] ?? item['VasBusinessEnd'],
      DEFAULT_SETTINGS.businessEnd,
    ),
    businessDays: normalizeDays(item['businessDays'] ?? item['VasBusinessDays']),
    internationalMax: toInt(
      item['internationalMax'] ?? item['VasInternationalMax'],
      DEFAULT_SETTINGS.internationalMax,
    ),
    offHoursMax: toInt(item['offHoursMax'] ?? item['VasOffHoursMax'], DEFAULT_SETTINGS.offHoursMax),
    failureMinCalls: toInt(
      item['failureMinCalls'] ?? item['VasFailureMinCalls'],
      DEFAULT_SETTINGS.failureMinCalls,
    ),
    failurePercent: toInt(
      item['failurePercent'] ?? item['VasFailurePercent'],
      DEFAULT_SETTINGS.failurePercent,
    ),
    burstMinCalls: toInt(
      item['burstMinCalls'] ?? item['VasBurstMinCalls'],
      DEFAULT_SETTINGS.burstMinCalls,
    ),
    burstMultiplier: toInt(
      item['burstMultiplier'] ?? item['VasBurstMultiplier'],
      DEFAULT_SETTINGS.burstMultiplier,
    ),
  };
}

function toBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (trimmed === '1' || trimmed === 'true') return true;
    if (trimmed === '0' || trimmed === 'false') return false;
  }
  return fallback;
}

function toInt(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function normalizeTime(value: unknown, fallback: string): string {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : fallback;
}

function normalizeDays(value: unknown): number[] {
  if (Array.isArray(value)) {
    const parsed = value
      .map((item) => Number(item))
      .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
    return Array.from(new Set(parsed)).sort((a, b) => a - b);
  }
  if (typeof value === 'string') {
    const parsed = value
      .split(',')
      .map((part) => Number(part.trim()))
      .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
    return parsed.length ? Array.from(new Set(parsed)).sort((a, b) => a - b) : [...DEFAULT_SETTINGS.businessDays];
  }
  return [...DEFAULT_SETTINGS.businessDays];
}

function isAiFeatureUnavailableError(error: unknown): boolean {
  const err = error as {
    status?: number;
    message?: unknown;
    error?: { message?: unknown; error?: unknown; code?: unknown };
  } | null;
  if (err?.status !== undefined && err.status !== 400) return false;
  const parts = [err?.error?.code, err?.error?.message, err?.error?.error, err?.message]
    .map((item) => String(item ?? '').toLowerCase())
    .join(' ');
  return parts.includes('ai feature unavailable') || parts.includes('ai_feature_unavailable');
}
