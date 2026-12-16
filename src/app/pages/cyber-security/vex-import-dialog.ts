import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../services/api.service';
import { SnackbarService } from '../../services/snackbar.service';
import {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../shared/crud/configurable-crud/global-table';
import { ReportProblemButtonComponent } from '../../shared/support-report-dialog/report-problem-button';
import { localDateOnly } from './risk-rules';
import { vexErrorKey, vexJustificationOptions } from './vex-statements';

export interface VexImportDialogData {
  api: ApiService;
}

export interface VexImportCounts {
  wouldCreate?: number;
  created?: number;
  duplicate?: number;
  unmatched?: number;
  invalid?: number;
  ignored?: number;
}

export interface VexImportItem {
  code?: string;
  package?: string;
  installedVersion?: string;
  osId?: string;
  osVersionId?: string;
  justification?: string;
  sourceProductId?: string;
  outcome?: string;
  reason?: string | null;
  statementUUID?: string | null;
}

export interface VexImportResponse {
  format?: 'openvex' | 'csaf';
  documentId?: string;
  sha256?: string;
  counts?: VexImportCounts;
  items?: VexImportItem[];
}

export interface VexBatchApproveResultItem {
  statementUUID: string;
  code?: string;
  package?: string;
  outcome: 'approved' | 'error';
  reason?: string | null;
}

export interface VexBatchApproveResultDialogData {
  items: VexBatchApproveResultItem[];
  approvedCount: number;
  errorCount: number;
}

const VEX_IMPORT_OUTCOME_OPTIONS: ConfigurableCrudOption[] = [
  { value: 'wouldCreate', label: 'cyberSecurity.vex.import.outcome.wouldCreate' },
  { value: 'created', label: 'cyberSecurity.vex.import.outcome.created' },
  { value: 'duplicate', label: 'cyberSecurity.vex.import.outcome.duplicate' },
  { value: 'unmatched', label: 'cyberSecurity.vex.import.outcome.unmatched' },
  { value: 'invalid', label: 'cyberSecurity.vex.import.outcome.invalid' },
];

const outcomeChipClass = (value: unknown): string => {
  if (value === 'wouldCreate' || value === 'created' || value === 'approved') return 'chip-success';
  if (value === 'duplicate' || value === 'unmatched') return 'chip-queued';
  return 'chip-failed';
};

const VEX_IMPORT_ITEMS_TABLE = defineGlobalTable({
  key: 'cyber-vex-import-items',
  uuidField: '_rowKey',
  emptyLabel: 'cyberSecurity.vex.import.emptyItems',
  initialPageSize: 10,
  pageSizeOptions: [10, 25, 50],
  columns: [
    { id: 'code', label: 'CVE', field: 'code', translateValue: false },
    { id: 'package', label: 'cyberSecurity.vuln.package', field: 'package', translateValue: false },
    {
      id: 'installedVersion',
      label: 'cyberSecurity.vuln.installed',
      field: 'installedVersion',
      translateValue: false,
    },
    {
      id: 'os',
      label: 'cyberSecurity.vex.import.os',
      field: 'osId',
      translateValue: false,
      value: (row) => `${row['osId'] ?? ''} ${row['osVersionId'] ?? ''}`.trim() || '-',
    },
    {
      id: 'justification',
      label: 'cyberSecurity.vex.justification.label',
      field: 'justification',
      options: vexJustificationOptions,
    },
    {
      id: 'outcome',
      label: 'Status',
      field: 'outcome',
      kind: 'status',
      options: VEX_IMPORT_OUTCOME_OPTIONS,
      chipClass: outcomeChipClass,
    },
    {
      id: 'reason',
      label: 'cyberSecurity.vex.import.reason',
      field: 'reason',
      translateValue: false,
    },
  ],
});

const BATCH_APPROVE_OUTCOME_OPTIONS: ConfigurableCrudOption[] = [
  { value: 'approved', label: 'cyberSecurity.vex.batchOutcome.approved' },
  { value: 'error', label: 'cyberSecurity.vex.batchOutcome.error' },
];

const BATCH_APPROVE_TABLE = defineGlobalTable({
  key: 'cyber-vex-batch-approve-result',
  uuidField: 'statementUUID',
  emptyLabel: 'cyberSecurity.vex.import.emptyItems',
  initialPageSize: 10,
  pageSizeOptions: [10, 25, 50],
  columns: [
    { id: 'code', label: 'CVE', field: 'code', translateValue: false },
    { id: 'package', label: 'cyberSecurity.vuln.package', field: 'package', translateValue: false },
    {
      id: 'outcome',
      label: 'Status',
      field: 'outcome',
      kind: 'status',
      options: BATCH_APPROVE_OUTCOME_OPTIONS,
      chipClass: outcomeChipClass,
    },
    {
      id: 'reason',
      label: 'cyberSecurity.vex.import.reason',
      field: 'reason',
      value: (row, t) => {
        const raw = row['reason'];
        if (!raw) return '-';
        const key = vexErrorKey(String(raw));
        return key ? t(key) : String(raw);
      },
    },
  ],
});

@Component({
  selector: 'app-cyber-vex-import-dialog',
  standalone: true,
  imports: [
    CommonModule,
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'cyberSecurity.vex.import.title' | transloco }}</h2>
          <p>{{ 'cyberSecurity.vex.import.description' | transloco }}</p>
        </div>
        <mns-report-problem-button />
      </div>
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
      <div class="dialog-content">
        <div class="dialog-scroll vex-import-body">
          <div class="vex-import-help">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span>{{ 'cyberSecurity.vex.import.help' | transloco }}</span>
          </div>

          <div class="vex-import-controls">
            <div class="vex-file-row">
              <input
                #fileInput
                type="file"
                accept=".json,application/json"
                hidden
                (change)="onFileSelected($event)"
              />
              <button
                mat-stroked-button
                type="button"
                [disabled]="loading()"
                (click)="fileInput.click()"
              >
                <mat-icon>upload_file</mat-icon>
                {{ 'cyberSecurity.vex.import.chooseFile' | transloco }}
              </button>
              @if (fileName()) {
                <span class="vex-file-name">{{ fileName() }}</span>
              }
            </div>

            <div class="vex-options-row">
              <mat-form-field appearance="outline">
                <mat-label>{{ 'cyberSecurity.vex.validUntil' | transloco }}</mat-label>
                <input
                  matInput
                  type="date"
                  [min]="minDate"
                  [max]="maxDate"
                  [value]="validUntil()"
                  (input)="onValidUntilInput($event)"
                />
                <mat-hint>{{ 'cyberSecurity.vex.validUntilHelp' | transloco }}</mat-hint>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ 'cyberSecurity.account' | transloco }}</mat-label>
                <mat-select
                  [value]="cyberAccountUUID()"
                  (selectionChange)="onAccountChange($event.value)"
                >
                  <mat-option value="">{{ 'All' | transloco }}</mat-option>
                  @for (account of accounts(); track account.uuid) {
                    <mat-option [value]="account.uuid">{{ account.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>

            <mat-form-field appearance="outline" class="vex-json-field">
              <mat-label>{{ 'cyberSecurity.vex.import.jsonLabel' | transloco }}</mat-label>
              <textarea
                matInput
                rows="6"
                [value]="rawJson()"
                [placeholder]="'cyberSecurity.vex.import.jsonPlaceholder' | transloco"
                (input)="onJsonInput($event)"
              ></textarea>
            </mat-form-field>
          </div>

          @if (errorText()) {
            <div class="vex-import-error" role="alert">{{ errorText() }}</div>
          }

          @if (result(); as res) {
            <div class="vex-result-section">
              <div class="vex-result-meta">
                @if (res.format) {
                  <span class="status-pill status-chip state-chip chip-queued">
                    {{ 'cyberSecurity.vex.origin.' + res.format | transloco }}
                  </span>
                }
                @if (res.documentId) {
                  <span class="vex-meta-item">
                    <strong>{{ 'cyberSecurity.vex.import.documentId' | transloco }}:</strong>
                    {{ res.documentId }}
                  </span>
                }
                @if (res.sha256) {
                  <span class="vex-meta-item">
                    <strong>SHA-256:</strong> {{ res.sha256.slice(0, 12) }}
                  </span>
                }
              </div>

              <div class="vex-counts-row" role="status" aria-live="polite">
                @for (chip of countChips(); track chip.key) {
                  <span class="status-pill status-chip state-chip" [ngClass]="chip.chipClass">
                    <strong>{{ chip.value }}</strong> {{ chip.label | transloco }}
                  </span>
                }
              </div>

              <mns-global-table [config]="itemsTable" [rows]="tableRows()" />
            </div>
          }
        </div>
      </div>
      <div class="form-actions">
        <button
          mat-stroked-button
          type="button"
          [disabled]="loading() || !rawJson().trim()"
          (click)="preview()"
        >
          <mat-icon>visibility</mat-icon>
          {{ 'cyberSecurity.vex.import.previewAction' | transloco }}
        </button>
        <button
          mat-flat-button
          color="primary"
          type="button"
          [disabled]="loading() || !canImport()"
          (click)="importStatements()"
        >
          <mat-icon>file_download_done</mat-icon>
          {{ 'cyberSecurity.vex.import.submitAction' | transloco }}
        </button>
        <button mat-stroked-button type="button" (click)="close()">
          {{ 'Close' | transloco }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .vex-import-body {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .vex-import-help {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--mat-sys-color-surface-container-low);
      color: var(--mat-sys-color-on-surface-variant);
      font-size: 0.9rem;
    }
    .vex-import-controls {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .vex-file-row {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .vex-file-name {
      font-size: 0.875rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .vex-options-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .vex-json-field {
      width: 100%;
    }
    .vex-import-error {
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--mat-sys-color-error-container);
      color: var(--mat-sys-color-on-error-container);
      font-size: 0.9rem;
    }
    .vex-result-section {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .vex-result-meta,
    .vex-counts-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .vex-meta-item {
      font-size: 0.85rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
  `,
})
export class CyberVexImportDialogComponent {
  private readonly data = inject<VexImportDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CyberVexImportDialogComponent, boolean>);
  private readonly transloco = inject(TranslocoService);
  private readonly snack = inject(SnackbarService);

  readonly itemsTable = VEX_IMPORT_ITEMS_TABLE;
  readonly minDate = localDateOnly(0);
  readonly maxDate = localDateOnly(180);

  readonly loading = signal(false);
  readonly fileName = signal('');
  readonly rawJson = signal('');
  readonly validUntil = signal(localDateOnly(90));
  readonly cyberAccountUUID = signal('');
  readonly accounts = signal<{ uuid: string; name: string }[]>([]);
  readonly errorText = signal('');
  readonly result = signal<VexImportResponse | null>(null);
  readonly mode = signal<'preview' | 'import' | null>(null);
  private imported = false;

  readonly tableRows = computed<ConfigurableCrudRecord[]>(() =>
    (this.result()?.items ?? []).map((item, index) => ({
      ...item,
      _rowKey: String(index),
      reason: item.reason ?? '',
    })),
  );

  readonly countChips = computed(() => {
    const counts = this.result()?.counts;
    if (!counts) return [];
    const primaryKey = this.mode() === 'import' ? 'created' : 'wouldCreate';
    const primaryValue =
      this.mode() === 'import' ? (counts.created ?? 0) : (counts.wouldCreate ?? 0);
    return [
      {
        key: primaryKey,
        label: `cyberSecurity.vex.import.count.${primaryKey}`,
        value: primaryValue,
        chipClass: 'chip-success',
      },
      {
        key: 'duplicate',
        label: 'cyberSecurity.vex.import.count.duplicate',
        value: counts.duplicate ?? 0,
        chipClass: 'chip-queued',
      },
      {
        key: 'unmatched',
        label: 'cyberSecurity.vex.import.count.unmatched',
        value: counts.unmatched ?? 0,
        chipClass: 'chip-queued',
      },
      {
        key: 'invalid',
        label: 'cyberSecurity.vex.import.count.invalid',
        value: counts.invalid ?? 0,
        chipClass: 'chip-failed',
      },
      {
        key: 'ignored',
        label: 'cyberSecurity.vex.import.count.ignored',
        value: counts.ignored ?? 0,
        chipClass: 'chip-skipped',
      },
    ];
  });

  readonly canImport = computed(() => {
    if (!this.rawJson().trim()) return false;
    if (this.mode() === 'preview') {
      return (this.result()?.counts?.wouldCreate ?? 0) > 0;
    }
    return this.mode() !== 'import';
  });

  constructor() {
    void this.loadAccounts();
  }

  private async loadAccounts(): Promise<void> {
    try {
      const response = await this.data.api.get<{ data?: ConfigurableCrudRecord[] }>(
        'cyber-security/accounts?status=1',
      );
      const list = Array.isArray(response?.data) ? response.data : [];
      this.accounts.set(
        list
          .map((item) => ({
            uuid: String(item['CyaUUID'] ?? ''),
            name: String(item['CyaName'] ?? ''),
          }))
          .filter((item) => item.uuid && item.name),
      );
    } catch {
      // Optional account list; leave empty if unavailable.
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    this.fileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      this.rawJson.set(typeof reader.result === 'string' ? reader.result : '');
      this.resetPreview();
    };
    reader.readAsText(file);
  }

  onJsonInput(event: Event): void {
    this.rawJson.set((event.target as HTMLTextAreaElement).value);
    this.resetPreview();
  }

  onValidUntilInput(event: Event): void {
    this.validUntil.set((event.target as HTMLInputElement).value);
    this.resetPreview();
  }

  onAccountChange(value: string): void {
    this.cyberAccountUUID.set(value ?? '');
    this.resetPreview();
  }

  private resetPreview(): void {
    this.errorText.set('');
    this.result.set(null);
    this.mode.set(null);
  }

  private parseDocument(): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(this.rawJson());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.errorText.set(this.transloco.translate('cyberSecurity.vex.import.invalidJson'));
        return null;
      }
      return parsed as Record<string, unknown>;
    } catch {
      this.errorText.set(this.transloco.translate('cyberSecurity.vex.import.invalidJson'));
      return null;
    }
  }

  private buildPayload(document: Record<string, unknown>): Record<string, unknown> {
    return {
      document,
      ...(this.cyberAccountUUID() ? { cyberAccountUUID: this.cyberAccountUUID() } : {}),
      ...(this.validUntil() ? { validUntil: this.validUntil() } : {}),
    };
  }

  async preview(): Promise<void> {
    const document = this.parseDocument();
    if (!document) return;
    this.loading.set(true);
    this.errorText.set('');
    try {
      const response = await this.data.api.post<{ data?: VexImportResponse }>(
        'cyber-security/vex-statements/import/preview',
        this.buildPayload(document),
        { handledErrors: true },
      );
      this.mode.set('preview');
      this.result.set(response?.data ?? {});
    } catch (error) {
      const key = vexErrorKey(error) ?? 'cyberSecurity.vex.import.previewFailed';
      this.errorText.set(this.transloco.translate(key));
    } finally {
      this.loading.set(false);
    }
  }

  async importStatements(): Promise<void> {
    const document = this.parseDocument();
    if (!document) return;
    this.loading.set(true);
    this.errorText.set('');
    try {
      const response = await this.data.api.post<{ data?: VexImportResponse }>(
        'cyber-security/vex-statements/import',
        this.buildPayload(document),
        { handledErrors: true },
      );
      const data = response?.data ?? {};
      this.mode.set('import');
      this.result.set(data);
      const created = Number(data.counts?.created ?? 0);
      if (created > 0) this.imported = true;
      this.snack.success(
        this.transloco.translate('cyberSecurity.vex.import.importedSummary', { count: created }),
      );
    } catch (error) {
      const key = vexErrorKey(error) ?? 'cyberSecurity.vex.import.importFailed';
      this.errorText.set(this.transloco.translate(key));
    } finally {
      this.loading.set(false);
    }
  }

  close(): void {
    this.dialogRef.close(this.imported);
  }
}

@Component({
  selector: 'app-cyber-vex-batch-approve-result-dialog',
  standalone: true,
  imports: [
    CommonModule,
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'cyberSecurity.vex.batchResultTitle' | transloco }}</h2>
          <p>
            {{
              'cyberSecurity.vex.batchResultSummary'
                | transloco: { approved: data.approvedCount, errors: data.errorCount }
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </div>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <mns-global-table [config]="tableConfig" [rows]="rows" />
        </div>
      </div>
      <div class="form-actions">
        <button mat-stroked-button type="button" (click)="dialogRef.close()">
          {{ 'Close' | transloco }}
        </button>
      </div>
    </div>
  `,
})
export class CyberVexBatchApproveResultDialogComponent {
  readonly data = inject<VexBatchApproveResultDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<CyberVexBatchApproveResultDialogComponent>);
  readonly tableConfig = BATCH_APPROVE_TABLE;
  readonly rows: ConfigurableCrudRecord[] = this.data.items.map((item) => ({
    ...item,
    code: item.code ?? item.statementUUID,
    package: item.package ?? '-',
    reason: item.reason ?? '',
  }));
}
