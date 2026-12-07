import { NgClass, NgComponentOutlet } from '@angular/common';
import { Component, DestroyRef, Injector, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import {
  CONFIGURABLE_CRUD_EMBEDDED,
  ConfigurableCrudEmbeddedHost,
} from '../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { ConfigurableCrudEmbeddedCollection } from '../../../shared/crud/configurable-crud/configurable-crud-embedded-collection';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from '../../../shared/crud/configurable-crud/quick-create';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { MetricsMonitorComponent } from '../../../shared/monitoring/metrics-monitor/metrics-monitor';
import {
  MetricsMonitorPeriodOption,
  MetricsMonitorPoint,
} from '../../../shared/monitoring/metrics-monitor/metrics-monitor.types';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { accessAlarmsConfig } from '../access-alarms/access-alarms';

export interface SignalThresholds {
  warn: number;
  critical: number;
}

export const DEFAULT_SIGNAL_THRESHOLDS: SignalThresholds = {
  warn: -27,
  critical: -30,
};

export const SIGNAL_HISTORY_PERIODS: MetricsMonitorPeriodOption[] = [
  { value: 24, label: 'Last 24 hours' },
  { value: 168, label: 'Last 7 days' },
  { value: 720, label: 'Last 30 days' },
];

export type AccessDiagnosisCause =
  | 'no_signal'
  | 'low_signal'
  | 'power_off'
  | 'blocked_billing'
  | 'blocked_hold'
  | 'radius_down'
  | 'provisioning_pending'
  | 'provisioning_failed'
  | 'ok'
  | 'unknown';

export type AccessDiagnosisConfidence = 'low' | 'medium' | 'high';

export interface AccessDiagnosisResult {
  summary: string;
  likelyCause: AccessDiagnosisCause;
  steps: string[];
  confidence: AccessDiagnosisConfidence;
}

export interface ParsedSignalHistory {
  points: MetricsMonitorPoint[];
  downEvents: ConfigurableCrudRecord[];
}

const KNOWN_CAUSES: ReadonlySet<AccessDiagnosisCause> = new Set([
  'no_signal',
  'low_signal',
  'power_off',
  'blocked_billing',
  'blocked_hold',
  'radius_down',
  'provisioning_pending',
  'provisioning_failed',
  'ok',
  'unknown',
]);

/** Extracts a finite number, or null for empty/non-numeric values. */
export function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Formats an optical power reading in dBm, or `-` when absent. */
export function formatOpticalDbm(value: unknown): string {
  const num = finiteNumber(value);
  return num === null ? '-' : `${num.toFixed(2)} dBm`;
}

/** Chip palette of Rx optical power against account thresholds (`critical < warn`). */
export function rxSignalChipClass(
  value: unknown,
  thresholds: SignalThresholds = DEFAULT_SIGNAL_THRESHOLDS,
): string {
  const num = finiteNumber(value);
  if (num === null) return 'chip-skipped';
  if (num < thresholds.critical) return 'chip-failed';
  if (num < thresholds.warn) return 'chip-warning';
  return 'chip-success';
}

/** Normalizes `NxsOnline` (`1`/`0`/`true`/`false`/`null`) into `'online' | 'offline' | 'unknown'`. */
export function onlineState(value: unknown): 'online' | 'offline' | 'unknown' {
  if (value === true || value === 1 || value === '1') return 'online';
  if (value === false || value === 0 || value === '0') return 'offline';
  return 'unknown';
}

/** Translation key of `NxsOnline`. */
export function onlineLabelKey(value: unknown): string {
  const state = onlineState(value);
  if (state === 'online') return 'isp.access.online';
  if (state === 'offline') return 'isp.access.offline';
  return '-';
}

/** Chip palette of `NxsOnline`. */
export function onlineChipClass(value: unknown): string {
  const state = onlineState(value);
  if (state === 'online') return 'chip-success';
  if (state === 'offline') return 'chip-failed';
  return 'chip-skipped';
}

/** Translates normalized down causes (`los`, `dying_gasp`, `offline`) and keeps unknown codes verbatim. */
export function downCauseLabel(value: unknown, translate: (key: string) => string): string {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) return '-';
  if (normalized === 'los') return translate('isp.access.downCause.los');
  if (normalized === 'dying_gasp' || normalized === 'power_off') {
    return translate('isp.access.downCause.dying_gasp');
  }
  if (normalized === 'offline') return translate('isp.access.downCause.offline');
  return normalized;
}

