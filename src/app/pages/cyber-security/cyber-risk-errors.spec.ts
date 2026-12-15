import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CyberBulkRiskAcceptanceDialog, bulkRiskAcceptanceForm } from './cyber-security';
import { AsyncOperationsService } from '../../shared/operations/async-operations.service';

const payload = { until: '2027-01-01', reasonCode: 'no_vendor_fix', reason: 'no fix yet' };

function bulkDialog(post: jasmine.Spy, saveRequestOptions = () => ({})) {
  const config = bulkRiskAcceptanceForm(['0A1B2C3D4E5F67890123456789ABCDEF']);
  const snack = jasmine.createSpyObj('SnackbarService', [
    'error',
    'errorWithAction',
    'success',
    'warning',
    'info',
  ]);
  const page = Object.assign(Object.create(CyberBulkRiskAcceptanceDialog.prototype), {
    config,
    api: { post },
    snack,
    operations: Object.assign(Object.create(AsyncOperationsService.prototype), { snack }),
    itemsResource: { reload: () => {} },
    saving: signal(false),
    editingRecord: signal(null),
    formValues: signal(payload),
    canCreate: () => true,
    clearFieldErrors: () => {},
    commitDateDrafts: () => true,
    copyEnabledAddressValues: () => {},
    captureSaveContext: () => () => true,
    buildPayload: () => payload,
    validatePayload: () => true,
    confirmBeforeSave: async () => true,
    augmentPayload: (values: unknown) => values,
    createEndpoint: () => config.endpoint,
    saveRequestOptions,
    keepDialogOpenAfterSave: () => false,
    markServerRejectedFields: () => {},
    closeDialog: () => {},
    t: (value: string) => value,
  });
  return { page, snack };
}

describe('Cyber Security bulk risk acceptance save', () => {
  // TKT-9DD2-9WSM-5894: the API answers a count in `accepted`; the save must succeed, not toast
  // "e?.accepted?.map is not a function".
  it('shows the summary when the API answers a count of accepted findings', async () => {
    const post = jasmine
      .createSpy('post')
      .and.resolveTo({ data: { batchUUID: 'B', accepted: 1, skipped: [] } });
    const { page, snack } = bulkDialog(post);

    await page.saveItem();

    expect(snack.error).not.toHaveBeenCalled();
    expect(snack.errorWithAction).not.toHaveBeenCalled();
    expect(snack.success).toHaveBeenCalledOnceWith('cyberSecurity.vuln.bulkAcceptedSummary');
  });

  it('sends the save with handled errors and shows a single toast', async () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { code: 'CYBER_RISK_REASON_REQUIRED', error: 'Reason is required' },
    });
    const post = jasmine.createSpy('post').and.rejectWith(error);
    const { page, snack } = bulkDialog(post);

    await page.saveItem();

    expect(post).toHaveBeenCalledOnceWith(
      'cyber-security/vulnerability-findings/risk-acceptance',
      jasmine.any(Object),
      jasmine.objectContaining({ handledErrors: true }),
    );
    expect(snack.error).toHaveBeenCalledOnceWith('cyberSecurity.error.reasonRequired');
    expect(snack.errorWithAction).not.toHaveBeenCalled();
  });

  it('offers Report problem once on a server failure', async () => {
    const error = new HttpErrorResponse({ status: 500, error: { error: 'Boom.' } });
    const { page, snack } = bulkDialog(jasmine.createSpy('post').and.rejectWith(error));

    await page.saveItem();

    expect(snack.errorWithAction).toHaveBeenCalledOnceWith(
      'Boom.',
      'Report problem',
      jasmine.any(Function),
      8000,
    );
    expect(snack.error).not.toHaveBeenCalled();
  });

  it('does not offer Report problem when the support report request itself fails', async () => {
    const error = new HttpErrorResponse({
      status: 502,
      error: { error: 'Boom.' },
      url: 'https://api.example.test/api/v1/help/tickets',
    });
    const { page, snack } = bulkDialog(jasmine.createSpy('post').and.rejectWith(error));

    await page.saveItem();

    expect(snack.errorWithAction).not.toHaveBeenCalled();
    expect(snack.error).toHaveBeenCalledOnceWith('Boom.');
  });

  it('drops silent from handled save options so the failure is recorded', async () => {
    const error = new HttpErrorResponse({ status: 500, error: { error: 'Boom.' } });
    const post = jasmine.createSpy('post').and.rejectWith(error);
    const { page } = bulkDialog(post, () => ({ silent: true }));

    await page.saveItem();

    expect(post).toHaveBeenCalledOnceWith(
      'cyber-security/vulnerability-findings/risk-acceptance',
      jasmine.any(Object),
      { handledErrors: true },
    );
  });

  it('leaves an expired session to the interceptor', async () => {
    const error = new HttpErrorResponse({ status: 401, error: { error: 'Unauthorized' } });
    const { page, snack } = bulkDialog(jasmine.createSpy('post').and.rejectWith(error));

    await page.saveItem();

    expect(snack.error).not.toHaveBeenCalled();
    expect(snack.errorWithAction).not.toHaveBeenCalled();
  });
});

