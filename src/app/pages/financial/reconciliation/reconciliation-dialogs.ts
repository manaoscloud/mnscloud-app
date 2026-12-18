import { Component, Inject, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { formatFinancialCurrency } from '../shared/financial-format';

export interface OfxPreviewLine {
  fitId: string;
  postedDate: string;
  amount: number;
  memo: string | null;
  type: string | null;
}

export interface OfxPreviewResponse {
  fileName: string;
  periodFrom: string | null;
  periodTo: string | null;
  lines: OfxPreviewLine[];
  total: number;
}

export interface OfxPreviewDialogData {
  accountUUID: string;
  accountName: string;
  file: File;
  preview: OfxPreviewResponse;
}

export interface OfxImportResult {
  FsiUUID: string;
  FsiLineCount: number;
  FsiDuplicateCount: number;
  FsiPeriodFrom: string | null;
  FsiPeriodTo: string | null;
}

export interface SettlementMatchDialogData {
  accountUUID: string;
  line: ConfigurableCrudRecord;
}

const previewTableConfig = defineGlobalTable({
  key: 'financial/reconciliation/preview',
  uuidField: 'fitId',
  emptyLabel: 'financial.reconciliation.preview_empty',
  columns: [
    { id: 'postedDate', label: 'Date', field: 'postedDate', kind: 'date' },
    {
      id: 'type',
      label: 'Type',
      field: 'type',
      value: (row) => String(row['type'] ?? '—'),
    },
    {
      id: 'memo',
      label: 'Description',
      field: 'memo',
      kind: 'identity',
      value: (row) => String(row['memo'] ?? '—'),
    },
    {
      id: 'amount',
      label: 'Amount',
      field: 'amount',
      kind: 'currency',
      cellClass: (row) =>
        Number(row['amount'] ?? 0) >= 0
          ? 'reconciliation-amount-positive'
          : 'reconciliation-amount-negative',
    },
  ],
});

@Component({
  selector: 'app-ofx-preview-dialog',
  standalone: true,
  imports: [
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="dialog-header">
      <h2 mat-dialog-title>{{ 'financial.reconciliation.preview_title' | transloco }}</h2>
      <div class="header-actions"><mns-report-problem-button /></div>
    </div>
    <mat-dialog-content>
      <div class="reconciliation-preview-meta">
        <span>
          <strong>{{ 'financial.accounts.singular' | transloco }}:</strong>
          {{ data.accountName }}
        </span>
        <span>
          <strong>{{ 'financial.reconciliation.file' | transloco }}:</strong>
          {{ data.preview.fileName }}
        </span>
        <span>
          <strong>{{ 'financial.reconciliation.period' | transloco }}:</strong>
          {{ data.preview.periodFrom || '—' }} – {{ data.preview.periodTo || '—' }}
        </span>
        <span>
          <strong>{{ 'financial.reconciliation.total_lines' | transloco }}:</strong>
          {{ data.preview.total }}
        </span>
      </div>

      <mns-global-table [config]="tableConfig" [rows]="previewRows" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="importing()" (click)="dialogRef.close(null)">
        {{ 'Cancel' | transloco }}
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="importing() || !previewRows.length"
        (click)="confirmImport()"
      >
        {{ 'financial.reconciliation.confirm_import' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
})
export class OfxPreviewDialogComponent {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly i18n = inject(AppI18nService);
  readonly dialogRef = inject(MatDialogRef<OfxPreviewDialogComponent, OfxImportResult | null>);

  readonly tableConfig = previewTableConfig;
  readonly importing = signal(false);
  readonly previewRows: ConfigurableCrudRecord[];

  constructor(@Inject(MAT_DIALOG_DATA) readonly data: OfxPreviewDialogData) {
    this.previewRows = (data.preview.lines ?? []).map((line) => ({ ...line }));
  }

  async confirmImport(): Promise<void> {
    if (this.importing()) return;
    this.importing.set(true);
    try {
      const formData = new FormData();
      formData.append('file', this.data.file);
      formData.append('accountUUID', this.data.accountUUID);
      const response = await this.api.post<{ data: OfxImportResult }>(
        'financial/statements/import',
        formData,
      );
      this.dialogRef.close(response.data);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to import statement.'));
    } finally {
      this.importing.set(false);
    }
  }
}

@Component({
  selector: 'app-settlement-match-dialog',
  standalone: true,
  imports: [
    FormsModule,
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="dialog-header">
      <h2 mat-dialog-title>{{ 'financial.reconciliation.match_dialog_title' | transloco }}</h2>
      <div class="header-actions"><mns-report-problem-button /></div>
    </div>
    <mat-dialog-content>
      <div class="reconciliation-preview-meta">
        <span>
          <strong>{{ 'Date' | transloco }}:</strong>
          {{ data.line['FslPostedDate'] }}
        </span>
        <span>
          <strong>{{ 'Description' | transloco }}:</strong>
          {{ data.line['FslMemo'] || '—' }}
        </span>
        <span>
          <strong>{{ 'Amount' | transloco }}:</strong>
          {{ formatCurrency(data.line['FslAmount']) }}
        </span>
      </div>

      <mat-form-field appearance="outline" class="reconciliation-match-search">
        <mat-label>{{ 'Search' | transloco }}</mat-label>
        <input
          matInput
          [(ngModel)]="query"
          (ngModelChange)="loadSettlements()"
          [placeholder]="'financial.reconciliation.search_settlement' | transloco"
        />
      </mat-form-field>

      <mns-global-table
        [config]="tableConfig"
        [rows]="settlements()"
        [loading]="loading()"
      />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close(false)">
        {{ 'Cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
})
export class SettlementMatchDialogComponent {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly i18n = inject(AppI18nService);
  readonly dialogRef = inject(MatDialogRef<SettlementMatchDialogComponent, boolean>);

  readonly loading = signal(false);
  readonly settlements = signal<ConfigurableCrudRecord[]>([]);
  query = '';

  readonly tableConfig = defineGlobalTable({
    key: 'financial/reconciliation/settlements', // gitleaks:allow (table storage key, not a credential)
    uuidField: 'FstUUID',
    emptyLabel: 'financial.reconciliation.no_settlements',
    columns: [
      { id: 'paidAt', label: 'Paid at', field: 'FstPaidAt', kind: 'datetime' },
      {
        id: 'description',
        label: 'Description',
        field: 'TitleDescription',
        kind: 'identity',
        value: (row) => String(row['TitleDescription'] ?? row['FstNotes'] ?? row['FstID'] ?? '—'),
      },
      { id: 'amount', label: 'Amount', field: 'FstAmount', kind: 'currency' },
      { id: 'account', label: 'financial.accounts.singular', field: 'AccountName' },
    ],
    rowActions: [
      {
        key: 'select',
        label: 'financial.reconciliation.action_match',
        icon: 'check_circle',
        inline: true,
        run: (row) => void this.matchWith(row),
      },
    ],
  });

  constructor(@Inject(MAT_DIALOG_DATA) readonly data: SettlementMatchDialogData) {
    void this.loadSettlements();
  }

  formatCurrency(value: unknown): string {
    return formatFinancialCurrency(Number(value ?? 0), this.i18n.language(), 'BRL');
  }

  async loadSettlements(): Promise<void> {
    this.loading.set(true);
    try {
      const postedDate = String(this.data.line['FslPostedDate'] ?? '').slice(0, 10);
      const params = new URLSearchParams({ limit: '50' });
      if (this.data.accountUUID) params.set('accountUUID', this.data.accountUUID);
      if (postedDate) {
        const base = new Date(`${postedDate}T00:00:00Z`);
        if (!Number.isNaN(base.getTime())) {
          const from = new Date(base);
          from.setUTCDate(from.getUTCDate() - 10);
          const until = new Date(base);
          until.setUTCDate(until.getUTCDate() + 10);
          params.set('from', from.toISOString().slice(0, 10));
          params.set('until', until.toISOString().slice(0, 10));
        }
      }
      if (this.query.trim()) params.set('q', this.query.trim());
      const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
        `financial/settlements?${params.toString()}`,
      );
      this.settlements.set(response.data?.items ?? []);
    } catch {
      this.settlements.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  async matchWith(row: ConfigurableCrudRecord): Promise<void> {
    try {
      await this.api.post(`financial/statement-lines/${this.data.line['FslUUID']}/match`, {
        settlementUUID: row['FstUUID'],
      });
      this.snack.success(this.i18n.t('financial.reconciliation.matched'));
      this.dialogRef.close(true);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to match statement line.'));
    }
  }
}
