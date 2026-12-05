import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  bankDefinitions,
  bankPartnersConfig,
  type BankPartnerDefinition,
  defaultBankOptions,
  PEM_FIELDS,
  purposeOptions,
} from './bank-partners-crud';
import { readPemFileInput } from '../../../../shared/crud/configurable-crud/pem-file-input';

/** Shows the withdrawal validation URL and header token; the token is only available now. */
@Component({
  selector: 'mns-pay-withdrawal-validation-dialog',
  standalone: true,
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'Withdrawal validation URL' | transloco }}</h2>
          <p>
            {{
              'Paste the URL and the token in the Asaas panel (User menu > Integrations > Security mechanisms > withdrawal validation via webhook), then enable "Enable withdrawal authorization for Pix refunds". The token is shown only now.'
                | transloco
            }}
          </p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        <h3>{{ 'Validation URL' | transloco }}</h3>
        <pre class="secret-value" data-report-mask><code>{{ data.url }}</code></pre>
        <button mat-stroked-button type="button" [cdkCopyToClipboard]="data.url">
          <mat-icon>content_copy</mat-icon>
          {{ 'Copy URL' | transloco }}
        </button>
        <h3>{{ 'Header token' | transloco }}</h3>
        <pre class="secret-value" data-report-mask><code>{{ data.token }}</code></pre>
        <button mat-stroked-button type="button" [cdkCopyToClipboard]="data.token">
          <mat-icon>content_copy</mat-icon>
          {{ 'Copy token' | transloco }}
        </button>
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
  styles: ['.secret-value { white-space: pre-wrap; word-break: break-all; }'],
})
export class PayWithdrawalValidationDialog {
  protected readonly data = inject<{ url: string; token: string }>(MAT_DIALOG_DATA);
}

@Component({
  selector: 'app-pay-bank-partners',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SystemPayBankPartnersPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly bankOptions = signal<readonly ConfigurableCrudOption[]>(defaultBankOptions);
  /** Purposes each bank supports, from the API catalog (fallback: every purpose). */
  private readonly bankPurposes = signal<Record<string, string[]>>({});
  private readonly pemFileNames = new Map<string, string>();

  constructor() {
    super(bankPartnersConfig);
    void this.loadCatalog();
  }

  private async loadCatalog(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: BankPartnerDefinition[] } }>(
        'system/pay/bank-partners',
      );
      const items = response?.data?.items ?? [];
      if (items.length) {
        this.bankOptions.set(items.map((item) => ({ value: item.code, label: item.name })));
        this.bankPurposes.set(
          Object.fromEntries(items.map((item) => [item.code, item.purposes ?? []])),
        );
        // The API catalog decides which settings and credentials each bank's form shows.
        for (const item of items) bankDefinitions.set(item.code, item);
      }
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    if (key === 'provider') return this.bankOptions();
    if (key === 'purpose') {
      const supported = this.bankPurposes()[String(this.formValues()['provider'] ?? '')];
      return supported?.length
        ? purposeOptions.filter((option) => supported.includes(String(option.value)))
        : purposeOptions;
    }
    return [];
  }

  override startCreate(): void {
    this.pemFileNames.clear();
    super.startCreate();
  }

  override startEdit(row: ConfigurableCrudRecord): void {
    this.pemFileNames.clear();
    super.startEdit(row);
  }

  override onFileInput(key: string, event: Event): void {
    if (!(PEM_FIELDS as readonly string[]).includes(key)) {
      super.onFileInput(key, event);
      return;
    }
    readPemFileInput(event, key, this.pemFileNames, (field, value) =>
      this.setFieldValue(field, value),
    );
  }

  override fieldFileName(key: string): string {
    return this.pemFileNames.get(key) ?? super.fieldFileName(key);
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    const uuid = this.recordUUID(row);
    try {
      if (action.key === 'validate') {
        await this.api.post(`${this.config.endpoint}/${uuid}/validate`, {});
        this.snack.success(this.t('Connection validated.'));
      } else if (action.key === 'webhook') {
        await this.api.post(`${this.config.endpoint}/${uuid}/webhook`, {
          baseUrl: window.location.origin,
        });
        this.snack.success(this.t('Settlement webhook registered with the bank.'));
        this.itemsResource.reload();
      } else if (action.key === 'withdrawal-validation') {
        const confirmed = await this.confirmAction(
          this.t('Generate withdrawal validation URL'),
          this.t(
            'This replaces the previous validation URL and token. Update them in the Asaas panel afterwards, or Pix refunds will be refused.',
          ),
        );
        if (!confirmed) return;
        const response = await this.api.post<{
          data?: { url?: string; token?: string; validationUrl?: string; authToken?: string };
        }>(`${this.config.endpoint}/${uuid}/withdrawal-validation`, {
          baseUrl: window.location.origin,
        });
        const body = response?.data;
        const url = body?.url ?? body?.validationUrl ?? '';
        const token = body?.token ?? body?.authToken ?? '';
        if (!url || !token) throw new Error('Unexpected response from the server.');
        this.dialog.open(PayWithdrawalValidationDialog, {
          data: { url, token },
          panelClass: 'crud-form-dialog',
          width: '600px',
          maxWidth: '95vw',
        });
      }
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
      if (action.key === 'webhook') this.itemsResource.reload();
    }
  }
}
