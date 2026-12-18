import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FinancialAccountsPage,
  financialAccountsConfig,
  formatAccountDetails,
} from './accounts';

describe('FinancialAccountsPage & config', () => {
  it('shows bank fields only for bank and gateway picker only for pay', () => {
    const field = (key: string) => financialAccountsConfig.fields.find((f) => f.key === key)!;
    const bankCtx = { editing: false, values: { kind: 'bank' } };
    const cashCtx = { editing: false, values: { kind: 'cash' } };
    const payCtx = { editing: false, values: { kind: 'pay' } };

    for (const k of ['bankCode', 'agency', 'accountNumber']) {
      expect(field(k).hiddenWhen?.(bankCtx)).toBeFalse();
      expect(field(k).hiddenWhen?.(cashCtx)).toBeTrue();
      expect(field(k).hiddenWhen?.(payCtx)).toBeTrue();
    }

    expect(field('gatewayAccountUUID').hiddenWhen?.(payCtx)).toBeFalse();
    expect(field('gatewayAccountUUID').requiredWhen?.(payCtx)).toBeTrue();
    expect(field('gatewayAccountUUID').hiddenWhen?.(bankCtx)).toBeTrue();
    expect(field('gatewayAccountUUID').hiddenWhen?.(cashCtx)).toBeTrue();
  });

  it('clears kind-specific fields when kind changes and formats details', () => {
    const nextPay = financialAccountsConfig.fieldChange?.('kind', 'pay', {
      kind: 'pay',
      bankCode: '341',
      agency: '0001',
      accountNumber: '12345-6',
    });
    expect(nextPay?.['bankCode']).toBe('');
    expect(nextPay?.['agency']).toBe('');
    expect(nextPay?.['accountNumber']).toBe('');

    const nextBank = financialAccountsConfig.fieldChange?.('kind', 'bank', {
      kind: 'bank',
      gatewayAccountUUID: 'gw-1',
    });
    expect(nextBank?.['gatewayAccountUUID']).toBe('');

    expect(
      formatAccountDetails({
        FacKind: 'bank',
        FacBankCode: '341',
        FacAgency: '0001',
        FacAccountNumber: '12345-6',
      }),
    ).toBe('341 · 0001 · 12345-6');
    expect(formatAccountDetails({ FacKind: 'pay', GatewayAccountName: 'MNSCloud Pay' })).toBe(
      'MNSCloud Pay',
    );
    expect(formatAccountDetails({ FacKind: 'cash' })).toBe('—');
  });

  it('locks kind and opening fields when account is in use', () => {
    const field = (key: string) => financialAccountsConfig.fields.find((f) => f.key === key)!;
    const inUseCtx = { editing: true, values: { inUse: 1 } };
    const editableCtx = { editing: true, values: { inUse: 0 } };

    for (const k of ['kind', 'openingBalance', 'openingDate']) {
      expect(field(k).disabledWhen?.(inUseCtx)).toBeTrue();
      expect(field(k).disabledWhen?.(editableCtx)).toBeFalse();
    }
  });

  it('loads financial/accounts on init and locks fields on Financial account in use error', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    api.put.and.rejectWith(new Error('Financial account in use'));

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialAccountsPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialAccountsPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      api.get.calls.allArgs().some(([url]) => String(url).startsWith('financial/accounts')),
    ).toBeTrue();

    const page = fixture.componentInstance;
    page.startEdit({
      FacUUID: 'acc-1',
      FacName: 'Conta Principal',
      FacKind: 'bank',
      FacOpeningBalance: 100,
      FacOpeningDate: '2026-01-01',
      FacIsDefault: 1,
      FacStatus: 1,
    });
    await page.saveItem();
    expect(page.formValues()['inUse']).toBe(1);
  });
});
