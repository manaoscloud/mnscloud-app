import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { gedArchiveSnippetText } from '../ged/archive';
import {
  documentVersionProcessingChipClass,
  documentVersionProcessingText,
} from './documents';
import {
  canPreviewDocumentVersion,
  clampDocumentPreviewPage,
  clampDocumentPreviewTotalPages,
  computeDocumentViewerPageBounds,
  DOCUMENT_VIEWER_MAX_PAGES,
  DocumentViewerDialogComponent,
  DocumentViewerDialogData,
  documentVersionContentEndpoint,
  documentVersionPreviewEndpoint,
} from './document-viewer';

describe('document-viewer page bounds, processing badges and dialog', () => {
  const dict: Record<string, string> = {
    'documents.process.pending': 'Processando',
    'documents.process.done': 'Texto extraído',
    'documents.process.ocrNeeded': 'Sem texto (OCR pendente)',
    'documents.process.failed': 'Falhou',
    'documents.viewer.pageIndicator': 'Página {{page}} de {{total}}',
    'documents.viewer.previous': 'Anterior',
    'documents.viewer.next': 'Próxima',
    'documents.viewer.loadFailed': 'Não foi possível carregar a visualização desta página.',
    Close: 'Fechar',
    Download: 'Baixar',
  };
  const t = (key: string) => dict[key] ?? key;

  it('clamps preview total pages to 1..min(RdvPageCount, 20) and computes page bounds', () => {
    expect(DOCUMENT_VIEWER_MAX_PAGES).toBe(20);
    expect(clampDocumentPreviewTotalPages(0)).toBe(0);
    expect(clampDocumentPreviewTotalPages(-3)).toBe(0);
    expect(clampDocumentPreviewTotalPages(null)).toBe(0);
    expect(clampDocumentPreviewTotalPages(5)).toBe(5);
    expect(clampDocumentPreviewTotalPages(42)).toBe(20);

    expect(clampDocumentPreviewPage(0, 5)).toBe(1);
    expect(clampDocumentPreviewPage(3, 5)).toBe(3);
    expect(clampDocumentPreviewPage(9, 5)).toBe(5);
    expect(clampDocumentPreviewPage(25, 35)).toBe(20);

    expect(computeDocumentViewerPageBounds(1, 3)).toEqual({
      page: 1,
      totalPages: 3,
      hasPrevious: false,
      hasNext: true,
      previousPage: 1,
      nextPage: 2,
    });
    expect(computeDocumentViewerPageBounds(2, 3)).toEqual({
      page: 2,
      totalPages: 3,
      hasPrevious: true,
      hasNext: true,
      previousPage: 1,
      nextPage: 3,
    });
    expect(computeDocumentViewerPageBounds(30, 35)).toEqual({
      page: 20,
      totalPages: 20,
      hasPrevious: true,
      hasNext: false,
      previousPage: 19,
      nextPage: 20,
    });
  });

  it('enables preview only on ready versions with RdvProcessState done or ocr-needed and RdvPageCount > 0', () => {
    expect(
      canPreviewDocumentVersion({
        RdvState: 'ready',
        RdvProcessState: 'done',
        RdvPageCount: 2,
      }),
    ).toBeTrue();
    expect(
      canPreviewDocumentVersion({
        RdvState: 'ready',
        RdvProcessState: 'ocr-needed',
        RdvPageCount: 1,
      }),
    ).toBeTrue();
    expect(
      canPreviewDocumentVersion({
        RdvState: 'ready',
        RdvProcessState: 'done',
        RdvPageCount: 0,
      }),
    ).toBeFalse();
    expect(
      canPreviewDocumentVersion({
        RdvState: 'ready',
        RdvProcessState: 'pending',
        RdvPageCount: 3,
      }),
    ).toBeFalse();
    expect(
      canPreviewDocumentVersion({
        RdvState: 'ready',
        RdvProcessState: 'failed',
        RdvPageCount: 3,
      }),
    ).toBeFalse();
    expect(
      canPreviewDocumentVersion({
        RdvState: 'pending',
        RdvProcessState: 'done',
        RdvPageCount: 3,
      }),
    ).toBeFalse();
  });

  it('formats preview and content endpoints', () => {
    expect(documentVersionPreviewEndpoint('ged/dossiers/d-1/documents/doc-1/versions/v-1', 2)).toBe(
      'ged/dossiers/d-1/documents/doc-1/versions/v-1/previews/2',
    );
    expect(documentVersionContentEndpoint('ged/dossiers/d-1/documents/doc-1/versions/v-1')).toBe(
      'ged/dossiers/d-1/documents/doc-1/versions/v-1/content',
    );
  });

  it('formats processing badge labels and chip classes', () => {
    expect(documentVersionProcessingText({ RdvProcessState: 'pending' }, t)).toBe('Processando');
    expect(documentVersionProcessingChipClass({ RdvProcessState: 'pending' })).toBe('chip-running');

    expect(documentVersionProcessingText({ RdvProcessState: 'done' }, t)).toBe('Texto extraído');
    expect(documentVersionProcessingChipClass({ RdvProcessState: 'done' })).toBe('chip-success');

    expect(documentVersionProcessingText({ RdvProcessState: 'ocr-needed' }, t)).toBe(
      'Sem texto (OCR pendente)',
    );
    expect(documentVersionProcessingChipClass({ RdvProcessState: 'ocr-needed' })).toBe(
      'chip-warning',
    );

    expect(documentVersionProcessingText({ RdvProcessState: 'failed' }, t)).toBe('Falhou');
    expect(documentVersionProcessingChipClass({ RdvProcessState: 'failed' })).toBe('chip-failed');

    expect(documentVersionProcessingText({ RdvProcessState: 'skipped' }, t)).toBe('-');
    expect(documentVersionProcessingChipClass({ RdvProcessState: 'skipped' })).toBe('chip-skipped');
    expect(documentVersionProcessingText({ RdvProcessState: null }, t)).toBe('-');
  });

  it('normalizes archive text snippets as plain text', () => {
    expect(gedArchiveSnippetText({ RvtSnippet: '  Contrato   de   prestação \n de serviços  ' })).toBe(
      'Contrato de prestação de serviços',
    );
    expect(gedArchiveSnippetText({ RvtSnippet: '<b>termo</b>' })).toBe('<b>termo</b>');
    expect(gedArchiveSnippetText({})).toBe('');
  });

  it('loads page blobs, navigates between pages and revokes object URLs on destroy', async () => {
    const requestedEndpoints: string[] = [];
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 0;

    const dialogData: DocumentViewerDialogData = {
      api: {
        getBlob: async (endpoint: string) => {
          requestedEndpoints.push(endpoint);
          return new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
        },
      },
      versionEndpoint: 'registry/customers/c-1/documents/d-1/versions/v-1',
      fileName: 'contrato.pdf',
      pageCount: 25,
      createObjectURL: () => {
        const url = `blob:test-page-${++urlCounter}`;
        createdUrls.push(url);
        return url;
      },
      revokeObjectURL: (url: string) => {
        revokedUrls.push(url);
      },
    };

    await TestBed.configureTestingModule({
      imports: [
        DocumentViewerDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { pt: dict },
          translocoConfig: { availableLangs: ['pt'], defaultLang: 'pt' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DocumentViewerDialogComponent);
    const component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    expect(requestedEndpoints).toEqual([
      'registry/customers/c-1/documents/d-1/versions/v-1/previews/1',
    ]);
    expect(component.bounds().page).toBe(1);
    expect(component.bounds().totalPages).toBe(20);
    expect(component.currentUrl()).toBe('blob:test-page-1');

    await component.nextPage();
    expect(requestedEndpoints).toEqual([
      'registry/customers/c-1/documents/d-1/versions/v-1/previews/1',
      'registry/customers/c-1/documents/d-1/versions/v-1/previews/2',
    ]);
    expect(component.bounds().page).toBe(2);
    expect(component.currentUrl()).toBe('blob:test-page-2');

    await component.previousPage();
    expect(component.bounds().page).toBe(1);
    expect(component.currentUrl()).toBe('blob:test-page-1');
    expect(requestedEndpoints.length).toBe(2);

    fixture.destroy();
    expect(revokedUrls).toEqual(['blob:test-page-1', 'blob:test-page-2']);
  });
});
