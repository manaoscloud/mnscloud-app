import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { of } from 'rxjs';
import {
  ConfigurableCrudPageBase,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { FinancialPaymentGatewayPage } from './gateway-accounts';
import {
  ASAAS_OWN_ACCOUNT,
  INTER_OWN_ACCOUNT,
  MNSCLOUD_PAY,
  paymentGatewayConfig,
  TaxIdentityKind,
} from './gateway-accounts-crud';
import { extractGatewayApiError } from './method-routes-dialog';

const SUBACCOUNT_REJECTED_ERROR = new HttpErrorResponse({
  status: 422,
  error: {
    code: 'PAY_SUBACCOUNT_REJECTED',
    error: 'The bank refused to open the MNSCloud Pay account. Fix the data and try again.',
    reason: 'O CNPJ [documento] já está em uso',
  },
});

function createGatewayPage(options: {
  configured: boolean;
  post?: jasmine.Spy;
  put?: jasmine.Spy;
  initialValues?: Record<string, unknown>;
  taxIdentityKind?: TaxIdentityKind;
  editing?: boolean;
}) {
  const snack = jasmine.createSpyObj('SnackbarService', [
    'error',
    'errorWithAction',
    'success',
    'warning',
    'info',
  ]);
  const reload = jasmine.createSpy('reload');
  const closeDialog = jasmine.createSpy('closeDialog');
  const get = jasmine.createSpy('get').and.resolveTo({
    data: { configured: options.configured },
  });
  const post = options.post ?? jasmine.createSpy('post').and.resolveTo({});
  const put = options.put ?? jasmine.createSpy('put').and.resolveTo({});
  const formValues = signal<Record<string, unknown>>({
    provider: MNSCLOUD_PAY,
    name: 'MNSCloud Pay',
    companyType: 'LIMITED',
    incomeValue: 15000,
    mobilePhone: '11999999999',
    payoutMode: 'DAILY_BATCH',
    payoutMinAmount: 50,
    payoutPixKeyType: 'CNPJ',
    payoutPixKey: '12345678000199',
    finePercent: 2,
    interestPercentMonthly: 1,
    ...(options.initialValues ?? {}),
  });

  const dialog = {
    open: jasmine.createSpy('open').and.returnValue({
      afterClosed: () => of(null),
      keydownEvents: () => of(),
      updateSize: () => {},
      updatePosition: () => {},
      close: () => {},
    }),
  };

  const page = Object.assign(Object.create(FinancialPaymentGatewayPage.prototype), {
    config: paymentGatewayConfig,
    api: { get, post, put },
    dialog,
    snack,
    itemsResource: { reload },
    saving: signal(false),
    taxIdentityKind: signal<TaxIdentityKind>(options.taxIdentityKind ?? 'cnpj'),
    editingRecord: signal(
      options.editing === false ? null : { FgaUUID: 'gw-1', FgaProvider: MNSCLOUD_PAY },
    ),
    formValues,
    canEdit: () => true,
    closeDialog,
    t: (key: string, params?: Record<string, string | number>) =>
      params?.['reason'] !== undefined
        ? `O banco recusou a abertura da conta do MNSCloud Pay: ${params['reason']}.`
        : key,
  });

  return {
    page: page as FinancialPaymentGatewayPage,
    snack,
    reload,
    closeDialog,
    post,
    put,
    formValues,
    dialog,
  };
}

describe('FinancialPaymentGatewayPage MNSCloud Pay error handling', () => {
  it('parses PAY_SUBACCOUNT_REJECTED into key + reason param without pipe in key', () => {
    const parsed = extractGatewayApiError(SUBACCOUNT_REJECTED_ERROR);
    expect(parsed).toEqual({
      key: 'pay.error.subaccountRejected',
      params: { reason: 'O CNPJ [documento] já está em uso' },
    });
    expect(parsed?.key).not.toContain('|');
  });

  it('shows one translated toast, reloads list, and keeps typed values when setup fails while editing', async () => {
    const post = jasmine.createSpy('post').and.rejectWith(SUBACCOUNT_REJECTED_ERROR);
    const { page, snack, reload, closeDialog, formValues } = createGatewayPage({
      configured: false,
      post,
    });

    await page.saveItem();

    expect(post).toHaveBeenCalledOnceWith(
      'financial/gateway-accounts/mnscloud-pay/subaccount/setup',
      jasmine.any(Object),
      { handledErrors: true },
    );
    expect(snack.error).toHaveBeenCalledOnceWith(
      'O banco recusou a abertura da conta do MNSCloud Pay: O CNPJ [documento] já está em uso.',
    );
    const shownMessage = snack.error.calls.mostRecent().args[0] as string;
    expect(shownMessage).not.toContain('|reason=');
    expect(snack.errorWithAction).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(closeDialog).not.toHaveBeenCalled();

    expect(formValues()['companyType']).toBe('LIMITED');
    expect(formValues()['incomeValue']).toBe(15000);
    expect(formValues()['mobilePhone']).toBe('11999999999');
    expect(formValues()['payoutPixKey']).toBe('12345678000199');
    expect(formValues()['finePercent']).toBe(2);
    expect(formValues()['interestPercentMonthly']).toBe(1);
  });

  it('marks payout-config update with handledErrors and shows one translated toast on failure', async () => {
    const put = jasmine.createSpy('put').and.rejectWith(SUBACCOUNT_REJECTED_ERROR);
    const { page, snack, reload, closeDialog } = createGatewayPage({
      configured: true,
      put,
    });

    await page.saveItem();

    expect(put).toHaveBeenCalledOnceWith(
      'financial/gateway-accounts/mnscloud-pay/subaccount/payout-config',
      jasmine.any(Object),
      { handledErrors: true },
    );
    expect(snack.error).toHaveBeenCalledOnceWith(
      'O banco recusou a abertura da conta do MNSCloud Pay: O CNPJ [documento] já está em uso.',
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(closeDialog).not.toHaveBeenCalled();
  });

  it('updates payout config before the normal gateway update with billing fields when editing MNSCloud Pay', async () => {
    const put = jasmine.createSpy('put').and.resolveTo({});
    const { page, reload, closeDialog } = createGatewayPage({
      configured: true,
      put,
      initialValues: {
        finePercent: 2.5,
        interestPercentMonthly: 1.25,
        discountPercent: 5,
        discountDays: 10,
      },
    });
    spyOn(ConfigurableCrudPageBase.prototype, 'saveItem').and.callFake(async function (this: FinancialPaymentGatewayPage) {
      const current = this.editingRecord();
      if (current) {
        await this.api.put(
          'financial/gateway-accounts/' + String(current['FgaUUID']),
          this.config.payload!(this.formValues(), true),
        );
      } else {
        await this.api.post(
          'financial/gateway-accounts',
          this.config.payload!(this.formValues(), false),
        );
      }
    });

    await page.saveItem();

    expect(put).toHaveBeenCalledTimes(2);
    expect(put.calls.argsFor(0)).toEqual([
      'financial/gateway-accounts/mnscloud-pay/subaccount/payout-config',
      jasmine.objectContaining({
        gatewayAccount: jasmine.objectContaining({
          finePercent: 2.5,
          interestPercentMonthly: 1.25,
          discountPercent: 5,
          discountDays: 10,
        }),
      }),
      { handledErrors: true },
    ]);
    expect(put.calls.argsFor(1)).toEqual([
      'financial/gateway-accounts/gw-1',
      jasmine.objectContaining({
        finePercent: 2.5,
        interestPercentMonthly: 1.25,
        discountPercent: 5,
        discountDays: 10,
      }),
    ]);
    // reload and closeDialog belong to the base saveItem, which is faked here.
    expect(reload).not.toHaveBeenCalled();
    expect(closeDialog).not.toHaveBeenCalled();
  });

  it('opens the next-steps dialog after a successful new MNSCloud Pay setup', async () => {
    const post = jasmine.createSpy('post').and.resolveTo({
      data: { item: { PtsKycGeneralStatus: 'PENDING' } },
    });
    const { page, dialog } = createGatewayPage({ configured: false, post, editing: false });

    await page.saveItem();

    expect(post).toHaveBeenCalledOnceWith(
      'financial/gateway-accounts/mnscloud-pay/subaccount/setup',
      jasmine.any(Object),
      { handledErrors: true },
    );
    expect(dialog.open).toHaveBeenCalled();
  });

  it('opens Next steps for MNSCloud Pay and hides it for Asaas and Inter rows', async () => {
    const { page, dialog } = createGatewayPage({ configured: true });
    const action = { key: 'next-steps', label: 'Next steps' } as ConfigurableCrudRowAction;

    expect(page.rowActions({ FgaProvider: MNSCLOUD_PAY }).some((item) => item.key === action.key)).toBeTrue();
    expect(page.rowActions({ FgaProvider: ASAAS_OWN_ACCOUNT }).some((item) => item.key === action.key)).toBeFalse();
    expect(page.rowActions({ FgaProvider: INTER_OWN_ACCOUNT }).some((item) => item.key === action.key)).toBeFalse();

    await page.handleRowAction(action, { FgaProvider: MNSCLOUD_PAY });

    expect(dialog.open).toHaveBeenCalled();
  });

  it('omits birthDate when tax identity is CNPJ and omits companyType when CPF', async () => {
    const postCnpj = jasmine.createSpy('post').and.resolveTo({
      data: { item: { PtsKycGeneralStatus: 'AWAITING_APPROVAL' } },
    });
    const cnpjPage = createGatewayPage({
      configured: false,
      post: postCnpj,
      taxIdentityKind: 'cnpj',
      initialValues: { companyType: 'LIMITED', birthDate: '1990-01-01' },
    });
    spyOn(ConfigurableCrudPageBase.prototype, 'saveItem').and.callFake(async function (this: FinancialPaymentGatewayPage) {
      const current = this.editingRecord();
      if (current) {
        await this.api.put(
          'financial/gateway-accounts/' + String(current['FgaUUID']),
          this.config.payload!(this.formValues(), true),
        );
      } else {
        await this.api.post(
          'financial/gateway-accounts',
          this.config.payload!(this.formValues(), false),
        );
      }
    });
    await cnpjPage.page.saveItem();
    const cnpjBody = postCnpj.calls.mostRecent().args[1] as Record<string, unknown>;
    expect(cnpjBody['companyType']).toBe('LIMITED');
    expect('birthDate' in cnpjBody).toBe(false);

    const postCpf = jasmine.createSpy('post').and.resolveTo({
      data: { item: { PtsKycGeneralStatus: 'PENDING' } },
    });
    const cpfPage = createGatewayPage({
      configured: false,
      post: postCpf,
      taxIdentityKind: 'cpf',
      initialValues: { companyType: 'LIMITED', birthDate: '1990-01-01' },
    });
    await cpfPage.page.saveItem();
    const cpfBody = postCpf.calls.mostRecent().args[1] as Record<string, unknown>;
    expect(cpfBody['birthDate']).toBe('1990-01-01');
    expect('companyType' in cpfBody).toBe(false);
  });
});
