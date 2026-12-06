import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { apiErrorFields } from '../../../services/api-error-fields';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';

export const NOTICE_DELIVERY_EVIDENCE_MIN = 10;
export const NOTICE_DELIVERY_EVIDENCE_MAX = 500;

export const NOTICE_MANUAL_DELIVERY_CHANNELS = [
  { value: 'letter', label: 'isp.notice.channel.letter' },
  { value: 'in_person', label: 'isp.notice.channel.in_person' },
  { value: 'whatsapp', label: 'isp.notice.channel.whatsapp' },
  { value: 'sms', label: 'isp.notice.channel.sms' },
  { value: 'phone', label: 'isp.notice.channel.phone' },
  { value: 'other', label: 'isp.notice.channel.other' },
] as const;

export type NoticeManualDeliveryChannel =
  (typeof NOTICE_MANUAL_DELIVERY_CHANNELS)[number]['value'];

const MANUAL_CHANNEL_VALUES = new Set<string>(
  NOTICE_MANUAL_DELIVERY_CHANNELS.map((item) => item.value),
);

export interface NoticeDeliveryPayload {
  channel: NoticeManualDeliveryChannel;
  evidence: string;
  deliveredAt?: string;
}

export interface NoticeDeliveryDialogData {
  noticeUUID: string;
  protocol?: string;
  api: ApiService;
}

