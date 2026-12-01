const messages: Record<string, string> = {
  DOCUMENT_LEGAL_HOLD: 'documents.retention.error.legalHold',
  DOCUMENT_RETENTION_ACTIVE: 'documents.retention.error.retentionActive',
  DOCUMENT_DISPOSAL_SECOND_REVIEWER: 'documents.retention.error.secondReviewer',
  DOCUMENT_DIGITIZATION_REQUIRED: 'documents.retention.error.digitizationRequired',
  GED_ACCOUNT_AI_LIMIT: 'ged.aiLimit.error',
  GED_SIGNATURE_PROVIDER_ERROR: 'ged.signature.error.providerError',
  GED_SIGNATURE_PROVIDER_NOT_CONFIGURED: 'ged.signature.error.notConfigured',
  GED_SIGNATURE_PROVIDER_INACTIVE: 'ged.signature.error.inactive',
  GED_SIGNATURE_PROVIDER_IN_USE: 'ged.signature.error.inUse',
  GED_SIGNATURE_PROVIDER_INVALID: 'ged.signature.error.invalid',
  GED_SIGNATURE_ALREADY_OPEN: 'ged.signature.error.alreadyOpen',
  GED_SIGNATURE_STATE_CONFLICT: 'ged.signature.error.stateConflict',
  GED_SIGNATURE_SIGNERS_INVALID: 'ged.signature.error.signersInvalid',
  GED_SIGNATURE_ICP_UNSUPPORTED: 'ged.signature.error.icpUnsupported',
  GED_SIGNATURE_DISPATCH_IN_PROGRESS: 'ged.signature.error.dispatchInProgress',
  GED_SIGNATURE_DUE_DATE_INVALID: 'ged.signature.error.dueDateInvalid',
  GED_SIGNATURE_LINK_INVALID: 'ged.signature.error.linkInvalid',
  GED_SIGNATURE_DOCUMENT_CHANGED: 'ged.signature.error.documentChanged',
  GED_SIGNATURE_RESEND_WAIT: 'ged.signature.error.resendWait',
  GED_SIGNATURE_NATIVE_ICP: 'ged.signature.error.nativeIcp',
  GED_SIGNATURE_ACTION_INVALID: 'ged.signature.error.actionInvalid',
  GED_SIGNATURE_DOCUMENT_UNAVAILABLE: 'ged.signature.error.documentUnavailable',
  GED_SIGNATURE_DOCUMENT_NOT_OPENED: 'ged.public.sign.error.notOpened',
  GED_SIGNATURE_DOCUMENT_UNSUPPORTED: 'ged.public.sign.error.unsupported',
  GED_SIGNATURE_BUSY: 'ged.signature.error.busy',
};

/** Stable API codes select the translated retention, legal hold and disposal errors. */
export function gedRetentionErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
