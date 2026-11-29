import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { openCrudComponentDialog } from '../../shared/dialog/crud-dialog.util';
import { ReportProblemButtonComponent } from '../../shared/support-report-dialog/report-problem-button';

export const DOCUMENT_VIEWER_MAX_PAGES = 20;

export interface DocumentViewerPageBounds {
  page: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
  previousPage: number;
  nextPage: number;
}

export function clampDocumentPreviewTotalPages(
  rawPageCount: unknown,
  maxPages = DOCUMENT_VIEWER_MAX_PAGES,
): number {
  const count = Number(rawPageCount);
  if (!Number.isFinite(count) || count <= 0) return 0;
  const limit = Number.isFinite(maxPages) && maxPages > 0 ? Math.floor(maxPages) : DOCUMENT_VIEWER_MAX_PAGES;
  return Math.min(Math.floor(count), limit);
}

export function clampDocumentPreviewPage(
  page: unknown,
  rawPageCount: unknown,
  maxPages = DOCUMENT_VIEWER_MAX_PAGES,
): number {
  const total = Math.max(1, clampDocumentPreviewTotalPages(rawPageCount, maxPages));
  const requested = Number(page);
  if (!Number.isFinite(requested) || requested < 1) return 1;
  return Math.min(Math.floor(requested), total);
}

export function computeDocumentViewerPageBounds(
  page: unknown,
  rawPageCount: unknown,
  maxPages = DOCUMENT_VIEWER_MAX_PAGES,
): DocumentViewerPageBounds {
  const totalPages = clampDocumentPreviewTotalPages(rawPageCount, maxPages);
  const effectiveTotal = Math.max(1, totalPages);
  const currentPage = clampDocumentPreviewPage(page, effectiveTotal, maxPages);
  const hasPrevious = currentPage > 1;
  const hasNext = currentPage < effectiveTotal;
  return {
    page: currentPage,
    totalPages: effectiveTotal,
    hasPrevious,
    hasNext,
    previousPage: hasPrevious ? currentPage - 1 : 1,
    nextPage: hasNext ? currentPage + 1 : effectiveTotal,
  };
}

export function canPreviewDocumentVersion(row: Record<string, unknown>): boolean {
  if (row['RdvState'] !== 'ready') return false;
  const state = typeof row['RdvProcessState'] === 'string' ? row['RdvProcessState'].trim() : '';
  if (state !== 'done' && state !== 'ocr-needed') return false;
  return clampDocumentPreviewTotalPages(row['RdvPageCount']) > 0;
}

export function documentVersionPreviewEndpoint(versionEndpoint: string, page: number): string {
  return `${versionEndpoint.replace(/\/+$/, '')}/previews/${page}`;
}

export function documentVersionContentEndpoint(versionEndpoint: string): string {
  return `${versionEndpoint.replace(/\/+$/, '')}/content`;
}

export type DocumentViewerApi = Pick<ApiService, 'getBlob'>;

export type DocumentViewerDialogData = {
  api: DocumentViewerApi;
  versionEndpoint: string;
  fileName: string;
  pageCount: number;
  contentType?: string;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
};

