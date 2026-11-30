const messages: Record<string, string> = {
  DOCUMENT_LEGAL_HOLD: 'documents.retention.error.legalHold',
  DOCUMENT_RETENTION_ACTIVE: 'documents.retention.error.retentionActive',
  DOCUMENT_DISPOSAL_SECOND_REVIEWER: 'documents.retention.error.secondReviewer',
  DOCUMENT_DIGITIZATION_REQUIRED: 'documents.retention.error.digitizationRequired',
  GED_ACCOUNT_AI_LIMIT: 'ged.aiLimit.error',
};

/** Stable API codes select the translated retention, legal hold and disposal errors. */
export function gedRetentionErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
