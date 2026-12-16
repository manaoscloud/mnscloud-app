import { ClipboardModule } from '@angular/cdk/clipboard';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { SnackbarService } from '../../services/snackbar.service';
import { DateTimeFormatService } from '../../services/date-time-format.service';
import { formatDateOnly } from '../date-time/date-only';
import { CrudDialogBinding, openCrudTemplateDialog } from '../dialog/crud-dialog.util';
import { MessageBlock, messageBlocks } from '../message-layout/message-layout';
import { ReportProblemButtonComponent } from '../support-report-dialog/report-problem-button';

export type DataViewerTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type DataViewerStatus = {
  label?: string;
  value: string;
  tone?: DataViewerTone;
};

export type DataViewerDetail = {
  label: string;
  value: unknown;
  kind?: 'text' | 'datetime' | 'date' | 'date-only';
  monospace?: boolean;
  translate?: boolean;
  wide?: boolean;
  /** Shows a copy button that copies the raw value. */
  copy?: boolean;
  /** Muted secondary line under the value (for example a technical slug). */
  hint?: string;
  /** Masks the value until the viewer asks to show it. */
  secret?: boolean;
};

export type DataViewerCodeBlock = {
  title?: string;
  value: unknown;
  format?: 'json' | 'text' | 'shell';
  translate?: boolean;
  copy?: boolean;
  download?: {
    filename: string;
    label?: string;
    mimeType?: string;
  };
};

export type DataViewerTableColumn = {
  key: string;
  label: string;
  monospace?: boolean;
  translate?: boolean;
  kind?: 'text' | 'datetime' | 'download';
  filenameKey?: string;
  actionLabel?: string;
};

export type DataViewerTable = {
  columns: readonly DataViewerTableColumn[];
  rows: readonly Record<string, unknown>[];
  emptyLabel?: string;
};

export type DataViewerSection = {
  title: string;
  details?: readonly DataViewerDetail[];
  table?: DataViewerTable;
  code?: DataViewerCodeBlock;
  /** Conversation text (replies, notes) shown as readable paragraphs and lists. */
  message?: unknown;
  /** Renders the section closed behind its title (for example the raw technical record). */
  collapsed?: boolean;
  /** Optional per-section action: closes the viewer, then runs `run` (for example "use this item"). */
  action?: { label: string; icon?: string; run: () => void | Promise<void> };
};

export type DataViewerDialogData = {
  title: string;
  description?: string;
  /** Transloco key of a progress message: the viewer shows only it (and Close) until replaced. */
  loading?: string;
  status?: DataViewerStatus;
  /** Extra status chips shown after `status` (for example level and state). */
  badges?: readonly DataViewerStatus[];
  /** Highlighted headline of the record (for example the IP address). */
  headline?: string;
  /** Plain-language summary: a Transloco key with its parameters. */
  summary?: { key: string; params?: Record<string, unknown> };
  details?: readonly DataViewerDetail[];
  sections?: readonly DataViewerSection[];
  closeLabel?: string;
  /** Optional primary action: closes the viewer, then runs `run`. */
  action?: { label: string; icon?: string; run: () => void | Promise<void> };
};

@Component({
  selector: 'mns-data-viewer-dialog',
  standalone: true,
  imports: [
    ReportProblemButtonComponent,
    ClipboardModule,
    NgTemplateOutlet,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
  ],
  templateUrl: './data-viewer-dialog.html',
  styleUrl: './data-viewer-dialog.scss',
})
export class DataViewerDialogComponent {
  private readonly data = inject<DataViewerDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly snack = inject(SnackbarService);
  private readonly dateTime = inject(DateTimeFormatService);

  readonly dataInput = input<DataViewerDialogData | null>(null, { alias: 'data' });

  private readonly replaced = signal<DataViewerDialogData | null>(null);

