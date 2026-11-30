import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SnackbarService } from '../../services/snackbar.service';
import { openCrudComponentDialog } from '../../shared/dialog/crud-dialog.util';
import { gedRetentionErrorMessage } from '../../shared/ged/ged-retention-error';
import { ReportProblemButtonComponent } from '../../shared/support-report-dialog/report-problem-button';
import {
  gedSignatureStateText,
  gedSignerMethodKey,
  gedSignerResendable,
  gedSignerStateKey,
  gedSignerStatuses,
  type GedSignerStatus,
} from './signature-helpers';

export type GedSignatureSignersDialogData = {
  uuid: string;
  title: string;
  canResend: boolean;
};

/** Per signer status of a MNSCloud (native) signature request, with "Reenviar e-mail". */
@Component({
  selector: 'app-ged-signature-signers-dialog',
  standalone: true,
  imports: [
    DatePipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    ReportProblemButtonComponent,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'ged.signature.signersDialog.title' | transloco }}</h2>
          <p>{{ data.title }}</p>
        </div>
        <mns-report-problem-button />
      </header>

      <div class="dialog-content">
        <div class="dialog-scroll">
          @if (detail.isLoading()) {
            <mat-progress-spinner mode="indeterminate" diameter="36" strokeWidth="4" />
          } @else if (detail.error()) {
            <p role="alert">{{ 'ged.signature.signersDialog.loadFailed' | transloco }}</p>
          } @else {
            @if (detail.value(); as view) {
              <p class="signers-state">
                {{ 'Status' | transloco }}: {{ stateText(view.state) }}
              </p>
              @for (signer of view.signers; track signer.uuid) {
                <section class="signer-card">
                  <div class="signer-head">
                    <strong>{{ signer.name }}</strong>
                    <span class="signer-email">{{ signer.email }}</span>
                    <span class="signer-state">{{ stateKey(signer) | transloco }}</span>
                  </div>
                  <dl class="signer-dates">
                    @if (signer.viewedAt) {
                      <dt>{{ 'ged.signature.signerViewedAt' | transloco }}</dt>
                      <dd>{{ signer.viewedAt | date: 'short' }}</dd>
                    }
                    @if (signer.signedAt) {
                      <dt>{{ 'ged.signature.signedAt' | transloco }}</dt>
                      <dd>{{ signer.signedAt | date: 'short' }}</dd>
                    }
                    @if (signer.declinedAt) {
                      <dt>{{ 'ged.signature.signerDeclinedAt' | transloco }}</dt>
                      <dd>{{ signer.declinedAt | date: 'short' }}</dd>
                    }
                    @if (signer.declineReason) {
                      <dt>{{ 'ged.signature.signerDeclineReason' | transloco }}</dt>
                      <dd>{{ signer.declineReason }}</dd>
                    }
                    @if (signer.method) {
                      <dt>{{ 'ged.signature.signerMethod' | transloco }}</dt>
                      <dd>{{ methodKey(signer) | transloco }}</dd>
                    }
                  </dl>
                  @if (data.canResend && resendable(view.state, signer)) {
                    <button
                      mat-stroked-button
                      type="button"
                      class="signer-resend"
                      [disabled]="resending() === signer.uuid"
                      (click)="resend(signer)"
                    >
                      <mat-icon>forward_to_inbox</mat-icon>
                      {{ 'ged.signature.resend' | transloco }}
                    </button>
                  }
                </section>
              } @empty {
                <p>{{ 'ged.signature.signersDialog.empty' | transloco }}</p>
              }
            }
          }
        </div>
      </div>

      <mat-dialog-actions class="form-actions">
        <div class="primary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .signer-card {
      border: 1px solid var(--mat-sys-color-outline-variant);
      border-radius: 8px;
      padding: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .signer-head {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      align-items: baseline;
    }
    .signer-email {
      overflow-wrap: anywhere;
    }
    .signer-dates {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.25rem 1rem;
      margin: 0.5rem 0;
    }
    .signer-dates dd {
      margin: 0;
    }
  `,
})
export class GedSignatureSignersDialogComponent {
  readonly data = inject<GedSignatureSignersDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly resending = signal('');

  readonly detail = resource({
    params: () => ({ uuid: this.data.uuid }),
    loader: async ({ params }) => {
      const response = await this.api.get<{ data?: { item?: Record<string, unknown> } }>(
        `ged/signatures/${params.uuid}`,
      );
      const item = response.data?.item ?? {};
      return {
        state: String(item['GsrState'] ?? ''),
        signers: gedSignerStatuses(item['GsrSignerStatus']),
      };
    },
  });

  stateKey(signer: GedSignerStatus): string {
    return gedSignerStateKey(signer.state);
  }

  methodKey(signer: GedSignerStatus): string {
    return gedSignerMethodKey(signer.method);
  }

  stateText(state: string): string {
    return gedSignatureStateText({ GsrState: state }, (key) => this.transloco.translate(key));
  }

  resendable(state: string, signer: GedSignerStatus): boolean {
    return gedSignerResendable(state, signer);
  }

  async resend(signer: GedSignerStatus): Promise<void> {
    if (this.resending()) return;
    this.resending.set(signer.uuid);
    try {
      const response = await this.api.post<{ data?: { emailSent?: boolean } }>(
        `ged/signatures/${this.data.uuid}/signers/${signer.uuid}/resend`,
        {},
        { silent: true },
      );
      if (response?.data?.emailSent === false) {
        this.snack.warning(this.transloco.translate('ged.signature.resendNotSent'));
      } else {
        this.snack.success(this.transloco.translate('ged.signature.resent'));
      }
      this.detail.reload();
    } catch (error) {
      const key = gedRetentionErrorMessage(error) ?? 'ged.signature.error.resendFailed';
      this.snack.error(this.transloco.translate(key));
    } finally {
      this.resending.set('');
    }
  }
}

export async function openGedSignatureSigners(
  dialog: MatDialog,
  data: GedSignatureSignersDialogData,
): Promise<void> {
  const binding = openCrudComponentDialog(
    dialog,
    GedSignatureSignersDialogComponent,
    'crud-form-dialog',
    { data },
  );
  await firstValueFrom(binding.ref.afterClosed()).finally(() => {
    binding.stop();
  });
}
