import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FinancialCategoriesPage,
  dreGroupOptionsForKind,
  financialCategoriesConfig,
} from './categories';

describe('FinancialCategoriesPage & config', () => {
  it('disallows deleting system rows and allows deleting custom rows', () => {
    expect(financialCategoriesConfig.bulkDelete).toBe('per-row');
    expect(financialCategoriesConfig.canDeleteRow?.({ FcaIsSystem: 1 })).toBeFalse();
    expect(financialCategoriesConfig.canDeleteRow?.({ FcaIsSystem: 0 })).toBeTrue();
  });

  it('filters DRE group options by kind', () => {
    expect(dreGroupOptionsForKind('income').map((o) => o.value)).toEqual([
      'revenue',
      'financial',
      'other',
    ]);
    expect(dreGroupOptionsForKind('expense').map((o) => o.value)).toEqual([
      'deduction',
      'cost',
      'operating_expense',
      'financial',
      'other',
    ]);
  });

  it('resets incompatible dreGroup when kind changes', () => {
    const nextExpense = financialCategoriesConfig.fieldChange?.('kind', 'expense', {
      kind: 'expense',
      dreGroup: 'revenue',
    });
    expect(nextExpense?.['dreGroup']).toBe('operating_expense');

    const nextIncome = financialCategoriesConfig.fieldChange?.('kind', 'income', {
      kind: 'income',
      dreGroup: 'cost',
    });
    expect(nextIncome?.['dreGroup']).toBe('revenue');
  });

  it('locks structural fields on system rows while keeping name, status and sortOrder editable', () => {
    const systemEdit = { editing: true, values: { isSystem: 1 } };
    const customEdit = { editing: true, values: { isSystem: 0 } };
    const field = (key: string) => financialCategoriesConfig.fields.find((f) => f.key === key)!;

    for (const locked of ['code', 'kind', 'dreGroup', 'parentUUID']) {
      expect(field(locked).disabledWhen?.(systemEdit)).toBeTrue();
      expect(field(locked).disabledWhen?.(customEdit)).toBeFalse();
    }
    expect(field('name').disabledWhen).toBeUndefined();
    expect(field('sortOrder').disabledWhen).toBeUndefined();
    expect(field('status').disabledWhen).toBeUndefined();
  });

  it('scopes parent lookup by kind and accepts only top-level categories', () => {
    const parentField = financialCategoriesConfig.fields.find((f) => f.key === 'parentUUID')!;
    expect(parentField.remoteLookup?.parameters).toEqual({ kind: 'kind' });
    expect(parentField.remoteLookup?.accept?.({ FcaParentFcaUUID: null })).toBeTrue();
    expect(parentField.remoteLookup?.accept?.({ FcaParentFcaUUID: 'parent-1' })).toBeFalse();
  });

  it('loads financial/categories on init', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialCategoriesPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialCategoriesPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      api.get.calls.allArgs().some(([url]) => String(url).startsWith('financial/categories')),
    ).toBeTrue();
  });
});
