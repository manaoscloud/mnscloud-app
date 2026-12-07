export function tenantAiError(error: unknown): string | null {
  const body = (error as { error?: { code?: string; error?: string; message?: string } })?.error;
  const code = body?.code || (body?.error || body?.message)?.split(':')[0];
  if (
    [
      'AI_TENANT_NOT_CONFIGURED',
      'AI_TENANT_KEY_INVALID',
      'AI_TENANT_QUOTA',
      'AI_TENANT_RATE_LIMIT',
      'AI_TENANT_TEST_LIMIT',
    ].includes(code ?? '')
  )
    return `tenantAi.errors.${code}`;
  return (body?.error || body?.message) === 'AI tenant keys are not contracted'
    ? 'tenantAi.notContracted'
    : null;
}
