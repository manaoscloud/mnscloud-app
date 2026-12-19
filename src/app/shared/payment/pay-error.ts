const messages: Record<string, string> = {
  PAY_INVALID_CREDENTIALS: 'Provide all credential fields to replace the stored secret.',
  PAY_INSUFFICIENT_CREDIT: 'Insufficient prepaid credit.',
  PAY_SETTLEMENT_CONFLICT: 'Settlement reference conflicts with recorded settlement',
  PAY_ACCOUNT_INACTIVE: 'Payment provider account is inactive.',
  PAY_INVALID_PERIOD: 'Effective end must not precede effective start',
  PAY_INVALID_AMOUNT: 'Invalid fee amount limits.',
  PAY_INVALID_VOLUME: 'Invalid fee volume threshold or period.',
  PAY_INVALID_CURRENCY: 'A valid currency is required.',
  PAY_PLAN_REQUIRED: 'An active fee plan and rate are required.',
  PAY_RATE_REQUIRED: 'An active fee plan and rate are required.',
  PAY_NOT_FOUND: 'Payment resource not found.',
  PAY_FORBIDDEN: 'Permission denied.',
  PAY_ACCOUNT_NUMBER_REQUIRED: 'The checking account number is required.',
  PAY_INVALID_ENVIRONMENT: 'Environment must be production or sandbox.',
  PAY_INVALID_RECEIVE_METHODS: 'Receive methods are invalid.',
  PAY_INVALID_CANCEL_DAYS: 'Days to cancel after due date must be between 0 and 60.',
  PAY_CREDENTIALS_REQUIRED: 'Client ID, Client Secret, certificate and private key are required.',
  PAY_CERTIFICATE_KEY_MISMATCH: 'The private key does not belong to the certificate.',
  PAY_CERTIFICATE_EXPIRED: 'The certificate has expired.',
  PAY_INVALID_CERTIFICATE: 'The certificate or private key file is invalid.',
  PAY_UNSUPPORTED_BANK: 'This bank is not supported.',
  PAY_CERTIFICATE_REUPLOAD:
    'Upload the certificate and private key again to store them in the platform storage.',
  PAY_STORAGE_UNAVAILABLE:
    'The platform storage is not configured. Configure the default storage and try again.',
  PAY_INVALID_PURPOSE: 'This bank does not support the selected purpose.',
  PAY_UNSUPPORTED_GATEWAY: 'This payment gateway is not supported.',
  PAY_INVALID_WEBHOOK_URL: 'The platform address for the webhook is invalid.',
  PAY_WEBHOOK_UNSUPPORTED: 'This bank does not support settlement webhooks.',
  PAY_BANK_REJECTED:
    'The bank rejected the connection. Check credentials, certificate and environment.',
  PAY_BANK_UNREACHABLE: 'The bank could not be reached. Check the certificate and try again.',
  PAY_WEBHOOK_EMAIL_REQUIRED:
    'The bank requires a notification e-mail. Sign in with a user that has an e-mail address.',
  PAY_SANDBOX_ONLY: 'Simulated payments are only available for sandbox connections.',
  PAY_SANDBOX_UNSUPPORTED: 'This bank does not support simulated sandbox payments.',
  PAY_SANDBOX_INVALID_REQUEST: 'Provide the bank charge reference and BOLETO or PIX.',
  PAY_INVALID_CARD_FEE:
    'Card fees apply only to card connections: percent from 0 to 50 and fixed fee from 0 to 100.',
  PAY_SPLIT_NOT_CONFIGURED: 'MNSCloud Pay is not ready on the platform yet. Contact support.',
  PAY_WEBHOOK_NOT_REGISTERED: 'Register the PAY_SPLIT settlement webhook in System > Pay first.',
  PAY_IDENTITY_INCOMPLETE:
    'Complete the address and billing e-mail of the tax identity (Billing > Tax identity) first.',
  PAY_COMPANY_TYPE_REQUIRED: 'Choose the company type (MEI, limited company or association).',
  PAY_INCOME_REQUIRED: 'Enter the monthly income of the company.',
  PAY_BIRTH_DATE_REQUIRED: 'Enter the birth date.',
  PAY_PAYOUT_DESTINATION_INVALID:
    'Payouts go only to the CPF/CNPJ Pix key or a bank account of the tenant itself.',
  PAY_PAYOUT_BANK_INCOMPLETE:
    'Enter the bank code, agency and account number of the payout account.',
  PAY_KYC_PENDING: 'The MNSCloud Pay account verification is not approved yet.',
  PAY_PAYOUT_MINIMUM: 'The payout minimum cannot be less than R$ 50.00.',
  PAY_GATEWAY_UNAVAILABLE: 'This payment gateway is not available yet.',
  PAY_DUPLICATE_UNSUPPORTED: 'Connections of this bank cannot be duplicated (certificate files).',
  PAY_SPLIT_DISABLED_AT_BANK:
    'The bank has not enabled the payment split for MNSCloud Pay yet. Contact support.',
  PAY_FIELD_NOT_ACCEPTED: 'A payment charge field is not accepted for this gateway.',
  PAY_INVALID_BILLING_TYPE: 'The payment method must be boleto, Pix or credit card.',
  PAY_PAYOUT_BALANCE: 'The payout exceeds the available balance.',
  PAY_CHARGE_NOT_OPEN: 'Only an open charge can be canceled at the bank.',
  PAY_CANCEL_UNSUPPORTED: 'This payment gateway does not support cancellation.',
  PAY_RECEIVABLE_HAS_OPEN_CHARGE:
    'This receivable already has an open charge. Cancel it before issuing another one.',
  PAY_CHARGE_NOT_ISSUED: 'This charge was not issued at a bank.',
  PAY_REQUEST_REJECTED: 'Pay request could not be completed.',
  PAY_REFUND_NOT_PAID: 'Only a paid charge can be refunded.',
  PAY_REFUND_AMOUNT:
    'The refund amount must be greater than zero and not exceed the refundable amount.',
  PAY_REFUND_UNSUPPORTED: 'This payment gateway does not support refunds.',
  PAY_REFUND_REJECTED: 'The bank rejected the refund.',
  PAY_REFUND_PAYER_PHONE_REQUIRED:
    'A boleto refund needs a valid mobile phone of the customer: the bank sends the refund link by SMS. Update the customer and try again.',
  PAY_GATEWAY_WORKSPACE_MISMATCH: 'The selected gateway account does not belong to this workspace.',
  PAY_GATEWAY_NOT_ALLOWED_FOR_PROVIDER:
    'MNSCloud Pay is not available for provider workspaces. Configure a dedicated bank gateway account for this workspace.',
};

/**
 * Stable API codes, never arbitrary server text, select translated Pay errors. The one exception is
 * PAY_SUBACCOUNT_REJECTED: the API sends the bank's sanitized reason (`reason`), which the tenant
 * needs to fix its own data; it is interpolated into a translated sentence (snackbar form).
 */
export function payErrorMessage(error: unknown): string | null {
  const body = (error as { error?: { code?: unknown; reason?: unknown } } | null)?.error;
  const code = body?.code;
  if (code === 'PAY_SUBACCOUNT_REJECTED') {
    const reason =
      typeof body?.reason === 'string'
        ? body.reason
            .replace(/[|\s]+/g, ' ')
            .trim()
            .replace(/[.;]+$/, '')
            .slice(0, 300)
        : '';
    return reason
      ? `pay.error.subaccountRejected|reason=${reason}`
      : messages['PAY_REQUEST_REJECTED'];
  }
  return typeof code === 'string' && code.startsWith('PAY_')
    ? (messages[code] ?? messages['PAY_REQUEST_REJECTED'])
    : null;
}
