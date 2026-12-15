const messages: Record<string, string> = {
  CYBER_RISK_FINDINGS_INVALID: 'cyberSecurity.error.riskFindingsInvalid',
  CYBER_RISK_BULK_UNTIL_INVALID: 'cyberSecurity.error.bulkUntilInvalid',
  CYBER_RISK_UNTIL_INVALID: 'cyberSecurity.error.untilInvalid',
  CYBER_RISK_REASON_REQUIRED: 'cyberSecurity.error.reasonRequired',
  CYBER_RISK_REASON_CODE_INVALID: 'cyberSecurity.error.reasonCodeInvalid',
  CYBER_RISK_COMPENSATING_CONTROL_REQUIRED: 'cyberSecurity.error.compensatingControlRequired',
  CYBER_RISK_FINDING_NOT_OPEN: 'cyberSecurity.error.findingNotOpen',
  CYBER_RISK_FINDING_NOT_ACCEPTED: 'cyberSecurity.error.findingNotAccepted',
  CYBER_RISK_BATCH_EMPTY: 'cyberSecurity.error.batchEmpty',
  CYBER_VULNERABILITY_FILTER_INVALID: 'cyberSecurity.error.vulnerabilityFilterInvalid',
  CYBER_VULNERABILITY_NOT_FOUND: 'cyberSecurity.error.vulnerabilityNotFound',
  CYBER_FINDING_UUID_INVALID: 'cyberSecurity.error.findingUuidInvalid',
  CYBER_RISK_BATCH_UUID_INVALID: 'cyberSecurity.error.riskBatchUuidInvalid',
};

/** Translate stable Cyber Security API codes without exposing database messages. */
export function cyberSecurityErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
