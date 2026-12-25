import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FinancialPaymentGatewayPage } from './gateway-accounts';
import { MNSCLOUD_PAY, paymentGatewayConfig } from './gateway-accounts-crud';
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

  const page = Object.assign(Object.create(FinancialPaymentGatewayPage.prototype), {
    config: paymentGatewayConfig,
    api: { get, post, put },
    snack,
    itemsResource: { reload },
    saving: signal(false),
    editingRecord: signal({ FgaUUID: 'gw-1', FgaProvider: MNSCLOUD_PAY }),
    formValues,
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
});
