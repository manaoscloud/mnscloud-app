import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CyberBulkRiskAcceptanceDialog, bulkRiskAcceptanceForm } from './cyber-security';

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
