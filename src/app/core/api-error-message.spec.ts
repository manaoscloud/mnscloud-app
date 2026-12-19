import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { apiErrorMessage, CREATED_RECORD_IDENTIFIER_MISSING } from './api-error-message';
import { ApiErrorToastService } from './api-error-toast.service';
import { SnackbarService } from '../services/snackbar.service';
import { ClientDiagnosticsService } from '../services/client-diagnostics.service';

const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('apiErrorMessage', () => {
  // One code of each domain mapper family: interceptor and CRUD pages share this chain.
  for (const [code, key] of [
    ['NETWORK_MGMT_VPN_PEER_INVALID', 'network.mgmtVpn.error.peerInvalid'],
    ['CYBER_RISK_FINDINGS_INVALID', 'cyberSecurity.error.riskFindingsInvalid'],
    ['AI_TENANT_QUOTA', 'tenantAi.errors.AI_TENANT_QUOTA'],
    ['HR_CLOSING_NOT_FOUND', 'Closing not found.'],
    ['REGISTRY_WORKSPACE_FORBIDDEN', 'registryWorkspace.forbidden'],
    ['COMMERCE_ACCOUNT_CONFLICT', 'commerceAccount.conflict'],
    ['PAY_INSUFFICIENT_CREDIT', 'Insufficient prepaid credit.'],
    ['DOCUMENT_LEGAL_HOLD', 'documents.retention.error.legalHold'],
    ['NETWORK_DEVICE_GROUP_IN_USE', 'network.deviceGroup.error.inUse'],
    ['BILLING_OFFER_ALREADY_SUBSCRIBED', 'You already subscribe to this offer.'],
  ] as const) {
    it(`maps ${code} to its translation key, never the raw server text`, () => {
      expect(apiErrorMessage(http(400, { code, error: 'Raw English failure' }))).toEqual({ key });
    });
  }

  it('shows the sanitized bank reason of a refused MNSCloud Pay subaccount', () => {
    expect(
      apiErrorMessage(
        http(422, {
          code: 'PAY_SUBACCOUNT_REJECTED',
          error: 'The bank refused to open the MNSCloud Pay account. Fix the data and try again.',
          reason: 'O email [e-mail] já está em uso.',
        }),
      ),
    ).toEqual({
      key: 'pay.error.subaccountRejected',
      params: { reason: 'O email [e-mail] já está em uso' },
    });
    expect(apiErrorMessage(http(422, { code: 'PAY_SUBACCOUNT_REJECTED' }))).toEqual({
      key: 'Pay request could not be completed.',
    });
  });

  it('keeps billing params for the snackbar', () => {
    expect(
      apiErrorMessage(
        http(400, {
          code: 'BILLING_PACKAGE_REQUIREMENT_MISSING',
          requiredEntitlement: 'module.hosting.*',
          requiredModule: 'hosting',
        }),
      ),
    ).toEqual({
      key: jasmine.stringContaining('{{module}}') as unknown as string,
      params: { module: 'i18n:commercial.module.hosting' },
    });
  });

  it('names the module of a denied entitlement', () => {
    expect(
      apiErrorMessage(http(402, { decision: 'DENIED_POLICY_MISSING', requiredModule: 'isp' })),
    ).toEqual({
      key: 'commercial.entitlement.policyMissing',
      params: { module: 'i18n:commercial.module.isp' },
    });
  });

  it('says offline and rate limited in translated texts', () => {
    expect(apiErrorMessage(http(0, null)).key).toBe(
      'You appear to be offline. Some actions may not be saved.',
    );
    expect(apiErrorMessage(http(429, { error: 'Too Many' })).key).toBe(
      'Too many requests. Please wait a moment and try again.',
    );
    expect(
      apiErrorMessage(http(429, { code: 'CYBER_RISK_FINDINGS_INVALID', error: 'Too Many' })).key,
    ).toBe('Too many requests. Please wait a moment and try again.');
    expect(
      apiErrorMessage(http(429, { code: 'AI_TENANT_QUOTA', error: 'Quota exceeded' })).key,
    ).toBe('tenantAi.errors.AI_TENANT_QUOTA');
  });

  it('falls back to the server text, then to a translated generic text', () => {
    expect(apiErrorMessage(http(400, { error: 'Name is required.' })).key).toBe(
      'Name is required.',
    );
    expect(apiErrorMessage(http(502, 'Bad gateway html')).key).toBe('Unexpected error occurred.');
  });

  it('never shows a script error as raw English text (ticket TKT-9DD2-9WSM-5894)', () => {
    expect(apiErrorMessage(new TypeError('e?.accepted?.map is not a function')).key).toBe(
      'Operation failed.',
    );
    expect(apiErrorMessage(new Error('Select a file to upload.')).key).toBe(
      'Select a file to upload.',
    );
    expect(apiErrorMessage(undefined).key).toBe('Operation failed.');
  });

  it('preserves the CRUD identifier failure as a translation key', () => {
    expect(apiErrorMessage(new Error(CREATED_RECORD_IDENTIFIER_MISSING)).key).toBe(
      CREATED_RECORD_IDENTIFIER_MISSING,
    );
  });

  it('shows one translated toast with reason param for 422 PAY_SUBACCOUNT_REJECTED, never a key with |', () => {
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'error',
      'errorWithAction',
    ]);
    TestBed.configureTestingModule({
      providers: [
        ApiErrorToastService,
        { provide: SnackbarService, useValue: snack },
        { provide: ClientDiagnosticsService, useValue: { lastFailedRequest: () => null } },
      ],
    });
    const toastService = TestBed.inject(ApiErrorToastService);
    const error = http(422, {
      code: 'PAY_SUBACCOUNT_REJECTED',
      error: 'The bank refused to open the MNSCloud Pay account. Fix the data and try again.',
      reason: 'O CNPJ [documento] já está em uso',
    });

    const message = apiErrorMessage(error);
    expect(message).toEqual({
      key: 'pay.error.subaccountRejected',
      params: { reason: 'O CNPJ [documento] já está em uso' },
    });
    expect(message.key).not.toContain('|');

    toastService.show(message, error);
    expect(snack.error).toHaveBeenCalledOnceWith('pay.error.subaccountRejected', 3000, {
      reason: 'O CNPJ [documento] já está em uso',
    });
    expect(snack.errorWithAction).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
  });
});