function parseLocalDateTimeIso(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Returns true when the channel is empty or not one of the allowed manual delivery channels. */
export function isNoticeDeliveryChannelInvalid(channel: string): boolean {
  return !MANUAL_CHANNEL_VALUES.has(channel.trim());
}

/** Returns true when the trimmed delivery evidence is outside the 10..500 character range. */
export function isNoticeDeliveryEvidenceInvalid(evidence: string): boolean {
  const length = evidence.trim().length;
  return length < NOTICE_DELIVERY_EVIDENCE_MIN || length > NOTICE_DELIVERY_EVIDENCE_MAX;
}

/** Returns true when a non-empty delivered-at value cannot be parsed as a valid date/time. */
export function isNoticeDeliveredAtInvalid(deliveredAt: string): boolean {
  const trimmed = deliveredAt.trim();
  return Boolean(trimmed) && parseLocalDateTimeIso(trimmed) === null;
}

/** Builds the closed request body for recording non-email billing notice delivery. */
export function buildNoticeDeliveryPayload(
  channel: NoticeManualDeliveryChannel,
  evidence: string,
  deliveredAt: string,
): NoticeDeliveryPayload {
  const deliveredAtIso = parseLocalDateTimeIso(deliveredAt);
  return {
    channel,
    evidence: evidence.trim(),
    ...(deliveredAtIso ? { deliveredAt: deliveredAtIso } : {}),
  };
}

/**
 * Dialog to record proven delivery of a billing notice through an accepted channel other than
 * e-mail (registered letter, in person, WhatsApp, SMS, phone or other) with mandatory evidence.
 */
@Component({
  selector: 'app-isp-notice-delivery-dialog',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FieldInvalidDirective,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'isp.notice.recordDelivery.title' | transloco }}</h2>
          <p>{{ 'isp.notice.recordDelivery.description' | transloco }}</p>
        </div>
        <mns-report-problem-button />
      </div>

      <div class="dialog-content">
        <div class="dialog-scroll">
          <form class="form-grid" (submit)="$event.preventDefault(); submit()">
            <mat-form-field appearance="outline" class="span-1">
              <mat-label>{{ 'isp.notice.deliveryChannel' | transloco }}</mat-label>
              <mat-select
                data-field-key="channel"
                required
                [value]="channel()"
                [mnsInvalid]="channelInvalid()"
                (selectionChange)="setChannel($event.value)"
              >
                @for (option of channels; track option.value) {
                  <mat-option [value]="option.value">{{ option.label | transloco }}</mat-option>
                }
              </mat-select>
              <mns-field-help
                matIconSuffix
                [label]="'isp.notice.deliveryChannel' | transloco"
                [text]="'isp.notice.recordDelivery.channelHelp' | transloco"
              />
              <mat-error>{{ 'isp.notice.recordDelivery.channelError' | transloco }}</mat-error>
            </mat-form-field>

            <mat-form-field appearance="outline" class="span-1">
              <mat-label>{{ 'isp.notice.deliveredAt' | transloco }}</mat-label>
              <input
                matInput
                type="datetime-local"
                data-field-key="deliveredAt"
                [value]="deliveredAt()"
                [mnsInvalid]="deliveredAtInvalid()"
                (input)="updateDeliveredAt($event)"
              />
              <mns-field-help
                matIconSuffix
                [label]="'isp.notice.deliveredAt' | transloco"
                [text]="'isp.notice.recordDelivery.deliveredAtHelp' | transloco"
              />
              <mat-error>{{ 'isp.notice.recordDelivery.deliveredAtError' | transloco }}</mat-error>
            </mat-form-field>

            <mat-form-field appearance="outline" class="span-4">
              <mat-label>{{ 'isp.notice.deliveryEvidence' | transloco }}</mat-label>
              <textarea
                matInput
                rows="4"
                maxlength="500"
                data-field-key="evidence"
                required
                [value]="evidence()"
                [mnsInvalid]="evidenceInvalid()"
                (input)="updateEvidence($event)"
              ></textarea>
              <mns-field-help
                matIconSuffix
                [label]="'isp.notice.deliveryEvidence' | transloco"
                [text]="'isp.notice.recordDelivery.evidenceHelp' | transloco"
              />
              <mat-error>{{ 'isp.notice.recordDelivery.evidenceError' | transloco }}</mat-error>
            </mat-form-field>
          </form>
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button
            mat-stroked-button
            type="button"
            [disabled]="saving()"
            (click)="dialogRef.close(false)"
          >
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <div class="save-split-action is-single-action">
            <button
              mat-flat-button
              color="primary"
              type="button"
              class="save-main-button"
              [disabled]="saving()"
              (click)="submit()"
            >
              <mat-icon>fact_check</mat-icon>
              {{ 'isp.notice.recordDelivery.confirm' | transloco }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class NoticeDeliveryDialogComponent {
  readonly data = inject<NoticeDeliveryDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<NoticeDeliveryDialogComponent>);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();

  readonly channels = NOTICE_MANUAL_DELIVERY_CHANNELS;
  readonly channel = signal<string>('');
  readonly evidence = signal('');
  readonly deliveredAt = signal('');
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly serverInvalid = signal<ReadonlySet<string>>(new Set());

  readonly channelInvalid = computed(
    () =>
      (this.submitted() && isNoticeDeliveryChannelInvalid(this.channel())) ||
      this.serverInvalid().has('channel'),
  );
  readonly evidenceInvalid = computed(
    () =>
      (this.submitted() && isNoticeDeliveryEvidenceInvalid(this.evidence())) ||
      this.serverInvalid().has('evidence'),
  );
  readonly deliveredAtInvalid = computed(
    () =>
      (this.submitted() && isNoticeDeliveredAtInvalid(this.deliveredAt())) ||
      this.serverInvalid().has('deliveredAt'),
  );

  setChannel(value: string): void {
    this.channel.set(value);
    this.clearServerInvalid('channel');
  }

  updateEvidence(event: Event): void {
    this.evidence.set((event.target as HTMLTextAreaElement).value);
    this.clearServerInvalid('evidence');
  }

  updateDeliveredAt(event: Event): void {
    this.deliveredAt.set((event.target as HTMLInputElement).value);
    this.clearServerInvalid('deliveredAt');
  }

  private clearServerInvalid(key: string): void {
    if (!this.serverInvalid().has(key)) return;
    this.serverInvalid.update((set) => new Set([...set].filter((item) => item !== key)));
  }

  async submit(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    const channel = this.channel().trim();
    if (
      isNoticeDeliveryChannelInvalid(channel) ||
      isNoticeDeliveryEvidenceInvalid(this.evidence()) ||
      isNoticeDeliveredAtInvalid(this.deliveredAt())
    ) {
      this.revealInvalid();
      return;
    }

    this.saving.set(true);
    try {
      await this.data.api.post(
        `isp/subscription-notices/${this.data.noticeUUID}/delivery`,
        buildNoticeDeliveryPayload(
          channel as NoticeManualDeliveryChannel,
          this.evidence(),
          this.deliveredAt(),
        ),
      );
      this.snack.success(this.transloco.translate('isp.notice.recordDelivery.savedMessage'));
      this.dialogRef.close(true);
    } catch (error) {
      const fields = apiErrorFields(error);
      if (fields.length) {
        this.serverInvalid.set(new Set(fields));
        this.revealInvalid();
      }
      // The API error interceptor displays the server rejection message.
    } finally {
      this.saving.set(false);
    }
  }
}

/** Opens the notice-delivery dialog; resolves to true when delivery was recorded. */
export function openNoticeDeliveryDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: NoticeDeliveryDialogData,
): Promise<boolean> {
  return new Promise((resolve) => {
    const binding = openCrudComponentDialog(
      dialog,
      NoticeDeliveryDialogComponent,
      'crud-form-dialog',
      {
        data,
        onEscape: () => binding.ref.close(false),
      },
    );
    bindDialogClosed(
      binding.ref,
      (result) => {
        binding.stop();
        resolve(result === true);
      },
      destroyRef,
    );
  });
}
