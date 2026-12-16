import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { SnackbarService } from '../../services/snackbar.service';
import { SystemParameterService } from '../../services/system-parameter.service';
import { AsyncOperationsService } from '../../shared/operations/async-operations.service';
import { resolveApiUrl } from '../../shared/runtime/app-runtime-config';
import { CyberVexStatementsDialog } from './cyber-security';
import {
  CyberVexBatchApproveResultDialogComponent,
  CyberVexImportDialogComponent,
  VexBatchApproveResultDialogData,
} from './vex-import-dialog';
import {
  vexErrorKey,
  vexJustificationOptions,
  vexOriginLabel,
  vexStatementForm,
  vexStatementPreviewBody,
  vexStatementsConfig,
  vexScopeValue,
} from './vex-statements';
import { formatDateOnly } from '../../shared/date-time/date-only';

const SAMPLE_OPENVEX_DOC = {
  '@context': 'https://openvex.dev/ns/v0.2.0',
  '@id': 'https://example.com/vex/doc-1',
  statements: [
    {
      vulnerability: { name: 'CVE-2024-0001' },
      status: 'not_affected',
      justification: 'component_not_present',
      impact_statement: 'Component is not installed in the base image.',
      products: ['pkg:deb/debian/openssl@3.0.11?distro=debian-12'],
    },
  ],
};

function flushPendingGets(http: HttpTestingController, urlPart: string): void {
  const pending = http.match((req) => req.method === 'GET' && req.url.includes(urlPart));
  for (const req of pending) {
    if (!req.cancelled) {
      req.flush({ data: { items: [], total: 0 } });
    }
  }
}

async function expectOneAsync(http: HttpTestingController, url: string) {
  for (let i = 0; i < 40; i++) {
    const matches = http.match(url);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) return http.expectOne(url);
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  }
  return http.expectOne(url);
}

