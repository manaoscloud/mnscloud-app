import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ConversationsAccountsPage, conversationAccountActions } from './accounts/accounts';
import { ConversationConnectionsPage } from './connections/connections';
import { billingErrorMessage } from '../../shared/billing/billing-error';

// Exercise the production save/catch path without rendering the large CRUD template.
// Only form state, validation and transport are stubbed; errorMessage remains inherited.
for (const flow of [
  {
    name: 'account member add/activation',
    prototype: ConversationsAccountsPage.prototype,
    endpoint: conversationAccountActions(() => true)
      .find((action) => action.key === 'assign')!
      .form!({ CvaUUID: 'account' }).endpoint,
    payload: { UserUsrUUID: 'operator', status: 1 },
  },
  {
    name: 'external channel creation',
    prototype: ConversationConnectionsPage.prototype,
    endpoint: 'conversations/connections',
    payload: { name: 'Website', kind: 'webchat' },
  },
]) {
  describe(`Conversations billing errors: ${flow.name}`, () => {
    for (const [code, status, expected] of [
      [
        'BILLING_RESOURCE_PRICE_MISSING',
        409,
        'This resource is not for sale yet. Ask the platform to publish its price.',
      ],
      ['BILLING_INSUFFICIENT_CREDIT', 409, 'Insufficient prepaid credit.'],
      [
        'COMMERCIAL_ENTITLEMENT_REQUIRED',
        402,
        'commercial.entitlement.required|module=Conversations|entitlement=module.conversations.*',
      ],
    ] as const) {
      it(`keeps the form open and shows shared feedback for ${code}`, async () => {
        const error = new HttpErrorResponse({
          status,
          error: {
            code,
            error: 'Untranslated server failure',
            requiredModule: 'conversations',
            requiredEntitlement: 'module.conversations.*',
          },
        });
        const post = jasmine.createSpy('post').and.rejectWith(error);
        const snack = { error: jasmine.createSpy('error'), success: jasmine.createSpy('success') };
        const closeDialog = jasmine.createSpy('closeDialog');
        const page = Object.assign(Object.create(flow.prototype), {
          config: { endpoint: flow.endpoint },
          api: { post },
          snack,
          saving: signal(false),
          editingRecord: signal(null),
          formValues: signal(flow.payload),
          canCreate: () => true,
          clearFieldErrors: () => {},
          commitDateDrafts: () => true,
          copyEnabledAddressValues: () => {},
          captureSaveContext: () => () => true,
          buildPayload: () => flow.payload,
          validatePayload: () => true,
          confirmBeforeSave: async () => true,
          augmentPayload: (payload: unknown) => payload,
          createEndpoint: () => flow.endpoint,
          saveRequestOptions: () => ({}),
          markServerRejectedFields: () => {},
          closeDialog,
          t: (key: string, params?: Record<string, string>) => {
            if (key === 'commercial.module.conversations') return 'Conversations';
            return params
              ? [key, ...Object.entries(params).map(([name, value]) => `${name}=${value}`)].join('|')
              : key;
          },
        });

        await page.saveItem();

        // One toast: the save handles its own failure (no second toast from the interceptor).
        expect(post).toHaveBeenCalledWith(flow.endpoint, flow.payload, { handledErrors: true });
        expect(snack.error).toHaveBeenCalledOnceWith(expected);
        expect(snack.success).not.toHaveBeenCalled();
        expect(closeDialog).not.toHaveBeenCalled();
        expect(page.formValues()).toEqual(flow.payload);
        expect(page.saving()).toBe(false);
        expect(billingErrorMessage(error)).toBe(
          expected.replace('module=Conversations', 'module=i18n:commercial.module.conversations'),
        );
      });
    }
  });
}