/** Parses `GET isp/access-services/:uuid/signal-history` into monitor points and down events. */
export function parseSignalHistory(response: unknown): ParsedSignalHistory {
  const root = (response ?? {}) as Record<string, unknown>;
  const data = (root['data'] ?? root) as Record<string, unknown>;
  const container = (data['history'] ?? data) as Record<string, unknown>;

  const rawBuckets = (container['buckets'] ?? container['items'] ?? data['buckets'] ?? []) as unknown;
  const rawEvents = (container['downEvents'] ??
    container['events'] ??
    data['downEvents'] ??
    []) as unknown;

  const points: MetricsMonitorPoint[] = [];
  if (Array.isArray(rawBuckets)) {
    for (const entry of rawBuckets) {
      if (!entry || typeof entry !== 'object') continue;
      const bucket = entry as Record<string, unknown>;
      const bucketEpoch = finiteNumber(bucket['bucketEpoch'] ?? bucket['BucketEpoch']);
      if (bucketEpoch === null) continue;
      const observedAt =
        String(bucket['observedAt'] ?? bucket['ObservedAt'] ?? '').trim() ||
        new Date(bucketEpoch * 1000).toISOString();
      const samples = finiteNumber(bucket['samples'] ?? bucket['Samples']) ?? 1;

      const rxAvg = finiteNumber(bucket['rxAvg'] ?? bucket['RxAvg']);
      if (rxAvg !== null) {
        const rxMin = finiteNumber(bucket['rxMin'] ?? bucket['RxMin']) ?? rxAvg;
        const rxMax = finiteNumber(bucket['rxMax'] ?? bucket['RxMax']) ?? rxAvg;
        points.push({
          metricKey: 'isp.signal.rx_power',
          label: 'isp.access.signalRx',
          unit: 'dBm',
          bucketEpoch,
          average: rxAvg,
          minimum: rxMin,
          maximum: rxMax,
          observedAt,
          samples,
        });
      }

      const txAvg = finiteNumber(bucket['txAvg'] ?? bucket['TxAvg']);
      if (txAvg !== null) {
        const txMin = finiteNumber(bucket['txMin'] ?? bucket['TxMin']) ?? txAvg;
        const txMax = finiteNumber(bucket['txMax'] ?? bucket['TxMax']) ?? txAvg;
        points.push({
          metricKey: 'isp.signal.tx_power',
          label: 'isp.access.signalTx',
          unit: 'dBm',
          bucketEpoch,
          average: txAvg,
          minimum: txMin,
          maximum: txMax,
          observedAt,
          samples,
        });
      }

      const onlineRatio = finiteNumber(bucket['onlineRatio'] ?? bucket['OnlineRatio']);
      if (onlineRatio !== null) {
        const pct = onlineRatio <= 1 ? Math.round(onlineRatio * 10000) / 100 : onlineRatio;
        points.push({
          metricKey: 'isp.signal.online_ratio',
          label: 'isp.access.signalOnline',
          unit: 'percent',
          bucketEpoch,
          average: pct,
          minimum: pct,
          maximum: pct,
          observedAt,
          samples,
        });
      }
    }
  }

  const downEvents: ConfigurableCrudRecord[] = [];
  if (Array.isArray(rawEvents)) {
    rawEvents.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return;
      const item = entry as Record<string, unknown>;
      const observedAt = String(
        item['observedAt'] ?? item['NssObservedAt'] ?? item['ObservedAt'] ?? '',
      ).trim();
      const downCause = String(
        item['downCause'] ?? item['NssDownCause'] ?? item['DownCause'] ?? '',
      ).trim();
      if (!observedAt && !downCause) return;
      downEvents.push({
        key: `${observedAt}:${downCause}:${index}`,
        observedAt,
        downCause,
      });
    });
  }

  return { points, downEvents };
}