// Exercise the production save/catch path of the bulk risk dialog without rendering the CRUD
// template: the toast must use the translated key of the API code, never the raw English text.
describe('Cyber Security bulk risk acceptance errors', () => {
  for (const [code, key] of [
    ['CYBER_RISK_FINDINGS_INVALID', 'cyberSecurity.error.riskFindingsInvalid'],
    ['CYBER_RISK_BULK_UNTIL_INVALID', 'cyberSecurity.error.bulkUntilInvalid'],
    ['CYBER_RISK_REASON_REQUIRED', 'cyberSecurity.error.reasonRequired'],
  ] as const) {
    it(`shows the translated message for ${code}`, async () => {
      const config = bulkRiskAcceptanceForm(['0A1B2C3D4E5F67890123456789ABCDEF']);
      const payload = { until: '2027-01-01', reasonCode: 'no_vendor_fix', reason: 'no fix yet' };
      const error = new HttpErrorResponse({
        status: 400,
        error: { code, error: 'Untranslated server failure' },
      });
      const post = jasmine.createSpy('post').and.rejectWith(error);
      const snack = { error: jasmine.createSpy('error'), success: jasmine.createSpy('success') };
      const page = Object.assign(Object.create(CyberBulkRiskAcceptanceDialog.prototype), {
        config,
        api: { post },
        snack,
        saving: signal(false),
        editingRecord: signal(null),
        formValues: signal(payload),
        canCreate: () => true,
        clearFieldErrors: () => {},
        commitDateDrafts: () => true,
        copyEnabledAddressValues: () => {},
        captureSaveContext: () => () => true,
        buildPayload: () => payload,
        validatePayload: () => true,
        confirmBeforeSave: async () => true,
        augmentPayload: (values: unknown) => values,
        createEndpoint: () => config.endpoint,
        saveRequestOptions: () => ({}),
        markServerRejectedFields: () => {},
        closeDialog: () => {},
        t: (value: string) => value,
      });

      await page.saveItem();

      expect(post).toHaveBeenCalled();
      expect(snack.error).toHaveBeenCalledOnceWith(key);
      expect(snack.error).not.toHaveBeenCalledWith('Untranslated server failure');
    });
  }
});

describe('Configurable CRUD plain Error messages', () => {
  function errorMessageFor(translations: Record<string, unknown>, error: Error): string {
    const page = Object.assign(Object.create(CyberBulkRiskAcceptanceDialog.prototype), {
      transloco: {
        getActiveLang: () => 'en-US',
        getTranslation: () => translations,
        translate: (key: string) => key,
      },
    }) as unknown as { errorMessage(value: unknown): string };
    return page.errorMessage(error);
  }

  it('uses the translated generic text for an unknown plain Error', () => {
    expect(errorMessageFor({}, new Error('Select an environment before continuing.'))).toBe(
      'Operation failed.',
    );
  });

  it('keeps a plain Error whose message is a known translation key', () => {
    expect(
      errorMessageFor(
        { 'Select an environment before continuing.': 'Select an environment before continuing.' },
        new Error('Select an environment before continuing.'),
      ),
    ).toBe('Select an environment before continuing.');
  });
});
