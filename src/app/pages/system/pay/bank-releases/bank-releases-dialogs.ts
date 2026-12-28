import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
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
import {
  MnsSearchSelectFieldComponent,
  MnsSearchSelectFieldOption,
} from '../../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../../shared/crud/configurable-crud/global-table';
import {
  RELEASE_ENDPOINT,
  RELEASED,
  releaseProviderOptions,
  releaseStateOptions,
} from './bank-releases-crud';

export type BankReleaseDialogData = { provider: string; state: string; checklistRef: string };
type ApiItems<T> = { data?: { items?: T[] } };

export const BANK_RELEASE_TENANTS_HELP =
  'Exceptions apply only when the bank is In homologation or Released. In development nobody sees the bank. Revoking does not affect existing gateways: they keep receiving and settling charges.';
export const BANK_RELEASE_REVOKE_HINT =
  'Revoking access keeps existing gateway accounts working; they continue receiving and settling charges.';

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
        <div class="dialog-scroll">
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
    GlobalTableComponent,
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
        <div class="dialog-scroll">
          <mns-global-table [config]="historyTable" [rows]="historyRows()" [loading]="loading()" />
        </div>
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
})
export class BankReleaseHistoryDialog {
  private readonly data = inject<BankReleaseDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly bank = providerLabel(this.data.provider);
  protected readonly events = signal<ReleaseEvent[]>([]);
  protected readonly historyTable = defineGlobalTable({
    key: 'system/pay/bank-releases/history',
    uuidField: 'id',
    emptyLabel: 'No events found.',
    columns: [
      { id: 'date', label: 'Date', field: 'createdAt', kind: 'datetime' },
      { id: 'from', label: 'Previous state', field: 'from', translateValue: true },
      { id: 'to', label: 'New state', field: 'to', translateValue: true },
      { id: 'reason', label: 'Reason', field: 'reason' },
      { id: 'actor', label: 'Actor', field: 'actor' },
    ],
  });
  protected readonly historyRows = computed(() =>
    this.events().map((event, index) => ({
      id: String(index),
      createdAt: event['createdAt'],
      from: this.label(event['fromState']),
      to: this.label(event['toState']),
      reason: event['reason'],
      actor: event['actor'],
    })),
  );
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
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MnsSearchSelectFieldComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'Tenants with access' | transloco }} — {{ bank }}</h2>
          <p>{{ tenantsHelp | transloco }}</p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        <div class="dialog-scroll">
          <div class="form-grid">
            <mns-search-select-field
              fieldClass="span-1"
              panelWidth="28rem"
              [label]="('Tenant' | transloco) + '*'"
              [options]="tenantSearchOptions()"
              [value]="tenant()"
              (valueChange)="tenant.set(toStringValue($event))"
              [invalid]="tenantInvalid()"
              [errorMessage]="'form.validation.required' | transloco"
              [translateOptions]="false"
            />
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
                #reasonInput
                matInput
                rows="2"
                [value]="reason()"
                (input)="reason.set($any($event.target).value)"
                [mnsInvalid]="reasonInvalid()"
              ></textarea>
              <mat-error>{{ 'form.validation.required' | transloco }}</mat-error>
            </mat-form-field>
          </div>
          @if (!allowed()) {
            <div class="crud-dialog-alert" role="note">
              <mat-icon aria-hidden="true">info_outline</mat-icon>
              <span>{{ revokeHint | transloco }}</span>
            </div>
          }
          <div class="primary-actions">
            <button
              mat-flat-button
              color="primary"
              type="button"
              [disabled]="saving()"
              (click)="apply()"
            >
              <mat-icon>save</mat-icon>{{ 'Apply' | transloco }}
            </button>
          </div>
          <h3>{{ 'Current exceptions' | transloco }}</h3>
          <mns-global-table [config]="accessTable" [rows]="accessRows()" [loading]="loading()" />
        </div>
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
})
export class BankReleaseTenantsDialog {
  private readonly data = inject<BankReleaseDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly billing = inject(BillingService);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly revealInvalid = injectRevealInvalidFields();
  private readonly base = `${RELEASE_ENDPOINT}/${encodeURIComponent(this.data.provider)}/tenants`;
  private readonly reasonInput = viewChild<ElementRef<HTMLTextAreaElement>>('reasonInput');

  protected readonly tenantsHelp = BANK_RELEASE_TENANTS_HELP;
  protected readonly revokeHint = BANK_RELEASE_REVOKE_HINT;
  protected readonly bank = providerLabel(this.data.provider);
  protected readonly items = signal<TenantAccess[]>([]);
  protected readonly accessTable = defineGlobalTable({
    key: 'system/pay/bank-releases/tenants',
    uuidField: 'tenantUUID',
    emptyLabel: 'No tenant exceptions.',
    columns: [
      { id: 'tenant', label: 'Tenant', field: 'tenant', kind: 'identity' },
      {
        id: 'access',
        label: 'Access',
        field: 'access',
        kind: 'status',
        translateValue: true,
        chipClass: (value) => (value === 'Allowed' ? 'status-active' : 'status-inactive'),
      },
      { id: 'reason', label: 'Reason', field: 'reason' },
    ],
    rowActions: [
      {
        key: 'edit',
        label: 'Edit',
        icon: 'edit',
        inline: true,
        run: (row) => this.editException(row),
      },
      {
        key: 'revoke',
        label: 'Revoke',
        icon: 'block',
        inline: true,
        visible: (row) => Boolean(row['allowed']),
        run: (row) => this.revokeException(row),
      },
    ],
  });
  protected readonly accessRows = computed(() =>
    this.items().map((item, index) => ({
      tenantUUID: String(item['tenantUUID'] ?? index),
      tenant: this.tenantName(item),
      allowed: Boolean(item['allowed']),
      access: item['allowed'] ? 'Allowed' : 'Revoked',
      reason: item['reason'],
    })),
  );
  protected readonly tenantOptions = signal<TenantOption[]>([]);
  protected readonly tenantSearchOptions = computed<MnsSearchSelectFieldOption[]>(() => {
    const baseOptions = this.tenantOptions().map((option) => ({
      value: option.uuid,
      label: option.label,
    }));
    const selected = this.tenant();
    if (!selected || baseOptions.some((option) => option.value === selected)) {
      return baseOptions;
    }
    const existing = this.items().find((item) => String(item['tenantUUID'] ?? '') === selected);
    return [
      { value: selected, label: existing ? this.tenantName(existing) : selected },
      ...baseOptions,
    ];
  });
  readonly tenant = signal('');
  readonly allowed = signal(true);
  readonly reason = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  private readonly submitAttempted = signal(false);
  protected readonly tenantInvalid = computed(() => this.submitAttempted() && !this.tenant());
  protected readonly reasonInvalid = computed(
    () => this.submitAttempted() && !this.reason().trim(),
  );

  protected toStringValue(value: unknown): string {
    return typeof value === 'string' ? value : String(value ?? '');
  }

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

  editException(row: Record<string, unknown>): void {
    this.tenant.set(String(row['tenantUUID'] ?? ''));
    this.allowed.set(Boolean(row['allowed']));
    this.reason.set(String(row['reason'] ?? ''));
    this.submitAttempted.set(false);
  }

  revokeException(row: Record<string, unknown>): void {
    this.tenant.set(String(row['tenantUUID'] ?? ''));
    this.allowed.set(false);
    this.reason.set('');
    this.submitAttempted.set(false);
    this.reasonInput()?.nativeElement.focus();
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
