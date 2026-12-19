import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ConfigurableCrudCollectionDialog } from '../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import { configurableCrudTestingModule } from '../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FINANCIAL_TITLE_AGING_OPTIONS,
  FINANCIAL_TITLE_FORM_STATUSES,
  FINANCIAL_TITLE_STATUSES,
  PAYABLE_TITLE,
  RECEIVABLE_TITLE,
  financialTitleColumns,
  financialTitleCrud,
  financialTitleFields,
  financialTitleListFilters,
  financialTitlePayload,
  receivableRemindersConfig,
} from './financial-titles';
import { settlementsCollection } from './settlements';
import { FinancialPayablesPage } from './payables/payables';
import { FinancialReceivablesPage } from './receivables/receivables';
import { FinancialPayStatementPage } from './mnscloud-pay/pay-statement';

async function setupTitlePage<T>(
  pageType: Type<T>,
  queryParams: Record<string, string> = {},
  data: { items: unknown[]; total: number } = { items: [], total: 0 },
) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
  api.get.and.resolveTo({ data });

  await TestBed.configureTestingModule(
    configurableCrudTestingModule({
      page: pageType,
      api,
      snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    }),
  ).compileComponents();

  const fixture = TestBed.createComponent(pageType);
  fixture.detectChanges();
  await fixture.whenStable();

  return { fixture, page: fixture.componentInstance, api };
}

function getListCalls(api: jasmine.SpyObj<ApiService>, endpointPrefix: string): string[] {
  return api.get.calls
    .allArgs()
    .map(([url]) => String(url))
    .filter((url) => url.startsWith(endpointPrefix));
}

async function expectDeepLinkLoad<T extends FinancialReceivablesPage | FinancialPayablesPage>(opts: {
  pageType: Type<T>;
  endpointPrefix: string;
  queryParams: Record<string, string>;
  expectedStatus: string;
  expectedFilters: Record<string, string>;
  expectedUrlParts: string[];
}) {
  const { page, api } = await setupTitlePage(opts.pageType, opts.queryParams);

  expect(page.status()).toBe(opts.expectedStatus);
  expect(page.listFilterValues()).toEqual(opts.expectedFilters);

  const listCalls = getListCalls(api, opts.endpointPrefix);
  expect(listCalls.length).toBeGreaterThan(0);
  const lastUrl = listCalls[listCalls.length - 1];
  for (const part of opts.expectedUrlParts) {
    expect(lastUrl).toContain(part);
  }
}