describe('Cyber Security VEX applicability statements', () => {
  it('uses the canonical statement endpoint and lifecycle actions', () => {
    expect(vexStatementsConfig.endpoint).toBe('cyber-security/vex-statements');
    expect(vexStatementsConfig.columns.map((column) => column.id)).toEqual(
      jasmine.arrayContaining([
        'code',
        'justification',
        'validUntil',
        'findingCount',
        'origin',
        'status',
      ]),
    );
    expect(vexStatementsConfig.rowActions?.map((action) => action.key)).toEqual([
      'details',
      'approve',
      'revoke',
    ]);
    expect(vexStatementsConfig.listFilters ?? []).toEqual([]);
    expect(vexStatementsConfig.filterActions?.map((action) => action.key)).toContain('importVex');
    expect(vexStatementsConfig.bulkActions?.map((action) => action.key)).toContain(
      'approveSelected',
    );
    expect(
      vexStatementsConfig.bulkActions?.find((action) => action.key === 'approveSelected')?.max,
    ).toBe(200);
  });

  it('defines all five contract justifications and bounded evidence/validity', () => {
    expect(vexJustificationOptions.map((option) => option.value)).toEqual([
      'component_not_present',
      'vulnerable_code_not_present',
      'vulnerable_code_not_in_execute_path',
      'vulnerable_code_cannot_be_controlled_by_adversary',
      'inline_mitigations_already_exist',
    ]);
    const form = vexStatementForm();
    expect(form.fields.find((field) => field.key === 'evidence')?.minLength).toBe(20);
    expect(form.fields.find((field) => field.key === 'validUntil')?.maxTodayDays).toBe(180);
  });

  it('formats VEX date-only values without a timezone shift', () => {
    expect(formatDateOnly('2027-06-10T00:00:00Z', 'pt-BR')).toBe('10/06/2027');
    expect(formatDateOnly('2027-06-10', 'pt-BR')).toBe('10/06/2027');
    expect(vexStatementsConfig.columns.find((column) => column.id === 'validUntil')?.kind).toBe(
      'date-only',
    );
  });

  it('shows an empty package or version scope as any', () => {
    const t = (key: string) => (key === 'Any' ? 'Qualquer' : key);
    expect(vexScopeValue(null, t)).toBe('Qualquer');
    expect(vexScopeValue('', t)).toBe('Qualquer');
    expect(vexScopeValue('openssh', t)).toBe('openssh');
    const pkg = vexStatementsConfig.columns.find((column) => column.id === 'package');
    expect(pkg?.value?.({ package: null }, t, {})).toBe('Qualquer');
  });

  it('prefills the finding identity and omits empty optional scope', () => {
    expect(
      vexStatementPreviewBody({ code: 'CVE-2092-VEX-1', package: '', osId: 'debian' }),
    ).toEqual({
      code: 'CVE-2092-VEX-1',
      osId: 'debian',
      osVersionId: undefined,
      package: undefined,
      installedVersion: undefined,
      cyberAccountUUID: undefined,
    });
  });

  it('does not show approval to the creator', () => {
    const approve = vexStatementsConfig.rowActions?.find((action) => action.key === 'approve');
    expect(approve?.visible?.({ status: 'pending_approval', isCreator: true })).toBeFalse();
    expect(approve?.visible?.({ status: 'pending_approval', isCreator: false })).toBeTrue();
  });

  it('allows selecting only pending statements and maps origin and VEX error codes', () => {
    expect(vexStatementsConfig.canSelectRow?.({ status: 'pending_approval' })).toBeTrue();
    expect(vexStatementsConfig.canSelectRow?.({ status: 'active' })).toBeFalse();
    expect(vexOriginLabel(null)).toBe('cyberSecurity.vex.origin.manual');
    expect(vexOriginLabel('openvex')).toBe('cyberSecurity.vex.origin.openvex');
    expect(vexOriginLabel('csaf')).toBe('cyberSecurity.vex.origin.csaf');
    expect(vexErrorKey('vex_format_unsupported')).toBe(
      'cyberSecurity.vex.error.vex_format_unsupported',
    );
    expect(vexErrorKey('vex_document_invalid_json')).toBe(
      'cyberSecurity.vex.error.vex_document_invalid_json',
    );
    expect(vexErrorKey('vex_document_missing_id')).toBe(
      'cyberSecurity.vex.error.vex_document_missing_id',
    );
    expect(vexErrorKey('vex_document_too_complex')).toBe(
      'cyberSecurity.vex.error.vex_document_too_complex',
    );
    expect(vexErrorKey('vex_document_too_large')).toBe(
      'cyberSecurity.vex.error.vex_document_too_large',
    );
    expect(vexErrorKey('vex_too_many_items')).toBe('cyberSecurity.vex.error.vex_too_many_items');
    expect(vexErrorKey('vex_import_busy')).toBe('cyberSecurity.vex.error.vex_import_busy');
    expect(vexErrorKey({ error: { code: 'same_user' } })).toBe('cyberSecurity.vex.error.same_user');
  });
});

