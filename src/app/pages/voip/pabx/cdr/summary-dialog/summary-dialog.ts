import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { apiErrorMessage } from '../../../../../core/api-error-message';
import { ApiService } from '../../../../../services/api.service';
import { DateTimeFormatService } from '../../../../../services/date-time-format.service';
import { SnackbarService } from '../../../../../services/snackbar.service';
import { SlowConfirmDialogComponent } from '../../../../../shared/slow-confirm-dialog/slow-confirm-dialog';
import { ReportProblemButtonComponent } from '../../../../../shared/support-report-dialog/report-problem-button';

export const SUMMARY_POLL_INTERVAL_MS = 3_000;
export const SUMMARY_POLL_MAX_MS = 180_000;

export type VoipPabxCallSummaryStatus =
  | 'none'
  | 'pending'
  | 'running'
  | 'done'
  | 'failed'
  | 'skipped';

export interface VoipPabxCallSummaryData {
  status: VoipPabxCallSummaryStatus;
  errorCode: string | null;
  language: string | null;
  summary: string | null;
  outcome: string | null;
  followUps: string[];
  transcript: string | null;
  audioSeconds: number | null;
}

export interface VoipPabxCdrSummaryDialogData {
  cdrUUID: string;
  pabxName?: string | null;
  callerNumber?: string | null;
  destinationNumber?: string | null;
  startedAt?: string | null;
}

const EMPTY_SUMMARY: VoipPabxCallSummaryData = {
  status: 'none',
  errorCode: null,
  language: null,
  summary: null,
  outcome: null,
  followUps: [],
  transcript: null,
  audioSeconds: null,
};

const KNOWN_SUMMARY_ERROR_KEYS: Readonly<Record<string, string>> = {
  VOIP_CALL_SUMMARY_DISABLED: 'voipPabx.callSummaryDisabled',
  AI_NOT_ENTITLED: 'voipPabx.callSummaryError.notEntitled',
  AI_NO_CREDIT: 'voipPabx.callSummaryError.noCredit',
  AI_TENANT_NOT_CONFIGURED: 'voipPabx.callSummaryError.notConfigured',
  AI_INPUT_TOO_LARGE: 'voipPabx.callSummaryError.inputTooLarge',
};