  readonly viewerData = computed(
    () => this.replaced() ?? this.dataInput() ?? this.data ?? { title: '' },
  );
  readonly titleText = computed(() => this.viewerData().title);
  readonly descriptionText = computed(() => this.viewerData().description ?? '');
  readonly loadingText = computed(() => this.viewerData().loading ?? '');
  readonly closeLabel = computed(() => this.viewerData().closeLabel ?? 'Close');
  readonly action = computed(() => this.viewerData().action ?? null);
  readonly status = computed(() => this.viewerData().status ?? null);
  readonly badges = computed(() => this.viewerData().badges ?? []);
  readonly headline = computed(() => this.viewerData().headline ?? '');
  readonly summary = computed(() => this.viewerData().summary ?? null);
  private readonly shownSecrets = signal<ReadonlySet<DataViewerDetail>>(new Set());
  readonly details = computed(() => this.visibleDetails(this.viewerData().details ?? []));
  readonly sections = computed(() =>
    (this.viewerData().sections ?? [])
      .map((section) => ({
        ...section,
        details: this.visibleDetails(section.details ?? []),
        messageBlocks: messageBlocks(section.message),
      }))
      .filter(
        (section) =>
          section.details.length || section.table || section.code || section.messageBlocks.length,
      ),
  );

  /** Replaces the shown data (for example the result after a `loading` placeholder). */
  setData(data: DataViewerDialogData): void {
    this.replaced.set(data);
  }

  runSectionAction(action: NonNullable<DataViewerSection['action']>): void {
    void action.run();
  }

  runAction(): void {
    void this.action()?.run();
  }

  messageBlockItems(block: MessageBlock): string[] {
    return block.kind === 'paragraph' ? block.lines : block.items;
  }

  statusTone(status: DataViewerStatus): DataViewerTone {
    return status.tone ?? 'neutral';
  }

  detailValue(detail: DataViewerDetail): string {
    if (this.isMasked(detail)) return '••••••••••';
    if (detail.kind === 'datetime') {
      return this.dateTime.formatDateTime(this.dateValue(detail.value)) || '-';
    }
    if (detail.kind === 'date') {
      return this.dateTime.formatDate(this.dateValue(detail.value)) || '-';
    }
    if (detail.kind === 'date-only') return formatDateOnly(detail.value, this.dateTime.locale()) || '-';
    return this.displayValue(detail.value);
  }

  isMasked(detail: DataViewerDetail): boolean {
    return detail.secret === true && !this.shownSecrets().has(detail);
  }

  toggleSecret(detail: DataViewerDetail): void {
    const shown = new Set(this.shownSecrets());
    if (shown.has(detail)) shown.delete(detail);
    else shown.add(detail);
    this.shownSecrets.set(shown);
  }

  copyValue(detail: DataViewerDetail): string {
    const value = detail.value;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }

  tableValue(value: unknown): string {
    return this.displayValue(value);
  }

  tableCellValue(row: Record<string, unknown>, column: DataViewerTableColumn): string {
    if (column.kind === 'datetime') {
      return this.dateTime.formatDateTime(this.dateValue(row[column.key])) || '-';
    }
    return this.tableValue(row[column.key]);
  }

  tableDownloadUrl(row: Record<string, unknown>, column: DataViewerTableColumn): string {
    return String(row[column.key] ?? '').trim();
  }

  tableDownloadFilename(row: Record<string, unknown>, column: DataViewerTableColumn): string {
    const value = column.filenameKey ? row[column.filenameKey] : null;
    return this.safeFilename(String(value ?? 'mnscloud-diagnostic-capture'));
  }

  codeText(block: DataViewerCodeBlock): string {
    if (block.format === 'json') return this.formatJson(block.value);
    return this.displayValue(block.value);
  }

  notifyCopied(copied: boolean): void {
    copied ? this.snack.success('Data copied.') : this.snack.error('Failed to copy data.');
  }