@Component({
  selector: 'mns-document-viewer-dialog',
  standalone: true,
  imports: [
    ReportProblemButtonComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog file-preview-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ data.fileName }}</h2>
          <p>
            {{
              'documents.viewer.pageIndicator'
                | transloco: { page: bounds().page, total: bounds().totalPages }
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>

      <div class="dialog-content">
        <div class="dialog-scroll file-preview-scroll">
          @if (loading()) {
            <mat-progress-spinner mode="indeterminate" diameter="36" strokeWidth="4" />
          } @else if (loadError()) {
            <p role="alert">{{ 'documents.viewer.loadFailed' | transloco }}</p>
          } @else if (currentUrl(); as url) {
            <img
              class="file-preview-image"
              [src]="url"
              [alt]="
                data.fileName +
                ' - ' +
                ('documents.viewer.pageIndicator'
                  | transloco: { page: bounds().page, total: bounds().totalPages })
              "
            />
          }
        </div>
      </div>

      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
          <button
            mat-stroked-button
            type="button"
            class="document-viewer-prev"
            [disabled]="!bounds().hasPrevious || loading()"
            (click)="previousPage()"
          >
            <mat-icon>chevron_left</mat-icon>
            {{ 'documents.viewer.previous' | transloco }}
          </button>
          <span class="document-viewer-page-indicator" aria-live="polite">
            {{
              'documents.viewer.pageIndicator'
                | transloco: { page: bounds().page, total: bounds().totalPages }
            }}
          </span>
          <button
            mat-stroked-button
            type="button"
            class="document-viewer-next"
            [disabled]="!bounds().hasNext || loading()"
            (click)="nextPage()"
          >
            {{ 'documents.viewer.next' | transloco }}
            <mat-icon>chevron_right</mat-icon>
          </button>
        </div>
        <div class="primary-actions">
          <button
            mat-flat-button
            color="primary"
            type="button"
            class="dialog-action-primary document-viewer-download"
            [disabled]="downloading()"
            (click)="download()"
          >
            <mat-icon>download</mat-icon>
            {{ 'Download' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }

    .file-preview-dialog {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-height: 0;
    }

    .file-preview-dialog .dialog-header h2 {
      overflow-wrap: anywhere;
    }

    .file-preview-scroll {
      display: flex;
      justify-content: center;
      align-items: center;
      flex: 1 1 auto;
      min-height: 0;
      padding: 0.5rem;
    }

    .file-preview-image {
      display: block;
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: 8px;
      border: 1px solid var(--mat-sys-color-outline-variant);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    }

    .secondary-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .document-viewer-page-indicator {
      font-size: 0.875rem;
      padding: 0 0.25rem;
      white-space: nowrap;
    }
  `,
})
export class DocumentViewerDialogComponent {
  readonly data = inject<DocumentViewerDialogData>(MAT_DIALOG_DATA);
  private readonly destroyRef = inject(DestroyRef);
  private readonly createUrl = this.data.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
  private readonly revokeUrl = this.data.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));

  readonly page = signal(1);
  readonly bounds = computed(() =>
    computeDocumentViewerPageBounds(this.page(), this.data.pageCount),
  );
  readonly currentUrl = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly downloading = signal(false);

  private readonly pageUrls = new Map<number, string>();
  private readonly createdUrls = new Set<string>();
  private requestSeq = 0;
  private closed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.closed = true;
      this.revokeAllUrls();
    });
    void this.goToPage(1);
  }

  async goToPage(targetPage: number): Promise<void> {
    const nextBounds = computeDocumentViewerPageBounds(targetPage, this.data.pageCount);
    this.page.set(nextBounds.page);

    const cached = this.pageUrls.get(nextBounds.page);
    if (cached) {
      this.requestSeq += 1;
      this.currentUrl.set(cached);
      this.loading.set(false);
      this.loadError.set(false);
      return;
    }

    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.loadError.set(false);

    try {
      const blob = await this.data.api.getBlob(
        documentVersionPreviewEndpoint(this.data.versionEndpoint, nextBounds.page),
      );
      if (this.closed) return;
      let url = this.pageUrls.get(nextBounds.page);
      if (!url) {
        url = this.createUrl(blob);
        this.pageUrls.set(nextBounds.page, url);
        this.createdUrls.add(url);
      }
      if (seq !== this.requestSeq) return;
      this.currentUrl.set(url);
    } catch {
      if (this.closed || seq !== this.requestSeq) return;
      this.currentUrl.set(null);
      this.loadError.set(true);
    } finally {
      if (!this.closed && seq === this.requestSeq) {
        this.loading.set(false);
      }
    }
  }

  async previousPage(): Promise<void> {
    const current = this.bounds();
    if (!current.hasPrevious || this.loading()) return;
    await this.goToPage(current.previousPage);
  }

  async nextPage(): Promise<void> {
    const current = this.bounds();
    if (!current.hasNext || this.loading()) return;
    await this.goToPage(current.nextPage);
  }

  async download(): Promise<void> {
    if (this.downloading()) return;
    this.downloading.set(true);
    try {
      const blob = await this.data.api.getBlob(
        documentVersionContentEndpoint(this.data.versionEndpoint),
      );
      if (this.closed) return;
      const url = this.createUrl(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = this.data.fileName || 'document';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => this.revokeUrl(url), 1000);
    } catch {
      /* the API error toast already explains the failure */
    } finally {
      if (!this.closed) {
        this.downloading.set(false);
      }
    }
  }

  revokeAllUrls(): void {
    for (const url of this.createdUrls) {
      this.revokeUrl(url);
    }
    this.createdUrls.clear();
    this.pageUrls.clear();
  }
}

export async function openDocumentViewer(
  dialog: MatDialog,
  data: DocumentViewerDialogData,
): Promise<void> {
  const binding = openCrudComponentDialog(
    dialog,
    DocumentViewerDialogComponent,
    'crud-form-dialog',
    {
      data,
    },
  );
  await firstValueFrom(binding.ref.afterClosed()).finally(() => {
    binding.stop();
  });
}
