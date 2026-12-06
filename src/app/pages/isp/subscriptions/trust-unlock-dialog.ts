import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';

export const OVERRIDE_REASON_MIN = 10;

export interface TrustUnlockPayload {
  reason: string | null;
  override?: true;
}

/** Returns true when N2 override is selected and the trimmed reason has fewer than 10 characters. */
export function isTrustUnlockReasonInvalid(reason: string, override: boolean): boolean {
  return override && reason.trim().length < OVERRIDE_REASON_MIN;
}

/** Builds the request payload for granting a trust unlock (including `override: true` when enabled). */
export function buildTrustUnlockPayload(reason: string, override: boolean): TrustUnlockPayload {
  const trimmed = reason.trim();
  return {
    reason: trimmed || null,
    ...(override ? { override: true } : {}),
  };
}

export interface TrustUnlockDialogData {
  subscriptionUUID: string;
  canOverride: boolean;
  api: ApiService;
}

/**
 * Dialog to grant a temporary trust unlock on a dunning-blocked subscription, with optional N2
 * limit override (when permitted) requiring a justification of at least 10 characters.
 */
@Component({
  selector: 'app-isp-trust-unlock-dialog',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FieldInvalidDirective,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'isp.trustUnlock.title' | transloco }}</h2>
          <p>{{ 'isp.trustUnlockDescription' | transloco }}</p>
        </div>
        <mns-report-problem-button />
      </div>

      <div class="dialog-content">
        <div class="dialog-scroll">
          <form class="form-grid" (submit)="$event.preventDefault(); submit()">
            @if (data.canOverride) {
              <div class="trust-unlock-override span-4">
                <mat-checkbox
                  [checked]="override()"
                  (change)="toggleOverride($event.checked)"
                >
                  {{ 'isp.trustUnlock.override' | transloco }}
                </mat-checkbox>
                <p class="trust-unlock-override-help">
                  {{ 'isp.trustUnlock.overrideHelp' | transloco }}
                </p>
              </div>
            }

            <mat-form-field appearance="outline" class="span-4">
              <mat-label>{{ 'isp.trustUnlock.reason' | transloco }}</mat-label>
              <textarea
                matInput
                rows="4"
                data-field-key="reason"
                [required]="override()"
                [value]="reason()"
                [mnsInvalid]="reasonInvalid()"
                (input)="updateReason($event)"
              ></textarea>
              <mns-field-help
                matIconSuffix
                [label]="'isp.trustUnlock.reason' | transloco"
                [text]="
                  (override()
                    ? 'isp.trustUnlock.reasonOverrideHelp'
                    : 'isp.trustUnlock.reasonHelp') | transloco
                "
              />
              <mat-error>{{ 'isp.trustUnlock.reasonMinLengthError' | transloco }}</mat-error>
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
              <mat-icon>lock_open</mat-icon>
              {{ 'isp.trustUnlock.confirm' | transloco }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    .trust-unlock-override {
      grid-column: 1 / -1;
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 4px;
    }
    .trust-unlock-override-help {
      margin: 0;
      padding-left: 32px;
      font-size: 0.85rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
  `,
})
export class TrustUnlockDialogComponent {
  readonly data = inject<TrustUnlockDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<TrustUnlockDialogComponent>);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();

  readonly override = signal(false);
  readonly reason = signal('');
  readonly submitted = signal(false);
  readonly saving = signal(false);

  readonly reasonInvalid = computed(
    () => this.submitted() && isTrustUnlockReasonInvalid(this.reason(), this.override()),
  );

  toggleOverride(checked: boolean): void {
    this.override.set(checked);
  }

  updateReason(event: Event): void {
    this.reason.set((event.target as HTMLTextAreaElement).value);
  }

  async submit(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    if (isTrustUnlockReasonInvalid(this.reason(), this.override())) {
      this.revealInvalid();
      return;
    }
    this.saving.set(true);
    try {
      await this.data.api.post(
        `isp/subscriptions/${this.data.subscriptionUUID}/trust-unlock`,
        buildTrustUnlockPayload(this.reason(), this.override()),
      );
      this.snack.success(this.transloco.translate('isp.trustUnlock.savedMessage'));
      this.dialogRef.close(true);
    } catch {
      // The API error interceptor displays the server rejection message.
    } finally {
      this.saving.set(false);
    }
  }
}

/** Opens the trust-unlock dialog; resolves to true when a trust unlock was granted. */
export function openTrustUnlockDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: TrustUnlockDialogData,
): Promise<boolean> {
  return new Promise((resolve) => {
    const binding = openCrudComponentDialog(dialog, TrustUnlockDialogComponent, 'crud-form-dialog', {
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
