import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FinancialAccountTransfersPage,
  financialAccountTransfersConfig,
} from './account-transfers';

describe('FinancialAccountTransfersPage & config', () => {
  it('configures account and period filters, create-only form, and payload mapping', () => {
    expect(financialAccountTransfersConfig.canEdit).toBeFalse();
    expect(financialAccountTransfersConfig.canDelete).toBeTrue();
    expect(financialAccountTransfersConfig.listFilters?.map((f) => f.key)).toEqual([
      'accountUUID',
      'from',
      'to',
    ]);

    const payload = financialAccountTransfersConfig.payload?.(
      {
        fromAccountUUID: 'acc-1',
        toAccountUUID: 'acc-2',
        amount: '250.5',
        date: '2026-12-01',
        notes: '  Reposição  ',
      },
      false,
    );
    expect(payload).toEqual({
      fromAccountUUID: 'acc-1',
      toAccountUUID: 'acc-2',
      amount: 250.5,
      date: '2026-12-01',
      notes: 'Reposição',
    });
  });

  it('loads financial/account-transfers on init', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialAccountTransfersPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialAccountTransfersPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      api.get.calls.allArgs().some(([url]) => String(url).startsWith('financial/account-transfers')),
    ).toBeTrue();
  });
});
