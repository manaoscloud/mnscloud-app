import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { configurableCrudTestingModule } from '../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FINANCIAL_TITLE_AGING_OPTIONS,
  FINANCIAL_TITLE_FORM_STATUSES,
  FINANCIAL_TITLE_STATUSES,
  PAYABLE_TITLE,
  RECEIVABLE_TITLE,
  financialTitleColumns,
  financialTitleFields,
} from './financial-titles';
import { FinancialPayablesPage } from './payables/payables';
import { FinancialReceivablesPage } from './receivables/receivables';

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
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialReceivablesPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: convertToParamMap({
                  status: 'overdue',
                  dueFrom: '2026-01-01',
                  dueTo: '2026-01-31',
                  aging: '16-30',
                  customerUUID: 'cust-123',
                }),
              },
            },
          },
        ],
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialReceivablesPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const page = fixture.componentInstance;
    expect(page.status()).toBe('overdue');
    expect(page.listFilterValues()).toEqual({
      dueFrom: '2026-01-01',
      dueTo: '2026-01-31',
      aging: '16-30',
      customerUUID: 'cust-123',
    });

    const listCalls = api.get.calls
      .allArgs()
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('financial/receivables?'));
    expect(listCalls.length).toBeGreaterThan(0);
    const lastUrl = listCalls[listCalls.length - 1];
    expect(lastUrl).toContain('limit=5');
    expect(lastUrl).toContain('offset=0');
    expect(lastUrl).toContain('status=overdue');
    expect(lastUrl).toContain('dueFrom=2026-01-01');
    expect(lastUrl).toContain('dueTo=2026-01-31');
    expect(lastUrl).toContain('aging=16-30');
    expect(lastUrl).toContain('customerUUID=cust-123');
  });

  it('uses server-side pagination with 5-row default page size and keeps filters/search working', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({
      data: {
        items: [{ FinReceivableUUID: 'r-1', Description: 'Invoice 1', Status: 'open' }],
        total: 230,
      },
    });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialReceivablesPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [
          {
            provide: ActivatedRoute,
            useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
          },
        ],
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialReceivablesPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const page = fixture.componentInstance;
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

    const listCalls = api.get.calls
      .allArgs()
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('financial/receivables?'));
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
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialPayablesPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: convertToParamMap({
                  status: 'partial',
                  dueFrom: '2026-02-01',
                  aging: '90+',
                  supplierUUID: 'supp-456',
                }),
              },
            },
          },
        ],
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialPayablesPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const page = fixture.componentInstance;
    expect(page.status()).toBe('partial');
    expect(page.listFilterValues()).toEqual({
      dueFrom: '2026-02-01',
      aging: '90+',
      supplierUUID: 'supp-456',
    });

    const listCalls = api.get.calls
      .allArgs()
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('financial/payables?'));
    expect(listCalls.length).toBeGreaterThan(0);
    const lastUrl = listCalls[listCalls.length - 1];
    expect(lastUrl).toContain('status=partial');
    expect(lastUrl).toContain('dueFrom=2026-02-01');
    expect(lastUrl).toContain('aging=90%2B');
    expect(lastUrl).toContain('supplierUUID=supp-456');
  });
});
