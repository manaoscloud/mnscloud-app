import { test } from 'node:test';
import { equal } from 'node:assert/strict';
import { payErrorMessage } from '../src/app/shared/payment/pay-error.ts';

test('Pay codes select safe translation keys, including 402 credit and provider workspace errors', () => {
  equal(payErrorMessage({ status: 402, error: { code: 'PAY_INSUFFICIENT_CREDIT', error: 'internal diagnostic' } }), 'Insufficient prepaid credit.');
  equal(payErrorMessage({ status: 400, error: { code: 'PAY_GATEWAY_WORKSPACE_MISMATCH' } }), 'The selected gateway account does not belong to this workspace.');
  equal(payErrorMessage({ status: 400, error: { code: 'PAY_GATEWAY_NOT_ALLOWED_FOR_PROVIDER' } }), 'MNSCloud Pay is not available for provider workspaces. Configure a dedicated bank gateway account for this workspace.');
  equal(payErrorMessage({ error: { code: 'PAY_UNKNOWN', error: 'untrusted message' } }), 'Pay request could not be completed.');
  equal(payErrorMessage({ error: { code: 'COMMERCIAL_ENTITLEMENT_REQUIRED' } }), null);
});
