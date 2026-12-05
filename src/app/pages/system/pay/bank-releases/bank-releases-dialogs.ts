import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { BillingService } from '../../../billing/shared/billing.service';
import { FieldInvalidDirective } from '../../../../shared/forms/field-invalid.directive';
import { injectRevealInvalidFields } from '../../../../shared/forms/reveal-invalid-fields';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';
import {
  RELEASE_ENDPOINT,
  RELEASED,
  releaseProviderOptions,
  releaseStateOptions,
} from './bank-releases-crud';

export type BankReleaseDialogData = { provider: string; state: string; checklistRef: string };
type ApiItems<T> = { data?: { items?: T[] } };

const errorText = (error: unknown): string => {
  const e = error as { error?: { error?: string }; message?: string };
  return e?.error?.error || e?.message || 'Request failed.';
};
const stateLabel = (value: unknown): string =>
  String(releaseStateOptions.find((o) => o.value === value)?.label ?? value ?? '');
const providerLabel = (value: string): string =>
  releaseProviderOptions.find((o) => o.value === value)?.label ?? value;

@Component({
  selector: 'mns-pay-bank-release-state-dialog',
  standalone: true,
  imports: [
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
      <header class="dialog-header">
        <div>
          <h2>{{ 'Change release state' | transloco }} — {{ bank }}</h2>
          <p>{{ 'The change is audited with the reason and the actor.' | transloco }}</p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        <div class="form-grid">
          <mat-form-field appearance="outline" class="span-1">
            <mat-label>{{ 'Release state' | transloco }}*</mat-label>
            <mat-select [value]="state()" (selectionChange)="state.set($event.value)">
              @for (option of stateOptions; track option.value) {
                <mat-option [value]="option.value">{{ option.label | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="span-1">
            <mat-label>
              {{ 'Checklist reference' | transloco }}{{ isReleased() ? '*' : '' }}
            </mat-label>
            <input
              matInput
              [value]="checklistRef()"
              (input)="checklistRef.set($any($event.target).value)"
              [mnsInvalid]="checklistInvalid()"
            />
            <mat-error>{{ 'form.validation.required' | transloco }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline" class="span-4">
            <mat-label>{{ 'Reason' | transloco }}*</mat-label>
            <textarea
              matInput
              rows="3"
              [value]="reason()"
              (input)="reason.set($any($event.target).value)"
              [mnsInvalid]="reasonInvalid()"
            ></textarea>
            <mat-error>{{ 'form.validation.required' | transloco }}</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" [disabled]="saving()" (click)="close()">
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
              (click)="save()"
            >
              <mat-icon>save</mat-icon>{{ 'Change state' | transloco }}
            </button>
          </div>
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class BankReleaseStateDialog {
  private readonly data = inject<BankReleaseDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<BankReleaseStateDialog, boolean>);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();

  protected readonly stateOptions = releaseStateOptions;
  protected readonly bank = providerLabel(this.data.provider);
  protected readonly state = signal(this.data.state);
  protected readonly checklistRef = signal(this.data.checklistRef);
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  private readonly submitAttempted = signal(false);
  protected readonly isReleased = computed(() => this.state() === RELEASED);
  protected readonly checklistInvalid = computed(
    () => this.submitAttempted() && this.isReleased() && !this.checklistRef().trim(),
  );
  protected readonly reasonInvalid = computed(
    () => this.submitAttempted() && !this.reason().trim(),
  );

  close(): void {
    this.ref.close(false);
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    const missingChecklist = this.isReleased() && !this.checklistRef().trim();
    if (!this.state() || !this.reason().trim() || missingChecklist) {
      this.submitAttempted.set(true);
      return this.revealInvalid();
    }
    this.saving.set(true);
    try {
      await this.api.put(`${RELEASE_ENDPOINT}/${encodeURIComponent(this.data.provider)}`, {
        state: this.state(),
        reason: this.reason().trim(),
        checklistRef: this.checklistRef().trim() || null,
      });
      this.snack.success(this.transloco.translate('Release state changed.'));
      this.ref.close(true);
    } catch (error) {
      this.snack.error(this.transloco.translate(errorText(error)));
    } finally {
      this.saving.set(false);
    }
  }
}

type ReleaseEvent = Record<string, unknown>;

@Component({
  selector: 'mns-pay-bank-release-history-dialog',
  standalone: true,
  imports: [
    DatePipe,
    MatButtonModule,
    MatDialogModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'History' | transloco }} — {{ bank }}</h2>
          <p>{{ 'State changes of this bank, newest first.' | transloco }}</p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        @if (loading()) {
          <p>{{ 'Loading...' | transloco }}</p>
        } @else if (!events().length) {
          <p>{{ 'No events found.' | transloco }}</p>
        } @else {
          <table class="release-table">
            <thead>
              <tr>
                <th>{{ 'Date' | transloco }}</th>
                <th>{{ 'Previous state' | transloco }}</th>
                <th>{{ 'New state' | transloco }}</th>
                <th>{{ 'Reason' | transloco }}</th>
                <th>{{ 'Actor' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (event of events(); track $index) {
                <tr>
                  <td>{{ event['createdAt'] | date: 'short' }}</td>
                  <td>{{ label(event['fromState']) | transloco }}</td>
                  <td>{{ label(event['toState']) | transloco }}</td>
                  <td>{{ event['reason'] }}</td>
                  <td>{{ event['actor'] }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
  styles: [
    '.release-table { width: 100%; border-collapse: collapse; } .release-table th, .release-table td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--mat-sys-outline-variant, #ccc); }',
  ],
})
export class BankReleaseHistoryDialog {
  private readonly data = inject<BankReleaseDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly bank = providerLabel(this.data.provider);
  protected readonly events = signal<ReleaseEvent[]>([]);
  protected readonly loading = signal(true);

  protected label(value: unknown): string {
    return value ? stateLabel(value) : '-';
  }

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const response = await this.api.get<ApiItems<ReleaseEvent>>(
        `${RELEASE_ENDPOINT}/${encodeURIComponent(this.data.provider)}/events`,
      );
      this.events.set(response?.data?.items ?? []);
    } catch (error) {
      this.snack.error(this.transloco.translate(errorText(error)));
    } finally {
      this.loading.set(false);
    }
  }
}

type TenantAccess = Record<string, unknown>;
type TenantOption = { uuid: string; label: string };

@Component({
  selector: 'mns-pay-bank-release-tenants-dialog',
  standalone: true,
  imports: [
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
      <header class="dialog-header">
        <div>
          <h2>{{ 'Tenants with access' | transloco }} — {{ bank }}</h2>
          <p>
            {{
              'Tenants allowed (or blocked) on this bank regardless of the release state.'
                | transloco
            }}
          </p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        <div class="form-grid">
          <mat-form-field appearance="outline" class="span-1">
            <mat-label>{{ 'Tenant' | transloco }}*</mat-label>
            <mat-select
              [value]="tenant()"
              (selectionChange)="tenant.set($event.value)"
              [mnsInvalid]="tenantInvalid()"
            >
              @for (option of tenantOptions(); track option.uuid) {
                <mat-option [value]="option.uuid">{{ option.label }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ 'form.validation.required' | transloco }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline" class="span-1">
            <mat-label>{{ 'Access' | transloco }}*</mat-label>
            <mat-select [value]="allowed()" (selectionChange)="allowed.set($event.value)">
              <mat-option [value]="true">{{ 'Allowed' | transloco }}</mat-option>
              <mat-option [value]="false">{{ 'Revoked' | transloco }}</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="span-4">
            <mat-label>{{ 'Reason' | transloco }}*</mat-label>
            <textarea
              matInput
              rows="2"
              [value]="reason()"
              (input)="reason.set($any($event.target).value)"
              [mnsInvalid]="reasonInvalid()"
            ></textarea>
            <mat-error>{{ 'form.validation.required' | transloco }}</mat-error>
          </mat-form-field>
        </div>
        <button
          mat-flat-button
          color="primary"
          type="button"
          [disabled]="saving()"
          (click)="apply()"
        >
          <mat-icon>save</mat-icon>{{ 'Apply' | transloco }}
        </button>
        <h3>{{ 'Current exceptions' | transloco }}</h3>
        @if (loading()) {
          <p>{{ 'Loading...' | transloco }}</p>
        } @else if (!items().length) {
          <p>{{ 'No tenant exceptions.' | transloco }}</p>
        } @else {
          <table class="release-table">
            <thead>
              <tr>
                <th>{{ 'Tenant' | transloco }}</th>
                <th>{{ 'Access' | transloco }}</th>
                <th>{{ 'Reason' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track $index) {
                <tr>
                  <td>{{ tenantName(item) }}</td>
                  <td>{{ (item['allowed'] ? 'Allowed' : 'Revoked') | transloco }}</td>
                  <td>{{ item['reason'] }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
  styles: [
    '.release-table { width: 100%; border-collapse: collapse; } .release-table th, .release-table td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--mat-sys-outline-variant, #ccc); }',
  ],
})
export class BankReleaseTenantsDialog {
  private readonly data = inject<BankReleaseDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly billing = inject(BillingService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();
  private readonly base = `${RELEASE_ENDPOINT}/${encodeURIComponent(this.data.provider)}/tenants`;

  protected readonly bank = providerLabel(this.data.provider);
  protected readonly items = signal<TenantAccess[]>([]);
  protected readonly tenantOptions = signal<TenantOption[]>([]);
  protected readonly tenant = signal('');
  protected readonly allowed = signal(true);
  protected readonly reason = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  private readonly submitAttempted = signal(false);
  protected readonly tenantInvalid = computed(() => this.submitAttempted() && !this.tenant());
  protected readonly reasonInvalid = computed(
    () => this.submitAttempted() && !this.reason().trim(),
  );

  protected tenantName(item: TenantAccess): string {
    const uuid = String(item['tenantUUID'] ?? '');
    return (
      String(item['tenantName'] ?? item['tenantEmail'] ?? '') ||
      this.tenantOptions().find((o) => o.uuid === uuid)?.label ||
      uuid
    );
  }

  constructor() {
    void this.init();
  }

  private async init(): Promise<void> {
    await Promise.all([this.load(), this.loadTenants()]);
  }

  private async loadTenants(): Promise<void> {
    try {
      const tenants = await this.billing.searchTenants('');
      this.tenantOptions.set(
        tenants.map((tenant) => ({
          uuid: tenant.EnvironmentUUID,
          label: tenant.EnvironmentName || tenant.TenantEmail || tenant.EnvironmentUUID,
        })),
      );
    } catch (error) {
      this.snack.error(this.transloco.translate(errorText(error)));
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const response = await this.api.get<ApiItems<TenantAccess>>(this.base);
      this.items.set(response?.data?.items ?? []);
    } catch (error) {
      this.snack.error(this.transloco.translate(errorText(error)));
    } finally {
      this.loading.set(false);
    }
  }

  async apply(): Promise<void> {
    if (this.saving()) return;
    if (!this.tenant() || !this.reason().trim()) {
      this.submitAttempted.set(true);
      return this.revealInvalid();
    }
    this.saving.set(true);
    try {
      await this.api.put(this.base, {
        tenantUUID: this.tenant(),
        allowed: this.allowed(),
        reason: this.reason().trim(),
      });
      this.snack.success(this.transloco.translate('Tenant access updated.'));
      this.reason.set('');
      this.submitAttempted.set(false);
      await this.load();
    } catch (error) {
      this.snack.error(this.transloco.translate(errorText(error)));
    } finally {
      this.saving.set(false);
    }
  }
}
