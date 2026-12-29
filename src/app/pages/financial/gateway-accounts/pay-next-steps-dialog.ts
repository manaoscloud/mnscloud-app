import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';

export interface PayNextStepsDialogData {
  generalStatus?: string | null;
  documentationStatus?: string | null;
  requestApi?: ApiService;
}

export interface PayNextStepsStatusView {
  labelKey: string;
  chipClass: string;
}

export function resolvePayNextStepsStatus(
  generalStatus: unknown,
  documentationStatus?: unknown,
): PayNextStepsStatusView {
  const general = String(generalStatus ?? '').trim().toUpperCase();
  const docs = String(documentationStatus ?? '').trim().toUpperCase();

  if (general === 'APPROVED') {
    return { labelKey: 'Approved', chipClass: 'chip-success' };
  }
  if (general === 'REJECTED') {
    return { labelKey: 'Rejected', chipClass: 'chip-danger' };
  }
  if (docs === 'PENDING' || general === 'PENDING') {
    return { labelKey: 'Documents pending', chipClass: 'chip-warning' };
  }
  if (general === 'AWAITING_APPROVAL') {
    return { labelKey: 'Pending analysis', chipClass: 'chip-queued' };
  }
  return { labelKey: 'Pending analysis', chipClass: 'chip-queued' };
}

@Component({
  selector: 'app-pay-next-steps-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    ReportProblemButtonComponent,
  ],
  styles: [
    `
      .next-steps-status {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin-bottom: 1rem;
      }

      .next-steps-status-label {
        font-weight: 500;
        color: var(--mat-sys-on-surface-variant);
      }

      .next-steps-list {
        margin: 0 0 1.25rem;
        padding-left: 1.25rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        line-height: 1.5;
      }

      .genuine-bank-box {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.875rem 1rem;
        border-radius: 10px;
        background: var(--mat-sys-surface-container);
        border: 1px solid var(--mat-sys-outline-variant);
      }

      .genuine-bank-box mat-icon {
        flex: 0 0 auto;
        color: var(--mat-sys-primary);
        margin-top: 0.125rem;
      }

      .genuine-bank-title {
        margin: 0 0 0.25rem;
        font-size: 0.9375rem;
        font-weight: 600;
      }

      .genuine-bank-text {
        margin: 0;
        font-size: 0.875rem;
        line-height: 1.45;
        color: var(--mat-sys-on-surface-variant);
      }

      .next-steps-loading {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 1rem 0;
      }
    `,
  ],
  template: `
    <div class="crud-dialog-shell pay-next-steps-dialog">
      <div class="dialog-header">
        <div class="dialog-title-group">
          <h2>{{ 'MNSCloud Pay: next steps' | transloco }}</h2>
        </div>
        <mns-report-problem-button [context]="reportContext" />
      </div>

      <div class="dialog-content">
        <div class="dialog-body">
          @if (loading()) {
            <div class="next-steps-loading">
              <mat-spinner diameter="24" />
              <span>{{ 'Loading account status...' | transloco }}</span>
            </div>
          } @else {
            <div class="next-steps-status">
              <span class="next-steps-status-label">{{ 'Account status' | transloco }}:</span>
              <span class="status-chip" [class]="statusView().chipClass">
                {{ statusView().labelKey | transloco }}
              </span>
            </div>
          }

          <ol class="next-steps-list">
            <li>
              {{
                'The bank (Asaas, our banking partner) will send an activation SMS and e-mail to your commercial phone and e-mail. Enter that code ONLY on the bank page or link it came with — never in MNSCloud, chat, phone, or e-mail.'
                  | transloco
              }}
            </li>
            <li>
              {{
                "The bank may request documents (KYC) — send them only through the bank's official link."
                  | transloco
              }}
            </li>
            <li>
              {{
                'Charges can be issued once the account is approved; payouts follow your configured payout mode to the Pix key.'
                  | transloco
              }}
            </li>
          </ol>

          <div class="genuine-bank-box" role="note">
            <mat-icon aria-hidden="true">verified_user</mat-icon>
            <div>
              <h3 class="genuine-bank-title">
                {{ 'How to recognize the genuine bank' | transloco }}
              </h3>
              <p class="genuine-bank-text">
                {{
                  'Messages come from Asaas official channels (asaas.com domain). MNSCloud and the bank never ask for codes, passwords, or your API key by phone, chat, or e-mail. If in doubt, open a support ticket in MNSCloud.'
                    | transloco
                }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="form-actions">
        <div class="primary-actions">
          <div class="save-split-action is-single-action">
            <button
              mat-flat-button
              color="primary"
              class="save-main-button"
              type="button"
              (click)="close()"
            >
              {{ 'Close' | transloco }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PayNextStepsDialogComponent {
  private readonly data = inject<PayNextStepsDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly api = this.data?.requestApi ?? inject(ApiService);
  private readonly dialogRef = inject(MatDialogRef<PayNextStepsDialogComponent, void>);

  readonly reportContext = {
    resource: 'financial/gateway-accounts/mnscloud-pay/next-steps',
    mode: 'view',
  } as const;

  readonly loading = signal(this.data?.generalStatus === undefined);
  readonly generalStatus = signal<string | null>(this.data?.generalStatus ?? null);
  readonly documentationStatus = signal<string | null>(this.data?.documentationStatus ?? null);
  readonly statusView = computed(() =>
    resolvePayNextStepsStatus(this.generalStatus(), this.documentationStatus()),
  );

  constructor() {
    if (this.data?.generalStatus === undefined) {
      void this.loadStatus();
    }
  }

  private async loadStatus(): Promise<void> {
    this.loading.set(true);
    try {
      const response = await this.api.get<{
        data?: {
          item?: {
            PtsKycGeneralStatus?: string | null;
            PtsKycDocumentationStatus?: string | null;
          } | null;
        };
      }>('financial/gateway-accounts/mnscloud-pay/subaccount');
      const item = response?.data?.item;
      this.generalStatus.set(item?.PtsKycGeneralStatus ?? null);
      this.documentationStatus.set(item?.PtsKycDocumentationStatus ?? null);
    } catch {
      this.generalStatus.set(null);
      this.documentationStatus.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  close(): void {
    this.dialogRef.close();
  }
}

export async function openPayNextStepsDialog(
  dialog: MatDialog,
  data: PayNextStepsDialogData = {},
): Promise<void> {
  const binding = openCrudComponentDialog(
    dialog,
    PayNextStepsDialogComponent,
    'crud-form-dialog',
    { data },
  );
  try {
    await firstValueFrom(binding.ref.afterClosed());
  } finally {
    binding.stop();
  }
}