/** Parses `POST isp/access-services/:uuid/diagnose` into a normalized AI diagnosis object. */
export function parseAccessDiagnosis(response: unknown): AccessDiagnosisResult {
  const root = (response ?? {}) as Record<string, unknown>;
  const data = (root['data'] ?? root) as Record<string, unknown>;
  const payload = (data['diagnosis'] ?? data['item'] ?? data) as Record<string, unknown>;

  const rawCause = String(payload['likelyCause'] ?? 'unknown').trim() as AccessDiagnosisCause;
  const likelyCause: AccessDiagnosisCause = KNOWN_CAUSES.has(rawCause) ? rawCause : 'unknown';

  const rawConfidence = String(payload['confidence'] ?? 'low').trim().toLowerCase();
  const confidence: AccessDiagnosisConfidence =
    rawConfidence === 'high' || rawConfidence === 'medium' || rawConfidence === 'low'
      ? rawConfidence
      : 'low';

  const steps = Array.isArray(payload['steps'])
    ? payload['steps']
        .map((step) => String(step ?? '').trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];

  return {
    summary: String(payload['summary'] ?? '').trim(),
    likelyCause,
    steps,
    confidence,
  };
}

/** Chip palette for AI diagnosis likely causes. */
export function diagnosisCauseChipClass(cause: AccessDiagnosisCause): string {
  switch (cause) {
    case 'ok':
      return 'chip-success';
    case 'no_signal':
    case 'power_off':
    case 'radius_down':
    case 'provisioning_failed':
      return 'chip-failed';
    case 'low_signal':
    case 'blocked_billing':
    case 'blocked_hold':
    case 'provisioning_pending':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

/** Chip palette for AI diagnosis confidence levels. */
export function diagnosisConfidenceChipClass(confidence: AccessDiagnosisConfidence): string {
  switch (confidence) {
    case 'high':
      return 'chip-success';
    case 'medium':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

/**
 * Maps AI gateway failures (disabled feature, out of budget, rate limit, unavailable) to clear,
 * user-facing translation keys.
 */
export function diagnoseErrorKey(error: unknown): string | null {
  const err = (error ?? {}) as {
    status?: number;
    error?: { code?: unknown; error?: unknown; detail?: unknown; message?: unknown };
  };
  const body = err.error && typeof err.error === 'object' ? err.error : {};
  const code = String(body.code ?? '').toUpperCase();
  const text = `${code} ${String(body.error ?? '')} ${String(body.detail ?? '')} ${String(body.message ?? '')}`.toLowerCase();

  if (err.status === 402 || /budget|credit|quota|balance/.test(text)) {
    return 'isp.access.diagnoseOutOfBudget';
  }
  if (/disabled|not_enabled|feature_off|not enabled|desabilitad/.test(text)) {
    return 'isp.access.diagnoseDisabled';
  }
  if (err.status === 429 || /rate_limit|rate limit|too many/.test(text)) {
    return 'isp.access.diagnoseRateLimited';
  }
  if (err.status === 502 || /rejected|invalid_output/.test(text)) {
    return 'isp.access.diagnoseRejected';
  }
  if (err.status === 503 || /unavailable|no_provider|provider/.test(text)) {
    return 'isp.access.diagnoseUnavailable';
  }
  if (err.status === 409) {
    return 'isp.access.diagnoseUnavailable';
  }
  return null;
}

export function diagnoseApiErrorText(error: unknown): string | null {
  const body = (error as { error?: { error?: unknown; detail?: unknown } } | null)?.error;
  const text = body && typeof body === 'object' ? (body.error ?? body.detail) : null;
  return typeof text === 'string' && text.trim() ? text.trim() : null;
}

export interface AccessServiceDetailDialogData {
  serviceUUID: string;
  row: ConfigurableCrudRecord;
  api: ApiService;
  canDiagnose: boolean;
  thresholds: SignalThresholds;
  initialTab?: 0 | 1 | 2;
}

/**
 * Detail dialog of an authorized access service:
 * - Resumo: current state, optical levels, distance and last down cause
 * - Sinal: `mns-metrics-monitor` (24 h / 7 d / 30 d) from `signal-history` + recent down events
 * - Alarmes: embedded global table of `isp/access-alarms?serviceUUID=...`
 */
@Component({
  selector: 'app-isp-access-service-detail-dialog',
  standalone: true,
  imports: [
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatTabsModule,
    MetricsMonitorComponent,
    NgClass,
    NgComponentOutlet,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'isp.access.detailTitle' | transloco }}</h2>
          <p>{{ headerSubtitle() }}</p>
        </div>
        <mns-report-problem-button />
      </div>

      <div class="dialog-content">
        <div class="dialog-scroll">
          <mat-tab-group class="form-tabs" [(selectedIndex)]="selectedTab">
            <mat-tab [label]="'isp.access.summaryTab' | transloco">
              <div class="tab-content">
                <dl class="service-summary-grid">
                  <div class="service-summary-item">
                    <dt>{{ 'Serial' | transloco }}</dt>
                    <dd>{{ textOf('NxsSerial') }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'Subscription' | transloco }}</dt>
                    <dd>{{ textOf('IsbID') }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'Access profile' | transloco }}</dt>
                    <dd>{{ textOf('NapName') }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'PON' | transloco }}</dt>
                    <dd>{{ textOf('NdiName') }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'VLAN' | transloco }}</dt>
                    <dd>{{ textOf('Vlan') }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.onlineColumn' | transloco }}</dt>
                    <dd>
                      <span class="status-pill status-chip state-chip" [ngClass]="onlineChip()">
                        {{ onlineText() | transloco }}
                      </span>
                    </dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.rxColumn' | transloco }}</dt>
                    <dd>
                      <span class="status-pill status-chip state-chip" [ngClass]="rxChip()">
                        {{ rxText() }}
                      </span>
                    </dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.txColumn' | transloco }}</dt>
                    <dd>{{ txText() }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.distance' | transloco }}</dt>
                    <dd>{{ distanceText() }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.lastDownCause' | transloco }}</dt>
                    <dd>{{ lastDownCauseText() }}</dd>
                  </div>
                  <div class="service-summary-item">
                    <dt>{{ 'isp.access.lastSeenAt' | transloco }}</dt>
                    <dd>{{ lastSeenText() }}</dd>
                  </div>
                </dl>
              </div>
            </mat-tab>

            <mat-tab [label]="'isp.access.signalTab' | transloco">
              <div class="tab-content signal-tab-content">
                <mns-metrics-monitor
                  title="isp.access.signalHistoryTitle"
                  description="isp.access.signalHistoryDescription"
                  [identity]="headerSubtitle()"
                  [recordId]="data.serviceUUID"
                  [dialogMode]="false"
                  [fullPageEnabled]="false"
                  [autoRefresh]="false"
                  [showResourceFilter]="false"
                  [periods]="signalPeriods"
                  [(hours)]="hours"
                  [points]="history().points"
                  [loading]="historyResource.isLoading()"
                  [error]="!!historyResource.error()"
                  emptyLabel="isp.access.signalHistoryEmpty"
                  (refresh)="historyResource.reload()"
                />

                @if (history().downEvents.length) {
                  <section class="down-events-section">
                    <h3>{{ 'isp.access.downEventsTitle' | transloco }}</h3>
                    <mns-global-table
                      [config]="downEventsTable"
                      [rows]="history().downEvents"
                      [loading]="historyResource.isLoading()"
                    />
                  </section>
                }
              </div>
            </mat-tab>

            <mat-tab [label]="'isp.access.alarmsTab' | transloco">
              <div class="tab-content related-collection-tab">
                <ng-container *ngComponentOutlet="alarmsTable; injector: alarmsTableInjector" />
              </div>
            </mat-tab>
          </mat-tab-group>
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions"></div>
        <div class="primary-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close()">
            {{ 'Close' | transloco }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .service-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 12px 16px;
      margin: 0;
    }
    .service-summary-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .service-summary-item dt {
      font-size: 0.8rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .service-summary-item dd {
      margin: 0;
      font-weight: 500;
      word-break: break-word;
    }
    .signal-tab-content {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .down-events-section h3 {
      margin: 0 0 8px;
      font-size: 0.95rem;
      font-weight: 600;
    }
  `,
})
export class AccessServiceDetailDialogComponent {
  readonly data = inject<AccessServiceDetailDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<AccessServiceDetailDialogComponent>);
  private readonly injector = inject(Injector);
  private readonly dateTime = inject(DateTimeFormatService);
  private readonly transloco = inject(TranslocoService);

  readonly selectedTab = signal<number>(this.data.initialTab ?? 0);
  readonly hours = signal<number>(24);
  readonly signalPeriods = SIGNAL_HISTORY_PERIODS;

  protected readonly alarmsTable = ConfigurableCrudEmbeddedCollection;

  readonly historyResource = resource<ParsedSignalHistory, { serviceUUID: string; hours: number }>({
    defaultValue: { points: [], downEvents: [] },
    params: () => ({ serviceUUID: this.data.serviceUUID, hours: this.hours() }),
    loader: async ({ params }) => {
      const response = await this.data.api.get<unknown>(
        `isp/access-services/${encodeURIComponent(params.serviceUUID)}/signal-history?hours=${params.hours}`,
      );
      return parseSignalHistory(response);
    },
  });

  readonly history = computed<ParsedSignalHistory>(() =>
    this.historyResource.hasValue()
      ? this.historyResource.value()
      : { points: [], downEvents: [] },
  );

  readonly downEventsTable = defineGlobalTable({
    key: 'isp/access-services/down-events',
    uuidField: 'key',
    emptyLabel: 'isp.access.downEventsEmpty',
    columns: [
      {
        id: 'observedAt',
        label: 'Time',
        field: 'observedAt',
        kind: 'datetime',
      },
      {
        id: 'downCause',
        label: 'isp.access.lastDownCause',
        field: 'downCause',
        value: (row, translate) => downCauseLabel(row['downCause'], translate),
      },
    ],
  });

  protected readonly alarmsTableInjector = Injector.create({
    parent: this.injector,
    providers: [
      { provide: CONFIGURABLE_CRUD_QUICK_CREATE, useValue: null },
      {
        provide: CONFIGURABLE_CRUD_EMBEDDED,
        useValue: {
          config: {
            ...accessAlarmsConfig({
              canDiagnose: () => this.data.canDiagnose,
              serviceUUID: this.data.serviceUUID,
            }),
            requestApi: this.data.api,
          },
          options: () => [],
          label: () => '',
          loading: () => false,
          deleteUrl: () => '',
          rowAdded: async () => {},
          changed: () => {},
          attach: () => () => {},
        } satisfies ConfigurableCrudEmbeddedHost,
      },
    ],
  });

  readonly headerSubtitle = computed(() => {
    const serial = this.textOf('NxsSerial');
    const sub = this.textOf('IsbID');
    return sub !== '-' ? `${serial} · ${sub}` : serial;
  });

  readonly onlineChip = computed(() => onlineChipClass(this.data.row['NxsOnline']));
  readonly onlineText = computed(() => onlineLabelKey(this.data.row['NxsOnline']));
  readonly rxChip = computed(() =>
    rxSignalChipClass(this.data.row['NxsLastRxPower'], this.data.thresholds),
  );
  readonly rxText = computed(() => formatOpticalDbm(this.data.row['NxsLastRxPower']));
  readonly txText = computed(() => formatOpticalDbm(this.data.row['NxsLastTxPower']));
  readonly distanceText = computed(() => {
    const meters = finiteNumber(this.data.row['NxsDistanceM']);
    return meters === null ? '-' : `${meters} m`;
  });
  readonly lastDownCauseText = computed(() =>
    downCauseLabel(this.data.row['NxsLastDownCause'], (key) => this.transloco.translate(key)),
  );
  readonly lastSeenText = computed(() => {
    const raw = this.data.row['NxsLastSeenAt'];
    if (raw === null || raw === undefined || raw === '') return '-';
    return this.dateTime.formatDateTime(String(raw), 'short', 'short') || '-';
  });

  textOf(key: string): string {
    const value = this.data.row[key];
    return value === null || value === undefined || String(value).trim() === ''
      ? '-'
      : String(value).trim();
  }
}

export async function openAccessServiceDetailDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: AccessServiceDetailDialogData,
): Promise<void> {
  await new Promise<void>((resolve) => {
    const binding = openCrudComponentDialog(
      dialog,
      AccessServiceDetailDialogComponent,
      'crud-form-dialog',
      { data },
    );
    bindDialogClosed(
      binding.ref,
      () => {
        binding.stop();
        resolve();
      },
      destroyRef,
    );
  });
}

export interface AccessDiagnoseDialogData {
  serviceUUID: string;
  row: ConfigurableCrudRecord;
  api: ApiService;
}

/**
 * AI diagnosis dialog for an access service (`POST isp/access-services/:uuid/diagnose`): shows
 * summary, translated likely cause, recommended steps and confidence, or a clear explanation when
 * AI is disabled or out of budget.
 */
@Component({
  selector: 'app-isp-access-diagnose-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    NgClass,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'isp.access.diagnoseTitle' | transloco }}</h2>
          <p>{{ headerSubtitle() }}</p>
        </div>
        <mns-report-problem-button />
      </div>

      @if (diagnosisResource.isLoading()) {
        <mat-progress-bar mode="indeterminate" />
      }

      <div class="dialog-content">
        <div class="dialog-scroll">
          @if (diagnosisResource.isLoading()) {
            <p class="diagnose-status" role="status">
              {{ 'isp.access.diagnoseLoading' | transloco }}
            </p>
          } @else if (errorMessage(); as errText) {
            <div class="diagnose-notice" role="alert">
              <mat-icon aria-hidden="true">info</mat-icon>
              <div>
                <strong>{{ 'isp.access.diagnoseUnavailableTitle' | transloco }}</strong>
                <p>{{ errText }}</p>
              </div>
            </div>
          } @else if (diagnosis(); as result) {
            <div class="diagnose-badges">
              <div class="diagnose-badge-item">
                <span class="diagnose-badge-label">{{
                  'isp.access.diagnoseLikelyCause' | transloco
                }}</span>
                <span
                  class="status-pill status-chip state-chip"
                  [ngClass]="causeChipClass(result.likelyCause)"
                >
                  {{ 'isp.access.cause.' + result.likelyCause | transloco }}
                </span>
              </div>
              <div class="diagnose-badge-item">
                <span class="diagnose-badge-label">{{
                  'isp.access.diagnoseConfidence' | transloco
                }}</span>
                <span
                  class="status-pill status-chip state-chip"
                  [ngClass]="confidenceChipClass(result.confidence)"
                >
                  {{ 'isp.access.confidence.' + result.confidence | transloco }}
                </span>
              </div>
            </div>

            <section class="diagnose-section">
              <h3>{{ 'isp.access.diagnoseSummary' | transloco }}</h3>
              <p>{{ result.summary || '-' }}</p>
            </section>

            @if (result.steps.length) {
              <section class="diagnose-section">
                <h3>{{ 'isp.access.diagnoseSteps' | transloco }}</h3>
                <ol class="diagnose-steps">
                  @for (step of result.steps; track $index) {
                    <li>{{ step }}</li>
                  }
                </ol>
              </section>
            }

            <p class="diagnose-footnote">{{ 'isp.access.diagnoseNote' | transloco }}</p>
          }
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button
            mat-stroked-button
            type="button"
            [disabled]="diagnosisResource.isLoading()"
            (click)="diagnosisResource.reload()"
          >
            <mat-icon>refresh</mat-icon>
            {{ 'Refresh' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close()">
            {{ 'Close' | transloco }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .diagnose-status {
      margin: 0;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .diagnose-notice {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--mat-sys-color-surface-container-high);
    }
    .diagnose-notice p {
      margin: 4px 0 0;
    }
    .diagnose-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 16px;
    }
    .diagnose-badge-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .diagnose-badge-label {
      font-size: 0.8rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .diagnose-section {
      margin-bottom: 16px;
    }
    .diagnose-section h3 {
      margin: 0 0 6px;
      font-size: 0.95rem;
      font-weight: 600;
    }
    .diagnose-section p {
      margin: 0;
      white-space: pre-line;
    }
    .diagnose-steps {
      margin: 0;
      padding-left: 20px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .diagnose-footnote {
      margin: 8px 0 0;
      font-size: 0.8rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
  `,
})
export class AccessDiagnoseDialogComponent {
  readonly data = inject<AccessDiagnoseDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<AccessDiagnoseDialogComponent>);
  private readonly transloco = inject(TranslocoService);

  readonly diagnosisResource = resource<AccessDiagnosisResult, string>({
    params: () => this.data.serviceUUID,
    loader: async ({ params }) => {
      const response = await this.data.api.post<unknown>(
        `isp/access-services/${encodeURIComponent(params)}/diagnose`,
        {},
        { silent: true },
      );
      return parseAccessDiagnosis(response);
    },
  });

  readonly diagnosis = computed<AccessDiagnosisResult | null>(() =>
    this.diagnosisResource.hasValue() ? this.diagnosisResource.value() : null,
  );

  readonly errorMessage = computed<string | null>(() => {
    const error = this.diagnosisResource.error();
    if (!error) return null;
    const mappedKey = diagnoseErrorKey(error);
    if (mappedKey) return this.transloco.translate(mappedKey);
    return diagnoseApiErrorText(error) ?? this.transloco.translate('isp.access.diagnoseFailed');
  });

  readonly headerSubtitle = computed(() => {
    const serial = String(this.data.row['NxsSerial'] ?? '').trim();
    const sub = String(this.data.row['IsbID'] ?? '').trim();
    return sub ? `${serial} · ${sub}` : serial;
  });

  causeChipClass(cause: AccessDiagnosisCause): string {
    return diagnosisCauseChipClass(cause);
  }

  confidenceChipClass(confidence: AccessDiagnosisConfidence): string {
    return diagnosisConfidenceChipClass(confidence);
  }
}

export async function openAccessDiagnoseDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: AccessDiagnoseDialogData,
): Promise<void> {
  await new Promise<void>((resolve) => {
    const binding = openCrudComponentDialog(
      dialog,
      AccessDiagnoseDialogComponent,
      'crud-form-dialog',
      { data },
    );
    bindDialogClosed(
      binding.ref,
      () => {
        binding.stop();
        resolve();
      },
      destroyRef,
    );
  });
}
