import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import {
  OfxImportResult,
  OfxPreviewDialogComponent,
  OfxPreviewResponse,
  SettlementMatchDialogComponent,
} from './reconciliation-dialogs';

export const STATEMENT_LINE_STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'unmatched', label: 'financial.reconciliation.status.unmatched' },
  { value: 'matched', label: 'financial.reconciliation.status.matched' },
  { value: 'ignored', label: 'financial.reconciliation.status.ignored' },
] as const;

@Component({
  selector: 'app-financial-reconciliation',
  standalone: true,
  imports: [
    FormsModule,
    GlobalTableComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PageShellComponent,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './reconciliation.html',
  styleUrls: ['./reconciliation.scss'],
})
export class FinancialReconciliationPage {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);
  private readonly i18n = inject(AppI18nService);

  readonly statusOptions = STATEMENT_LINE_STATUS_OPTIONS;
  readonly accounts = signal<ConfigurableCrudRecord[]>([]);
  readonly selectedAccountUUID = signal<string>('');
  readonly statusFilter = signal<string>('unmatched');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');
  readonly lines = signal<ConfigurableCrudRecord[]>([]);
  readonly loading = signal<boolean>(false);
  readonly uploading = signal<boolean>(false);

  readonly selectedAccountName = computed(() => {
    const uuid = this.selectedAccountUUID();
    const match = this.accounts().find((a) => String(a['FacUUID']) === uuid);
    return String(match?.['FacName'] ?? '');
  });

  readonly linesTableConfig = defineGlobalTable({
    key: 'financial/reconciliation/lines',
    uuidField: 'FslUUID',
    emptyLabel: 'financial.reconciliation.empty',
    statusOptions: [
      { value: 'unmatched', label: 'financial.reconciliation.status.unmatched' },
      { value: 'matched', label: 'financial.reconciliation.status.matched' },
      { value: 'ignored', label: 'financial.reconciliation.status.ignored' },
    ],
    activeValue: 'matched',
    inactiveValue: 'ignored',
    activeStatusValues: ['matched'],
    columns: [
      { id: 'postedDate', label: 'Date', field: 'FslPostedDate', kind: 'date' },
      {
        id: 'memo',
        label: 'Description',
        field: 'FslMemo',
        kind: 'identity',
        uuidField: 'FslUUID',
        value: (row) => String(row['FslMemo'] ?? row['FslFitId'] ?? '—'),
      },
      { id: 'type', label: 'Type', field: 'FslType' },
      {
        id: 'amount',
        label: 'Amount',
        field: 'FslAmount',
        kind: 'currency',
        cellClass: (row) =>
          Number(row['FslAmount'] ?? 0) >= 0
            ? 'reconciliation-amount-positive'
            : 'reconciliation-amount-negative',
      },
      { id: 'status', label: 'Status', field: 'FslStatus', kind: 'status' },
      {
        id: 'matchInfo',
        label: 'financial.reconciliation.field.match',
        field: 'MatchedTitleDescription',
        sortable: false,
        value: (row, translate) => {
          if (row['FslStatus'] === 'matched') {
            return String(row['MatchedTitleDescription'] ?? '—');
          }
          if (row['SuggestedFstUUID']) {
            const desc = String(row['SuggestedTitleDescription'] ?? '');
            return `${translate('financial.reconciliation.suggestion_prefix')}: ${desc}`;
          }
          return '—';
        },
      },
    ],
    rowActions: [
      {
        key: 'matchSuggestion',
        label: 'financial.reconciliation.action_match_suggestion',
        icon: 'done_all',
        inline: true,
        visible: (row) =>
          row['FslStatus'] === 'unmatched' && Boolean(row['SuggestedFstUUID']),
        run: (row) => void this.matchSuggested(row),
      },
      {
        key: 'matchPick',
        label: 'financial.reconciliation.action_match_with',
        icon: 'link',
        inline: true,
        visible: (row) => row['FslStatus'] === 'unmatched',
        run: (row) => void this.openMatchDialog(row),
      },
      {
        key: 'unmatch',
        label: 'financial.reconciliation.action_unmatch',
        icon: 'link_off',
        inline: true,
        visible: (row) => row['FslStatus'] === 'matched',
        run: (row) => void this.unmatchLine(row),
      },
      {
        key: 'ignore',
        label: 'financial.reconciliation.action_ignore',
        icon: 'visibility_off',
        visible: (row) => row['FslStatus'] === 'unmatched',
        run: (row) => void this.setIgnored(row, 1),
      },
      {
        key: 'restore',
        label: 'financial.reconciliation.action_restore',
        icon: 'visibility',
        visible: (row) => row['FslStatus'] === 'ignored',
        run: (row) => void this.setIgnored(row, 0),
      },
    ],
  });

  constructor() {
    void this.loadAccounts();
  }

  async loadAccounts(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
        'financial/accounts?status=1&limit=100',
      );
      const items = response.data?.items ?? [];
      this.accounts.set(items);
      if (!this.selectedAccountUUID() && items.length) {
        const preferred =
          items.find((a) => Number(a['FacIsDefault'] ?? 0) === 1) ?? items[0];
        this.selectedAccountUUID.set(String(preferred['FacUUID'] ?? ''));
        await this.loadLines();
      }
    } catch {
      this.accounts.set([]);
    }
  }

  async loadLines(): Promise<void> {
    const accountUUID = this.selectedAccountUUID();
    if (!accountUUID) {
      this.lines.set([]);
      return;
    }
    this.loading.set(true);
    try {
      const params = new URLSearchParams({ accountUUID, limit: '200' });
      if (this.statusFilter()) params.set('status', this.statusFilter());
      if (this.fromDate()) params.set('from', this.fromDate());
      if (this.toDate()) params.set('to', this.toDate());
      const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
        `financial/statement-lines?${params.toString()}`,
      );
      this.lines.set(response.data?.items ?? []);
    } catch (error) {
      this.lines.set([]);
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to load statement lines.'));
    } finally {
      this.loading.set(false);
    }
  }

  reload(): void {
    void this.loadLines();
  }

  onAccountChange(uuid: string): void {
    this.selectedAccountUUID.set(uuid);
    void this.loadLines();
  }

  onStatusChange(status: string): void {
    this.statusFilter.set(status);
    void this.loadLines();
  }

  onFromChange(from: string): void {
    this.fromDate.set(from);
    void this.loadLines();
  }

  onToChange(to: string): void {
    this.toDate.set(to);
    void this.loadLines();
  }

  async onOfxSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.previewAndImportFile(file);
  }

  async previewAndImportFile(file: File): Promise<void> {
    const accountUUID = this.selectedAccountUUID();
    if (!accountUUID || this.uploading()) return;
    this.uploading.set(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('accountUUID', accountUUID);
      const response = await this.api.post<{ data: OfxPreviewResponse }>(
        'financial/statements/preview',
        formData,
      );
      const preview = response.data;
      const result = await firstValueFrom(
        this.dialog
          .open<OfxPreviewDialogComponent, unknown, OfxImportResult | null>(
            OfxPreviewDialogComponent,
            {
              width: '840px',
              maxWidth: '95vw',
              data: {
                accountUUID,
                accountName: this.selectedAccountName(),
                file,
                preview,
              },
            },
          )
          .afterClosed(),
      );
      if (result) {
        this.snack.success(
          this.i18n.t('financial.reconciliation.import_success', {
            imported: result.FsiLineCount,
            duplicates: result.FsiDuplicateCount,
          }),
        );
        await this.loadLines();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to parse OFX file.'));
    } finally {
      this.uploading.set(false);
    }
  }

  async matchSuggested(row: ConfigurableCrudRecord): Promise<void> {
    try {
      await this.api.post(`financial/statement-lines/${row['FslUUID']}/match`, {
        settlementUUID: row['SuggestedFstUUID'],
      });
      this.snack.success(this.i18n.t('financial.reconciliation.matched'));
      await this.loadLines();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to match statement line.'));
    }
  }

  async openMatchDialog(row: ConfigurableCrudRecord): Promise<void> {
    const matched = await firstValueFrom(
      this.dialog
        .open<SettlementMatchDialogComponent, unknown, boolean>(
          SettlementMatchDialogComponent,
          {
            width: '820px',
            maxWidth: '95vw',
            data: {
              accountUUID: this.selectedAccountUUID(),
              line: row,
            },
          },
        )
        .afterClosed(),
    );
    if (matched) {
      await this.loadLines();
    }
  }

  async unmatchLine(row: ConfigurableCrudRecord): Promise<void> {
    try {
      await this.api.post(`financial/statement-lines/${row['FslUUID']}/unmatch`, {});
      this.snack.success(this.i18n.t('financial.reconciliation.unmatched'));
      await this.loadLines();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to unmatch statement line.'));
    }
  }

  async setIgnored(row: ConfigurableCrudRecord, ignored: 0 | 1): Promise<void> {
    try {
      await this.api.post(`financial/statement-lines/${row['FslUUID']}/ignore`, { ignored });
      this.snack.success(
        this.i18n.t(
          ignored === 1
            ? 'financial.reconciliation.ignored'
            : 'financial.reconciliation.restored',
        ),
      );
      await this.loadLines();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.snack.error(this.i18n.t(msg || 'Failed to update statement line.'));
    }
  }
}