describe('Financial titles status, filters and deep links', () => {
  it('keeps derived statuses in list options and restricts form status to open/canceled', () => {
    expect(FINANCIAL_TITLE_STATUSES.map((o) => o.value)).toEqual([
      'open',
      'partial',
      'paid',
      'overdue',
      'canceled',
    ]);
    expect(FINANCIAL_TITLE_FORM_STATUSES.map((o) => o.value)).toEqual(['open', 'canceled']);
    expect(FINANCIAL_TITLE_AGING_OPTIONS.map((o) => o.value)).toEqual([
      '1-15',
      '16-30',
      '31-60',
      '61-90',
      '90+',
    ]);

    const statusField = financialTitleFields(RECEIVABLE_TITLE).find((f) => f.key === 'status');
    expect(statusField?.options?.map((o) => o.value)).toEqual(['open', 'canceled']);
  });

  it('includes Days overdue column (hidden when 0) and keeps Open balance', () => {
    const cols = financialTitleColumns(PAYABLE_TITLE);
    const daysCol = cols.find((c) => c.id === 'daysOverdue');
    const openCol = cols.find((c) => c.id === 'open');
    expect(openCol?.field).toBe('OpenAmount');
    expect(daysCol?.field).toBe('DaysOverdue');
    expect(daysCol?.visibleWhen?.({ DaysOverdue: 0 })).toBeFalse();
    expect(daysCol?.visibleWhen?.({ DaysOverdue: null })).toBeFalse();
    expect(daysCol?.visibleWhen?.({ DaysOverdue: 12 })).toBeTrue();
  });

  it('applies receivables deep-link query params on load', async () => {
    await expectDeepLinkLoad({
      pageType: FinancialReceivablesPage,
      endpointPrefix: 'financial/receivables?',
      queryParams: {
        status: 'overdue',
        dueFrom: '2026-01-01',
        dueTo: '2026-01-31',
        aging: '16-30',
        customerUUID: 'cust-123',
      },
      expectedStatus: 'overdue',
      expectedFilters: {
        dueFrom: '2026-01-01',
        dueTo: '2026-01-31',
        aging: '16-30',
        customerUUID: 'cust-123',
      },
      expectedUrlParts: [
        'limit=5',
        'offset=0',
        'status=overdue',
        'dueFrom=2026-01-01',
        'dueTo=2026-01-31',
        'aging=16-30',
        'customerUUID=cust-123',
      ],
    });
  });

  it('uses server-side pagination with 5-row default page size and keeps filters/search working', async () => {
    const { fixture, page, api } = await setupTitlePage(
      FinancialReceivablesPage,
      {},
      {
        items: [{ FinReceivableUUID: 'r-1', Description: 'Invoice 1', Status: 'open' }],
        total: 230,
      },
    );

    expect(page.serverSidePagination()).toBeTrue();
    expect(page.pageSize()).toBe(5);
    expect(page.paginatorLength()).toBe(230);

    page.setPage({ pageIndex: 2, pageSize: 10, length: 230 });
    fixture.detectChanges();
    await fixture.whenStable();

    page.onStatusFilterChange('partial');
    page.search.set('acme');
    page.applySearchFilters();
    fixture.detectChanges();
    await fixture.whenStable();

    const listCalls = getListCalls(api, 'financial/receivables?');
    expect(listCalls[0]).toContain('limit=5');
    expect(listCalls[0]).toContain('offset=0');
    expect(listCalls.some((url) => url.includes('limit=10') && url.includes('offset=20'))).toBeTrue();
    const lastUrl = listCalls[listCalls.length - 1];
    expect(lastUrl).toContain('limit=10');
    expect(lastUrl).toContain('offset=0');
    expect(lastUrl).toContain('status=partial');
    expect(lastUrl).toContain('search=acme');
  });

  it('applies payables deep-link query params on load', async () => {
    await expectDeepLinkLoad({
      pageType: FinancialPayablesPage,
      endpointPrefix: 'financial/payables?',
      queryParams: {
        status: 'partial',
        dueFrom: '2026-02-01',
        aging: '90+',
        supplierUUID: 'supp-456',
      },
      expectedStatus: 'partial',
      expectedFilters: {
        dueFrom: '2026-02-01',
        aging: '90+',
        supplierUUID: 'supp-456',
      },
      expectedUrlParts: [
        'status=partial',
        'dueFrom=2026-02-01',
        'aging=90%2B',
        'supplierUUID=supp-456',
      ],
    });
  });

  it('filters category options by kind (income for receivables, expense for payables)', () => {
    const recCat = financialTitleFields(RECEIVABLE_TITLE).find((f) => f.key === 'categoryUUID');
    const payCat = financialTitleFields(PAYABLE_TITLE).find((f) => f.key === 'categoryUUID');
    expect(recCat?.remoteLookup?.endpoint).toContain('kind=income');
    expect(payCat?.remoteLookup?.endpoint).toContain('kind=expense');

    const recFields = financialTitleFields(RECEIVABLE_TITLE).map((f) => f.key);
    expect(recFields).toContain('costCenterUUID');
    expect(recFields).toContain('companyUUID');
    expect(recFields).toContain('competenceDate');

    const cols = financialTitleColumns(RECEIVABLE_TITLE).map((c) => c.id);
    expect(cols).toContain('category');
    expect(cols).toContain('competenceDate');

    const filters = financialTitleListFilters(PAYABLE_TITLE).map((f) => f.key);
    expect(filters).toContain('categoryUUID');
    expect(filters).toContain('costCenterUUID');
    expect(filters).toContain('companyUUID');

    const payload = financialTitlePayload({
      amount: '150.5',
      categoryUUID: 'cat-1',
      costCenterUUID: '',
      companyUUID: 'comp-1',
      competenceDate: '2026-12-01',
    });
    expect(payload['categoryUUID']).toBe('cat-1');
    expect(payload['costCenterUUID']).toBeNull();
    expect(payload['companyUUID']).toBe('comp-1');
    expect(payload['competenceDate']).toBe('2026-12-01');
  });

  it('includes interest, fine and discount extras in settlement dialog and payload', () => {
    const config = settlementsCollection('receivable', 'FinReceivableUUID')({
      FinReceivableUUID: 'rec-1',
      OpenAmount: 100,
    });
    const fieldKeys = config.fields.map((f) => f.key);
    expect(fieldKeys).toContain('interestAmount');
    expect(fieldKeys).toContain('fineAmount');
    expect(fieldKeys).toContain('discountAmount');

    const body = config.payload?.(
      {
        amount: 100,
        interestAmount: 5,
        fineAmount: 2,
        discountAmount: 1,
        paidAt: '',
        payMethodUUID: '',
        externalReference: '',
        notes: '',
      },
      false,
    );
    expect(body?.['interestAmount']).toBe(5);
    expect(body?.['fineAmount']).toBe(2);
    expect(body?.['discountAmount']).toBe(1);
  });

  it('adds a read-only Reminders tab only for receivables with all history columns', () => {
    const receivableCrud = financialTitleCrud(RECEIVABLE_TITLE) as {
      relatedCollections?: Array<{ key: string; endpoint: (id: string) => string }>;
    };
    const payableCrud = financialTitleCrud(PAYABLE_TITLE) as {
      relatedCollections?: unknown[];
    };

    expect(payableCrud.relatedCollections).toBeUndefined();
    expect(receivableCrud.relatedCollections?.length).toBe(1);
    const reminders = receivableCrud.relatedCollections![0];
    expect(reminders.key).toBe('reminders');
    expect(reminders.endpoint('rec-42')).toBe('financial/receivables/rec-42/reminders');

    const cfg = receivableRemindersConfig('rec-42');
    expect(cfg.readOnly).toBeTrue();
    expect(cfg.endpoint).toBe('financial/receivables/rec-42/reminders');
    expect(cfg.uuidField).toBe('FrlUUID');
    expect(cfg.columns.map((c) => c.id)).toEqual([
      'step',
      'episode',
      'charge',
      'status',
      'attempts',
      'error',
      'sentAt',
    ]);
    expect(cfg.columns.map((c) => c.field)).toEqual([
      'FrsOffsetDays',
      'FrlEpisodeDate',
      'FinPayChargeFpcUUID',
      'FrlStatus',
      'FrlAttempts',
      'FrlError',
      'FrlSentAt',
    ]);
  });

  it('enables audited list exports excluding document, e-mail and bank columns', async () => {
    const recCrud = financialTitleCrud(RECEIVABLE_TITLE);
    expect(recCrud.listExport).toBeTrue();
    expect(recCrud.listExportExcludeColumns).toContain('CustomerDocument');
    expect(recCrud.listExportExcludeColumns).toContain('CustomerEmail');
    expect(recCrud.listExportExcludeColumns).toContain('PayerBankData');

    const settlements = settlementsCollection('receivable', 'FinReceivableUUID')({
      FinReceivableUUID: 'rec-1',
      OpenAmount: 100,
    });
    expect(settlements.listExport).toBeTrue();
    expect(settlements.listExportInDialog).toBeTrue();
    expect(settlements.listExportExcludeColumns).toContain('PayerBankData');

    const { page, api } = await setupTitlePage(FinancialReceivablesPage, {}, {
      items: [
        {
          FinReceivableUUID: 'rec-1',
          Description: 'Monthly fee',
          CustomerName: 'Acme',
          CustomerDocument: '12345678900',
          CustomerEmail: 'acme@example.com',
          Amount: 100,
          OpenAmount: 100,
          Status: 'open',
        },
      ],
      total: 1,
    });
    api.post.and.resolveTo({});
    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL');
    const anchor = document.createElement('a');
    spyOn(anchor, 'click');
    const origCreate = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake(((tag: string) =>
      tag === 'a' ? anchor : origCreate(tag)) as typeof document.createElement);

    await page.exportCsv();

    expect(api.post).toHaveBeenCalledWith(
      'financial/exports/audit',
      jasmine.objectContaining({
        resource: 'receivables',
        format: 'csv',
        rows: 1,
        capped: false,
      }),
      { silent: true },
    );
    expect(anchor.click).toHaveBeenCalled();

    TestBed.resetTestingModule();
    const statement = await setupTitlePage(FinancialPayStatementPage);
    expect(statement.page.listExportEnabled()).toBeTrue();
  });

  it('renders settlements export controls inside the collection dialog and audits exports', async () => {
    const settlements = settlementsCollection('receivable', 'FinReceivableUUID')({
      FinReceivableUUID: 'rec-1',
      OpenAmount: 100,
    });
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({
      data: {
        items: [
          {
            FstUUID: 'fst-1',
            FstID: '1',
            FstPaidAt: '2026-12-01T10:00:00Z',
            FstAmount: 50,
            PayMethodName: 'PIX',
            AccountName: 'Main',
            FstOrigin: 'manual',
            FstExternalReference: 'REF-1',
          },
        ],
        total: 1,
      },
    });
    api.post.and.resolveTo({});

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: ConfigurableCrudCollectionDialog,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [
          {
            provide: MAT_DIALOG_DATA,
            useValue: { ...settlements, collectionDialog: true, formOnly: false },
          },
          { provide: MatDialogRef, useValue: jasmine.createSpyObj('MatDialogRef', ['close']) },
        ],
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(ConfigurableCrudCollectionDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.listExportEnabled()).toBeTrue();
    expect(element.querySelector('.dialog-header [aria-label="Export CSV"]')).not.toBeNull();
    expect(element.querySelector('.dialog-header [aria-label="Print"]')).not.toBeNull();

    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL');
    const anchor = document.createElement('a');
    spyOn(anchor, 'click');
    const origCreate = document.createElement.bind(document);
    spyOn(document, 'createElement').and.callFake(((tag: string) =>
      tag === 'a' ? anchor : origCreate(tag)) as typeof document.createElement);

    await fixture.componentInstance.exportCsv();

    expect(api.post).toHaveBeenCalledWith(
      'financial/exports/audit',
      jasmine.objectContaining({
        resource: 'settlements',
        format: 'csv',
        rows: 1,
        capped: false,
      }),
      { silent: true },
    );
    expect(anchor.click).toHaveBeenCalled();
  });
});