@Component({
  selector: 'app-voip-pabx-cdr-summary-dialog',
  standalone: true,
  imports: [
    ReportProblemButtonComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
  ],
  templateUrl: './summary-dialog.html',
  styleUrls: ['./summary-dialog.scss'],
})
export class VoipPabxCdrSummaryDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<VoipPabxCdrSummaryDialogComponent>>(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly dateTime = inject(DateTimeFormatService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<VoipPabxCdrSummaryDialogData>(MAT_DIALOG_DATA);

  readonly loading = signal(true);
  readonly requesting = signal(false);
  readonly deleting = signal(false);
  readonly pollTimedOut = signal(false);
  readonly transcriptExpanded = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly summaryData = signal<VoipPabxCallSummaryData>({ ...EMPTY_SUMMARY });

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private pollStartedAt = 0;
  private closed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.closed = true;
      this.stopPolling();
    });
    effect(() => {
      untracked(() => void this.load());
    });
  }

  get endpoint(): string {
    return `voip/pabx/cdrs/${encodeURIComponent(this.data.cdrUUID)}/summary`;
  }

  close(): void {
    this.dialogRef.close();
  }

  formatDate(value: string | null | undefined): string {
    return this.dateTime.formatDateTime(value) || '-';
  }

  toggleTranscript(): void {
    this.transcriptExpanded.update((current) => !current);
  }

  summaryErrorText(code: string | null): string {
    if (!code) return this.transloco.translate('voipPabx.callSummaryFailed');
    const key = KNOWN_SUMMARY_ERROR_KEYS[code];
    return key
      ? this.transloco.translate(key)
      : this.transloco.translate('voipPabx.callSummaryFailedWithCode', { code });
  }

  async load(silent = false): Promise<void> {
    if (!silent) this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const response = await this.api.get<unknown>(this.endpoint, { silent: true });
      if (this.closed) return;
      const parsed = normalizeSummary(response);
      this.summaryData.set(parsed);
      if (isActiveStatus(parsed.status)) {
        this.schedulePoll();
      } else {
        this.stopPolling();
        this.pollTimedOut.set(false);
      }
    } catch (error) {
      if (this.closed) return;
      this.stopPolling();
      this.errorMessage.set(this.resolveError(error));
    } finally {
      if (!this.closed && !silent) this.loading.set(false);
    }
  }

  async generate(): Promise<void> {
    if (this.requesting()) return;
    this.requesting.set(true);
    this.errorMessage.set(null);
    this.pollTimedOut.set(false);
    try {
      const response = await this.api.post<unknown>(this.endpoint, {}, { handledErrors: true });
      if (this.closed) return;
      const parsed = normalizeSummary(response);
      const nextStatus: VoipPabxCallSummaryStatus =
        parsed.status === 'none' ? 'pending' : parsed.status;
      this.summaryData.set({ ...parsed, status: nextStatus });
      if (isActiveStatus(nextStatus)) {
        this.pollStartedAt = Date.now();
        this.schedulePoll();
      }
    } catch (error) {
      if (this.closed) return;
      if (isDisabledConflict(error)) {
        this.errorMessage.set(this.transloco.translate('voipPabx.callSummaryDisabled'));
      } else if (isAlreadyPendingConflict(error)) {
        this.summaryData.update((current) => ({ ...current, status: 'pending' }));
        this.pollStartedAt = Date.now();
        this.schedulePoll();
      } else {
        this.errorMessage.set(this.resolveError(error));
      }
    } finally {
      if (!this.closed) this.requesting.set(false);
    }
  }

  async remove(): Promise<void> {
    if (this.deleting()) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(SlowConfirmDialogComponent, {
          width: '420px',
          panelClass: 'slow-confirm-dialog',
          disableClose: true,
          data: {
            title: this.transloco.translate('voipPabx.callSummaryDeleteTitle'),
            message: this.transloco.translate('voipPabx.callSummaryDeleteMessage'),
            confirmLabel: this.transloco.translate('Delete'),
          },
        })
        .afterClosed(),
    );
    if (!confirmed || this.closed) return;

    this.deleting.set(true);
    this.errorMessage.set(null);
    try {
      await this.api.delete<unknown>(this.endpoint, { handledErrors: true });
      if (this.closed) return;
      this.stopPolling();
      this.transcriptExpanded.set(false);
      this.pollTimedOut.set(false);
      this.summaryData.set({ ...EMPTY_SUMMARY });
      this.snack.success('voipPabx.callSummaryDeleted');
    } catch (error) {
      if (this.closed) return;
      const msg = this.resolveError(error);
      this.errorMessage.set(msg);
      this.snack.error(msg);
    } finally {
      if (!this.closed) this.deleting.set(false);
    }
  }

  private schedulePoll(): void {
    this.stopPolling();
    if (this.closed) return;
    if (!this.pollStartedAt) this.pollStartedAt = Date.now();
    if (Date.now() - this.pollStartedAt >= SUMMARY_POLL_MAX_MS) {
      this.pollTimedOut.set(true);
      return;
    }
    this.pollTimer = setTimeout(() => {
      void this.pollTick();
    }, SUMMARY_POLL_INTERVAL_MS);
  }

  private async pollTick(): Promise<void> {
    if (this.closed) return;
    if (Date.now() - this.pollStartedAt >= SUMMARY_POLL_MAX_MS) {
      this.pollTimedOut.set(true);
      return;
    }
    await this.load(true);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private resolveError(error: unknown): string {
    if (isDisabledConflict(error)) {
      return this.transloco.translate('voipPabx.callSummaryDisabled');
    }
    const resolved = apiErrorMessage(error);
    return this.transloco.translate(resolved.key, resolved.params);
  }
}

function isActiveStatus(status: VoipPabxCallSummaryStatus): boolean {
  return status === 'pending' || status === 'running';
}

function extractItem(response: unknown): Record<string, unknown> {
  if (!response || typeof response !== 'object') return {};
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

function normalizeSummary(response: unknown): VoipPabxCallSummaryData {
  const item = extractItem(response);
  const rawStatus = String(item['Status'] ?? item['status'] ?? 'none')
    .trim()
    .toLowerCase();
  const status: VoipPabxCallSummaryStatus =
    rawStatus === 'pending' ||
    rawStatus === 'running' ||
    rawStatus === 'done' ||
    rawStatus === 'failed' ||
    rawStatus === 'skipped'
      ? rawStatus
      : 'none';

  return {
    status,
    errorCode: strOrNull(item['ErrorCode'] ?? item['errorCode']),
    language: strOrNull(item['Language'] ?? item['language']),
    summary: strOrNull(item['Summary'] ?? item['summary']),
    outcome: strOrNull(item['Outcome'] ?? item['outcome']),
    followUps: normalizeFollowUps(item['FollowUps'] ?? item['followUps']),
    transcript: strOrNull(item['Transcript'] ?? item['transcript']),
    audioSeconds: numOrNull(item['AudioSeconds'] ?? item['audioSeconds']),
  };
}

function strOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function normalizeFollowUps(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [];
}

function errorText(error: unknown): string {
  const err = error as {
    status?: number;
    message?: unknown;
    error?: { code?: unknown; message?: unknown; error?: unknown };
  } | null;
  return [err?.error?.code, err?.error?.error, err?.error?.message, err?.message]
    .map((part) => String(part ?? ''))
    .join(' ');
}

function isDisabledConflict(error: unknown): boolean {
  const err = error as { status?: number } | null;
  if (err?.status !== 409) return false;
  return errorText(error).toUpperCase().includes('VOIP_CALL_SUMMARY_DISABLED');
}

function isAlreadyPendingConflict(error: unknown): boolean {
  const err = error as { status?: number } | null;
  if (err?.status !== 409) return false;
  const text = errorText(error).toLowerCase();
  return text.includes('pending') || text.includes('running') || text.includes('already');
}