describe('CyberVexImportDialogComponent', () => {
  let http: HttpTestingController;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CyberVexImportDialogComponent, boolean>>;
  let snackSpy: jasmine.SpyObj<SnackbarService>;

  function setup() {
    dialogRefSpy = jasmine.createSpyObj<MatDialogRef<CyberVexImportDialogComponent, boolean>>(
      'MatDialogRef',
      ['close'],
    );
    snackSpy = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
    ]);

    TestBed.configureTestingModule({
      imports: [
        CyberVexImportDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SnackbarService, useValue: snackSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        {
          provide: SystemParameterService,
          useValue: {
            context: signal('test-context'),
            contextKey: () => 'test-context',
            resolveDefaultCurrency: () => Promise.resolve('BRL'),
            resolveDefaultTimezone: () => Promise.resolve('UTC'),
            resolveDefaultLanguage: () => Promise.resolve('en-US'),
          },
        },
        {
          provide: MAT_DIALOG_DATA,
          useFactory: () => ({ api: TestBed.inject(ApiService) }),
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CyberVexImportDialogComponent);
    fixture.detectChanges();

    const accountsReq = http.expectOne(resolveApiUrl('cyber-security/accounts?status=1'));
    expect(accountsReq.request.method).toBe('GET');
    accountsReq.flush({ data: [{ CyaUUID: 'acc-1', CyaName: 'Prod AWS' }] });

    return fixture;
  }

  afterEach(() => {
    http.verify();
  });

  it('previews pasted VEX JSON, shows counts and per-item errors, then imports and closes with true', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;

    const verbatimText = `  ${JSON.stringify(SAMPLE_OPENVEX_DOC, null, 2)}  \n`;
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = verbatimText;
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const previewPromise = component.preview();
    const previewReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/import/preview'),
    );
    expect(previewReq.request.method).toBe('POST');
    expect(previewReq.request.body.document).toBeUndefined();
    expect(previewReq.request.body.documentText).toBe(verbatimText);

    previewReq.flush({
      data: {
        format: 'openvex',
        documentId: 'https://example.com/vex/doc-1',
        sha256: 'abcdef1234567890abcdef',
        counts: { wouldCreate: 1, duplicate: 0, unmatched: 0, invalid: 1, ignored: 0 },
        items: [
          {
            code: 'CVE-2024-0001',
            package: 'openssl',
            installedVersion: '3.0.11',
            osId: 'debian',
            osVersionId: '12',
            justification: 'component_not_present',
            outcome: 'wouldCreate',
            reason: null,
          },
          {
            code: 'CVE-2024-0002',
            package: 'curl',
            installedVersion: '7.88.1',
            osId: 'debian',
            osVersionId: '12',
            justification: 'other',
            outcome: 'invalid',
            reason: 'invalid_justification',
          },
        ],
      },
    });
    await previewPromise;
    fixture.detectChanges();

    expect(component.mode()).toBe('preview');
    expect(component.canImport()).toBeTrue();
    expect(component.countChips().find((chip) => chip.key === 'wouldCreate')?.value).toBe(1);
    expect(component.countChips().find((chip) => chip.key === 'invalid')?.value).toBe(1);
    expect(component.tableRows().length).toBe(2);
    expect(component.tableRows()[1]['reason']).toBe('invalid_justification');
    expect(fixture.nativeElement.querySelector('.vex-counts-row')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mns-global-table')).toBeTruthy();

    const importPromise = component.importStatements();
    const importReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/import'),
    );
    expect(importReq.request.method).toBe('POST');
    expect(importReq.request.body.document).toBeUndefined();
    expect(importReq.request.body.documentText).toBe(verbatimText);
    importReq.flush({
      data: {
        format: 'openvex',
        documentId: 'https://example.com/vex/doc-1',
        sha256: 'abcdef1234567890abcdef',
        counts: { created: 1, duplicate: 0, unmatched: 0, invalid: 1, ignored: 0 },
        items: [
          {
            code: 'CVE-2024-0001',
            package: 'openssl',
            installedVersion: '3.0.11',
            osId: 'debian',
            osVersionId: '12',
            justification: 'component_not_present',
            outcome: 'created',
            statementUUID: 'stmt-1',
            reason: null,
          },
          {
            code: 'CVE-2024-0002',
            package: 'curl',
            installedVersion: '7.88.1',
            osId: 'debian',
            osVersionId: '12',
            justification: 'other',
            outcome: 'invalid',
            reason: 'invalid_justification',
          },
        ],
      },
    });
    await importPromise;
    fixture.detectChanges();

    expect(component.mode()).toBe('import');
    expect(component.countChips().find((chip) => chip.key === 'created')?.value).toBe(1);
    expect(snackSpy.success).toHaveBeenCalled();

    component.close();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(true);
  });

  it('shows invalid JSON error without calling HTTP and maps unsupported format errors on preview', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;

    component.rawJson.set('{bad json');
    await component.preview();
    fixture.detectChanges();
    expect(component.errorText()).toBe('cyberSecurity.vex.import.invalidJson');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'cyberSecurity.vex.import.invalidJson',
    );

    component.rawJson.set(JSON.stringify({ foo: 'bar' }));
    const previewPromise = component.preview();
    const previewReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/import/preview'),
    );
    previewReq.flush(
      { error: { code: 'vex_format_unsupported', message: 'Unsupported' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await previewPromise;
    fixture.detectChanges();

    expect(component.errorText()).toBe('cyberSecurity.vex.error.vex_format_unsupported');
  });

  it('reads uploaded file text verbatim into documentText and maps vex_import_busy on import', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    const fileText = '{\n  "@context": "https://openvex.dev/ns/v0.2.0",\n  "statements": []\n}\n';
    const file = new File([fileText], 'vendor-vex.json', { type: 'application/json' });
    const fakeInput = { files: [file] } as unknown as HTMLInputElement;

    component.onFileSelected({ target: fakeInput } as unknown as Event);
    for (let i = 0; i < 40 && !component.rawJson(); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    fixture.detectChanges();

    expect(component.fileName()).toBe('vendor-vex.json');
    expect(component.rawJson()).toBe(fileText);

    const importPromise = component.importStatements();
    const importReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/import'),
    );
    expect(importReq.request.body.documentText).toBe(fileText);
    importReq.flush(
      { error: { code: 'vex_import_busy', message: 'Busy' } },
      { status: 409, statusText: 'Conflict' },
    );
    await importPromise;
    fixture.detectChanges();

    expect(component.errorText()).toBe('cyberSecurity.vex.error.vex_import_busy');
  });
});