  downloadCode(block: DataViewerCodeBlock): void {
    if (!block.download) return;
    try {
      const blob = new Blob([this.codeText(block)], {
        type: block.download.mimeType ?? this.mimeTypeFor(block),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = this.safeFilename(block.download.filename);
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      this.snack.success('Data downloaded.');
    } catch {
      this.snack.error('Failed to download data.');
    }
  }

  private visibleDetails(details: readonly DataViewerDetail[]): DataViewerDetail[] {
    return details.filter((detail) => {
      const value = detail.value;
      return value !== null && value !== undefined && String(value) !== '';
    });
  }

  private dateValue(value: unknown): Date | string | number | null {
    if (value instanceof Date) return value;
    if (typeof value === 'string' || typeof value === 'number') return value;
    return null;
  }

  private displayValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return '-';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return this.formatJson(value);
  }

  private formatJson(value: unknown): string {
    if (value === null || value === undefined || value === '') return '-';
    try {
      return this.formatReadableJson(this.parseJsonLike(value), 0);
    } catch {
      return String(value);
    }
  }

  private parseJsonLike(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return this.normalizeLogText(value);
    try {
      return JSON.parse(trimmed);
    } catch {
      return this.normalizeLogText(value);
    }
  }

  private formatReadableJson(value: unknown, depth: number): string {
    if (value === null) return 'null';
    if (value === undefined) return '-';
    if (typeof value === 'string') return this.formatReadableString(value, depth);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return this.formatReadableArray(value, depth);
    if (typeof value === 'object') return this.formatReadableObject(value, depth);
    return JSON.stringify(String(value));
  }

  private formatReadableArray(values: unknown[], depth: number): string {
    if (!values.length) return '[]';
    const indent = this.indent(depth);
    const childIndent = this.indent(depth + 1);
    return [
      '[',
      values
        .map(
          (value) =>
            `${childIndent}${this.formatReadableJson(this.parseJsonLike(value), depth + 1)}`,
        )
        .join(',\n'),
      `${indent}]`,
    ].join('\n');
  }

  private formatReadableObject(value: object, depth: number): string {
    const entries = Object.entries(value as Record<string, unknown>);
    if (!entries.length) return '{}';
    const indent = this.indent(depth);
    const childIndent = this.indent(depth + 1);
    return [
      '{',
      entries
        .map(([key, item]) => {
          const formatted = this.formatReadableJson(this.parseJsonLike(item), depth + 1);
          return `${childIndent}${JSON.stringify(key)}: ${formatted}`;
        })
        .join(',\n'),
      `${indent}}`,
    ].join('\n');
  }

  private formatReadableString(value: string, depth: number): string {
    const normalized = this.normalizeLogText(value);
    if (!normalized.includes('\n')) return JSON.stringify(normalized);

    const indent = this.indent(depth);
    const childIndent = this.indent(depth + 1);
    const lines = normalized.split('\n').map((line) => `${childIndent}${line}`);
    return ['<<<', ...lines, `${indent}>>>`].join('\n');
  }

  private normalizeLogText(value: string): string {
    return value
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '  ');
  }

  private indent(depth: number): string {
    return '  '.repeat(depth);
  }

  private mimeTypeFor(block: DataViewerCodeBlock): string {
    if (block.format === 'json') return 'application/json;charset=utf-8';
    if (block.format === 'shell') return 'text/x-shellscript;charset=utf-8';
    return 'text/plain;charset=utf-8';
  }

  private safeFilename(filename: string): string {
    const normalized = filename
      .trim()
      .replace(/[^\w.\-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return normalized || 'mnscloud-data.txt';
  }
}

export function openDataViewerDialog(
  dialog: MatDialog,
  data: DataViewerDialogData,
): CrudDialogBinding {
  const binding = openCrudTemplateDialog(dialog, DataViewerDialogComponent, 'crud-form-dialog', {
    data,
  });
  void firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
  return binding;
}

/**
 * Opens the viewer at once with a `loading` placeholder, then shows the result of `load`. Resolves
 * true when the result is shown; false when it is null (the viewer closes, the caller explains) or
 * when the user closed the viewer first (the late result is dropped). A failed `load` closes the
 * viewer and rejects, so the caller keeps its own error message.
 */
export async function openDataViewerWhileLoading(
  dialog: MatDialog,
  placeholder: DataViewerDialogData,
  load: () => Promise<DataViewerDialogData | null>,
): Promise<boolean> {
  const binding = openDataViewerDialog(dialog, placeholder);
  let closed = false;
  void firstValueFrom(binding.ref.afterClosed()).then(() => (closed = true));

  try {
    const result = await load();
    if (closed) return false;
    if (!result) {
      binding.ref.close();
      return false;
    }
    (binding.ref.componentInstance as DataViewerDialogComponent).setData(result);
    return true;
  } catch (error) {
    binding.ref.close();
    throw error;
  }
}
