import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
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

import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  HOLD_LAYERS,
  HOLD_REASONS,
  formatBatchResultCode,
  localDateTimeToIso,
} from './subscription-holds';

export type BulkHoldAction = 'block' | 'release';

export interface BulkHoldDialogData {
  action: BulkHoldAction;
  subscriptionUUIDs: string[];
  api: ApiService;
}

interface BulkHoldPreviewResult {
  matched: number;
  eligible: number;
  skipped: Record<string, number>;
  sample: ConfigurableCrudRecord[];
}

const SAMPLE_TABLE = defineGlobalTable({
  key: 'isp-hold-batch-preview-sample',
  uuidField: 'SubscriptionUUID',
  emptyLabel: 'isp.holdBatch.sampleEmpty',
  columns: [
    {
      id: 'id',
      label: 'Subscription',
      field: 'IsbID',
      kind: 'identity',
      uuidField: 'SubscriptionUUID',
    },
    { id: 'customer', label: 'Customer', field: 'CustomerName', translateValue: false },
  ],
});

/**
 * Dialog for bulk block / bulk release of selected ISP subscriptions: previews eligible targets
 * and skip reasons before submitting the batch for second-user approval.
 */
@Component({
  selector: 'app-isp-bulk-hold-dialog',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FieldInvalidDirective,
    GlobalTableComponent,
    MatButtonModule,
    MatChipsModule,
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
          <h2>
            {{
              (isBlock ? 'isp.holdBatch.bulkBlockTitle' : 'isp.holdBatch.bulkReleaseTitle')
                | transloco
            }}
          </h2>
          <p>
            {{
              (isBlock
                ? 'isp.holdBatch.bulkBlockDescription'
                : 'isp.holdBatch.bulkReleaseDescription'
              ) | transloco: { count: data.subscriptionUUIDs.length }
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </div>

      <div class="dialog-content">
        <div class="dialog-scroll">
          <form class="form-grid" (submit)="$event.preventDefault()">
            <mat-form-field appearance="outline" class="span-1">
              <mat-label>{{ 'Reason' | transloco }}</mat-label>
              <mat-select
                data-field-key="reason"
                required
                [value]="reason()"
                [mnsInvalid]="reasonInvalid()"
                (selectionChange)="setReason($event.value)"
              >
                @for (option of reasons; track option.value) {
                  <mat-option [value]="option.value">{{ option.label | transloco }}</mat-option>
                }
              </mat-select>
              @if (isBlock && reason() === 'billing') {
                <mns-field-help
                  matIconSuffix
                  [label]="'Reason' | transloco"
                  [text]="'isp.hold.billingNoticeRuleHelp' | transloco"
                />
              }
              <mat-error>{{ 'isp.holdBatch.fieldRequired' | transloco }}</mat-error>
            </mat-form-field>

            @if (isBlock) {
              <mat-form-field appearance="outline" class="span-1">
                <mat-label>{{ 'Layer' | transloco }}</mat-label>
                <mat-select
                  data-field-key="layer"
                  required
                  [value]="layer()"
                  (selectionChange)="layer.set($event.value)"
                >
                  @for (option of layers; track option.value) {
                    <mat-option [value]="option.value">{{ option.label | transloco }}</mat-option>
                  }
                </mat-select>
                <mns-field-help
                  matIconSuffix
                  [label]="'Layer' | transloco"
                  [text]="'isp.hold.layerHelp' | transloco"
                />
              </mat-form-field>

              <mat-form-field appearance="outline" class="span-1">
                <mat-label>{{ 'Starts at' | transloco }}</mat-label>
                <input
                  matInput
                  type="datetime-local"
                  data-field-key="startsAt"
                  [value]="startsAt()"
                  (input)="setStartsAt($event)"
                />
                <mns-field-help
                  matIconSuffix
                  [label]="'Starts at' | transloco"
                  [text]="
                    (reason() === 'billing'
                      ? 'isp.hold.billingNoticeRuleHelp'
                      : 'isp.hold.startsAtHelp'
                    ) | transloco
                  "
                />
              </mat-form-field>

              <mat-form-field appearance="outline" class="span-1">
                <mat-label>{{ 'Ends at' | transloco }}</mat-label>
                <input
                  matInput
                  type="datetime-local"
                  data-field-key="endsAt"
                  [required]="endsAtRequired()"
                  [value]="endsAt()"
                  [mnsInvalid]="endsAtInvalid()"
                  (input)="setEndsAt($event)"
                />
                <mns-field-help
                  matIconSuffix
                  [label]="'Ends at' | transloco"
                  [text]="
                    (endsAtRequired()
                      ? 'isp.hold.endsAtCustomerRequestHelp'
                      : 'isp.hold.endsAtHelp'
                    ) | transloco
                  "
                />
                <mat-error>{{ 'isp.holdBatch.fieldRequired' | transloco }}</mat-error>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" class="span-4">
              <mat-label>{{
                (isBlock ? 'isp.hold.note' : 'isp.hold.releaseNote') | transloco
              }}</mat-label>
              <textarea
                matInput
                rows="4"
                data-field-key="note"
                [required]="noteRequired()"
                [value]="note()"
                [mnsInvalid]="noteInvalid()"
                (input)="setNote($event)"
              ></textarea>
              <mns-field-help
                matIconSuffix
                [label]="(isBlock ? 'isp.hold.note' : 'isp.hold.releaseNote') | transloco"
                [text]="(isBlock ? 'isp.hold.noteHelp' : 'isp.hold.releaseNoteHelp') | transloco"
              />
              <mat-error>{{ 'isp.holdBatch.fieldRequired' | transloco }}</mat-error>
            </mat-form-field>
          </form>

          @if (preview(); as result) {
            <section class="bulk-preview">
              <div class="bulk-preview-header">
                <strong>
                  {{
                    'isp.holdBatch.previewSummary'
                      | transloco: { eligible: result.eligible, matched: result.matched }
                  }}
                </strong>
                @if (result.eligible === 0) {
                  <span class="bulk-preview-empty-note">
                    {{ 'isp.holdBatch.noEligible' | transloco }}
                  </span>
                }
              </div>

              @if (skippedEntries().length) {
                <div class="bulk-preview-skipped">
                  <span class="bulk-preview-label">
                    {{ 'isp.holdBatch.skippedReasons' | transloco }}:
                  </span>
                  <div class="bulk-preview-chips">
                    @for (entry of skippedEntries(); track entry.code) {
                      <span class="status-chip chip-warning">
                        {{ entry.label }} ({{ entry.count }})
                      </span>
                    }
                  </div>
                </div>
              }

              @if (result.sample.length) {
                <div class="bulk-preview-sample">
                  <span class="bulk-preview-label">
                    {{ 'isp.holdBatch.sampleTitle' | transloco }}
                  </span>
                  <mns-global-table [config]="sampleTable" [rows]="result.sample" />
                </div>
              }
            </section>
          }
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button
            mat-stroked-button
            type="button"
            [disabled]="previewing() || submitting()"
            (click)="dialogRef.close(false)"
          >
            {{ 'Cancel' | transloco }}
          </button>
          <button
            mat-stroked-button
            type="button"
            [disabled]="previewing() || submitting()"
            (click)="runPreview()"
          >
            <mat-icon>preview</mat-icon>
            {{ 'isp.holdBatch.preview' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <div class="save-split-action is-single-action">
            <button
              mat-flat-button
              color="primary"
              type="button"
              class="save-main-button"
              [disabled]="previewing() || submitting()"
              (click)="submit()"
            >
              <mat-icon>send</mat-icon>
              {{ 'isp.holdBatch.submitForApproval' | transloco }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    .bulk-preview {
      margin-top: 12px;
      padding: 12px 16px;
      border: 1px solid var(--mat-sys-color-outline-variant);
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .bulk-preview-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    .bulk-preview-empty-note {
      color: var(--mat-sys-color-error);
      font-size: 0.875rem;
    }
    .bulk-preview-label {
      font-size: 0.85rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .bulk-preview-skipped {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .bulk-preview-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .bulk-preview-sample {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
  `,
})
export class BulkHoldDialogComponent {
  readonly data = inject<BulkHoldDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<BulkHoldDialogComponent>);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();

  readonly isBlock = this.data.action === 'block';
  readonly reasons = HOLD_REASONS;
  readonly layers = HOLD_LAYERS;
  readonly sampleTable = SAMPLE_TABLE;

  readonly reason = signal('');
  readonly layer = signal('access');
  readonly startsAt = signal('');
  readonly endsAt = signal('');
  readonly note = signal('');
  readonly submitted = signal(false);
  readonly previewAttempted = signal(false);
  readonly previewing = signal(false);
  readonly submitting = signal(false);
  readonly preview = signal<BulkHoldPreviewResult | null>(null);

  readonly endsAtRequired = computed(() => this.isBlock && this.reason() === 'customer_request');
  readonly noteRequired = computed(() => this.isBlock && this.reason() === 'other');

  readonly reasonInvalid = computed(
    () => (this.submitted() || this.previewAttempted()) && !this.reason(),
  );
  readonly endsAtInvalid = computed(
    () => (this.submitted() || this.previewAttempted()) && this.endsAtRequired() && !this.endsAt(),
  );
  readonly noteInvalid = computed(
    () => this.submitted() && this.noteRequired() && !this.note().trim(),
  );

  readonly skippedEntries = computed(() => {
    const skipped = this.preview()?.skipped ?? {};
    return Object.entries(skipped)
      .filter(([, count]) => Number(count) > 0)
      .map(([code, count]) => ({
        code,
        count: Number(count),
        label: formatBatchResultCode(code, (key) => this.transloco.translate(key)),
      }));
  });

  setReason(value: string): void {
    this.reason.set(value);
    this.preview.set(null);
  }

  setStartsAt(event: Event): void {
    this.startsAt.set((event.target as HTMLInputElement).value);
    this.preview.set(null);
  }

  setEndsAt(event: Event): void {
    this.endsAt.set((event.target as HTMLInputElement).value);
    this.preview.set(null);
  }

  setNote(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  async runPreview(): Promise<BulkHoldPreviewResult | null> {
    if (this.previewing() || this.submitting()) return null;
    this.previewAttempted.set(true);
    if (!this.reason() || (this.endsAtRequired() && !this.endsAt())) {
      this.revealInvalid();
      return null;
    }

    const startsAtIso = this.isBlock ? localDateTimeToIso(this.startsAt()) : null;
    const endsAtIso = this.isBlock ? localDateTimeToIso(this.endsAt()) : null;
    this.previewing.set(true);
    try {
      const response = await this.data.api.post<{
        data?: { item?: Partial<BulkHoldPreviewResult> } & Partial<BulkHoldPreviewResult>;
      }>('isp/hold-batches/preview', {
        action: this.data.action,
        reason: this.reason(),
        filter: { subscriptionUUIDs: this.data.subscriptionUUIDs },
        ...(startsAtIso ? { startsAt: startsAtIso } : {}),
        ...(endsAtIso ? { endsAt: endsAtIso } : {}),
      });
      const raw = response?.data?.item ?? response?.data ?? {};
      const parsed: BulkHoldPreviewResult = {
        matched: Number(raw.matched ?? 0),
        eligible: Number(raw.eligible ?? 0),
        skipped:
          raw.skipped && typeof raw.skipped === 'object'
            ? (raw.skipped as Record<string, number>)
            : {},
        sample: Array.isArray(raw.sample) ? (raw.sample as ConfigurableCrudRecord[]) : [],
      };
      this.preview.set(parsed);
      return parsed;
    } catch {
      return null;
    } finally {
      this.previewing.set(false);
    }
  }

  async submit(): Promise<void> {
    if (this.submitting() || this.previewing()) return;
    this.submitted.set(true);
    if (
      !this.reason() ||
      (this.endsAtRequired() && !this.endsAt()) ||
      (this.noteRequired() && !this.note().trim())
    ) {
      this.revealInvalid();
      return;
    }

    const currentPreview = this.preview() ?? (await this.runPreview());
    if (!currentPreview) return;
    if (currentPreview.eligible <= 0) {
      this.snack.warning(this.transloco.translate('isp.holdBatch.noEligible'));
      return;
    }

    const note = this.note().trim();
    const startsAtIso = this.isBlock ? localDateTimeToIso(this.startsAt()) : null;
    const endsAtIso = this.isBlock ? localDateTimeToIso(this.endsAt()) : null;

    this.submitting.set(true);
    try {
      await this.data.api.post('isp/hold-batches', {
        action: this.data.action,
        reason: this.reason(),
        ...(note ? { note } : {}),
        ...(this.isBlock ? { layer: this.layer() || 'access' } : {}),
        ...(startsAtIso ? { startsAt: startsAtIso } : {}),
        ...(endsAtIso ? { endsAt: endsAtIso } : {}),
        filter: { subscriptionUUIDs: this.data.subscriptionUUIDs },
      });
      this.snack.success(this.transloco.translate('isp.holdBatch.createdPendingApproval'));
      this.dialogRef.close(true);
    } catch {
      // The API error interceptor displays the server rejection message.
    } finally {
      this.submitting.set(false);
    }
  }
}

/** Opens the bulk hold dialog; resolves to true when the batch was created and sent for approval. */
export function openBulkHoldDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: BulkHoldDialogData,
): Promise<boolean> {
  return new Promise((resolve) => {
    const binding = openCrudComponentDialog(dialog, BulkHoldDialogComponent, 'crud-form-dialog', {
      data,
      onEscape: () => binding.ref.close(false),
    });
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