describe('CyberVexBatchApproveResultDialogComponent', () => {
  it('renders approved and per-item error rows with translated VEX error codes', () => {
    const dialogRefSpy = jasmine.createSpyObj<
      MatDialogRef<CyberVexBatchApproveResultDialogComponent>
    >('MatDialogRef', ['close']);
    const data: VexBatchApproveResultDialogData = {
      approvedCount: 1,
      errorCount: 1,
      items: [
        { statementUUID: 'stmt-1', code: 'CVE-2024-0001', package: 'openssl', outcome: 'approved' },
        {
          statementUUID: 'stmt-2',
          code: 'CVE-2024-0002',
          package: 'curl',
          outcome: 'error',
          reason: 'same_user',
        },
      ],
    };

    TestBed.configureTestingModule({
      imports: [
        CyberVexBatchApproveResultDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    const fixture = TestBed.createComponent(CyberVexBatchApproveResultDialogComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.rows.length).toBe(2);
    const reasonCol = component.tableConfig.columns.find((col) => col.id === 'reason');
    expect(reasonCol?.value?.(component.rows[1], (key) => key, {})).toBe(
      'cyberSecurity.vex.error.same_user',
    );
    expect(fixture.nativeElement.querySelector('mns-global-table')).toBeTruthy();
  });
});

describe('CyberVexStatementsDialog approve-batch', () => {
  let http: HttpTestingController;
  let snackSpy: jasmine.SpyObj<SnackbarService>;
  let dialogOpenSpy: jasmine.Spy;

  function setup() {
    snackSpy = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
    ]);
    const hostDialogSpy = jasmine.createSpyObj<MatDialogRef<CyberVexStatementsDialog>>(
      'MatDialogRef',
      ['close'],
    );

    TestBed.configureTestingModule({
      imports: [
        CyberVexStatementsDialog,
        TranslocoTestingModule.forRoot({
          langs: { 'pt-BR': {} },
          translocoConfig: { availableLangs: ['pt-BR'], defaultLang: 'pt-BR' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SnackbarService, useValue: snackSpy },
        { provide: MatDialogRef, useValue: hostDialogSpy },
        { provide: MAT_DIALOG_DATA, useValue: vexStatementsConfig },
        {
          provide: AuthService,
          useValue: {
            user: signal({
              uuid: 'user-1',
              permissions: ['tenant.cyber-security.vulnerabilities.accept'],
            }),
            sessionGeneration: signal(1),
            isLoggedIn: () => true,
          },
        },
        {
          provide: SystemParameterService,
          useValue: {
            context: signal('test-context'),
            contextKey: () => 'test-context',
            resolveDefaultCurrency: () => Promise.resolve('BRL'),
            resolveDefaultTimezone: () => Promise.resolve('UTC'),
            resolveDefaultLanguage: () => Promise.resolve('pt-BR'),
          },
        },
        { provide: AsyncOperationsService, useValue: { observe: () => false } },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CyberVexStatementsDialog);
    const dialog = fixture.debugElement.injector.get(MatDialog);
    dialogOpenSpy = spyOn(dialog, 'open').and.returnValue({
      afterClosed: () => of(undefined),
    } as MatDialogRef<unknown>);
    fixture.detectChanges();

    const listReqs = http.match(
      (req) => req.method === 'GET' && req.url.includes('cyber-security/vex-statements'),
    );
    expect(listReqs.length).toBeGreaterThan(0);
    for (const req of listReqs) {
      req.flush({
        data: {
          items: [
            {
              statementUUID: 'stmt-1',
              code: 'CVE-2026-123158',
              package: 'openssh',
              installedVersion: '1:9.2p1-2+deb12u10',
              validUntil: '2027-06-10T00:00:00.000Z',
              status: 'active',
            },
            {
              statementUUID: 'stmt-2',
              code: 'CVE-2024-0002',
              package: 'curl',
              status: 'pending_approval',
            },
          ],
          total: 2,
        },
      });
    }

    flushPendingGets(http, 'help/videos');

    return fixture;
  }

  afterEach(() => {
    flushPendingGets(http, 'help/videos');
    flushPendingGets(http, 'cyber-security/vex-statements');
    http.verify();
  });

  it('renders package, installed version, and VEX validity from the list response', () => {
    const fixture = setup();
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('tr.mat-mdc-row') as HTMLElement;
    expect(row).toBeTruthy();
    expect(row.querySelector('td.mat-column-package')?.textContent).toContain('openssh');
    expect(row.querySelector('td.mat-column-installedVersion')?.textContent).toContain(
      '1:9.2p1-2+deb12u10',
    );
    expect(row.querySelector('td.mat-column-validUntil')?.textContent).toContain('10/06/2027');
  });

  it('calls approve-batch and shows snackbar when all selected statements are approved', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    const approveAction = vexStatementsConfig.bulkActions!.find(
      (action) => action.key === 'approveSelected',
    )!;

    component.selectedUUIDs.set(new Set(['stmt-1', 'stmt-2']));
    const runPromise = component.runBulkAction(approveAction);

    const batchReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/approve-batch'),
    );
    expect(batchReq.request.method).toBe('POST');
    expect(batchReq.request.body).toEqual({ statementUUIDs: ['stmt-1', 'stmt-2'] });
    batchReq.flush({
      data: [
        { statementUUID: 'stmt-1', outcome: 'approved' },
        { statementUUID: 'stmt-2', outcome: 'approved' },
      ],
    });
    await runPromise;

    flushPendingGets(http, 'cyber-security/vex-statements');
    expect(component.selectedUUIDs().size).toBe(0);
    expect(snackSpy.success).toHaveBeenCalled();
    expect(dialogOpenSpy).not.toHaveBeenCalled();
  });

  it('opens CyberVexBatchApproveResultDialogComponent with enriched rows when approve-batch returns per-item errors', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    const approveAction = vexStatementsConfig.bulkActions!.find(
      (action) => action.key === 'approveSelected',
    )!;

    component.selectedUUIDs.set(new Set(['stmt-1', 'stmt-2']));
    const runPromise = component.runBulkAction(approveAction);

    const batchReq = await expectOneAsync(
      http,
      resolveApiUrl('cyber-security/vex-statements/approve-batch'),
    );
    batchReq.flush({
      data: [
        { statementUUID: 'stmt-1', outcome: 'approved' },
        { statementUUID: 'stmt-2', outcome: 'error', reason: 'same_user' },
      ],
    });
    await runPromise;

    flushPendingGets(http, 'cyber-security/vex-statements');
    expect(dialogOpenSpy).toHaveBeenCalledWith(
      CyberVexBatchApproveResultDialogComponent,
      jasmine.objectContaining({
        data: {
          approvedCount: 1,
          errorCount: 1,
          items: [
            {
              statementUUID: 'stmt-1',
              outcome: 'approved',
              code: 'CVE-2026-123158',
              package: 'openssh',
            },
            {
              statementUUID: 'stmt-2',
              outcome: 'error',
              reason: 'same_user',
              code: 'CVE-2024-0002',
              package: 'curl',
            },
          ],
        },
      }),
    );
  });
});
