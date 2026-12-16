import { HttpErrorResponse } from '@angular/common/http';
import { mgmtVpnErrorMessage } from './mgmt-vpn-error';
import { cyberSecurityErrorMessage } from './cyber-security-error';
import { tenantAiError } from '../shared/ai/tenant-ai-error';
import { hrErrorText } from '../shared/crud/configurable-crud/hr-error-codes';
import { registryWorkspaceErrorMessage } from '../shared/registry/registry-workspace-error';
import { commerceAccountErrorMessage } from '../shared/commerce/commerce-account-error';
import { payErrorMessage } from '../shared/payment/pay-error';
import { gedRetentionErrorMessage } from '../shared/ged/ged-retention-error';
import { networkDeviceGroupErrorKey } from '../shared/network/network-device-group-error';
import { billingErrorText } from '../shared/billing/billing-error';

/**
 * Translation key (or server text) of a failed call, with snackbar params. A param value
 * `i18n:<key>` is translated before it is interpolated.
 */
export interface ApiErrorMessage {
  key: string;
  params?: Record<string, string>;
}

export const OFFLINE_ERROR_MESSAGE = 'You appear to be offline. Some actions may not be saved.';
export const UNEXPECTED_ERROR_MESSAGE = 'Unexpected error occurred.';
export const OPERATION_FAILED_MESSAGE = 'Operation failed.';
export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests. Please wait a moment and try again.';
export const CREATED_RECORD_IDENTIFIER_MISSING = 'crud.createdRecordIdentifierMissing';

/** Domain mappers of stable API codes, in order. Add a new domain here once. */
const DOMAIN_MAPPERS: readonly ((error: unknown) => string | null)[] = [
  mgmtVpnErrorMessage,
  cyberSecurityErrorMessage,
  tenantAiError,
  (error) => hrErrorText(error) || null,
  registryWorkspaceErrorMessage,
  commerceAccountErrorMessage,
  payErrorMessage,
  gedRetentionErrorMessage,
  networkDeviceGroupErrorKey,
];

function valueAsString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** `key|name=value|...` (snackbar form some mappers return) into key and params. */
export function parseSnackParams(message: string): ApiErrorMessage {
  const [key, ...parts] = message.split('|');
  if (parts.length === 0) return { key: message };
  const params: Record<string, string> = {};
  for (const part of parts) {
    const [name, ...valueParts] = part.split('=');
    if (!name) continue;
    params[name] = valueParts.join('=');
  }
  return { key, params };
}

function entitlementErrorMessage(error: unknown): ApiErrorMessage | null {
  const status = (error as { status?: unknown } | null)?.status;
  const body = (error as { error?: unknown } | null)?.error;
  if (!body || typeof body !== 'object') return null;
  const fields = body as Record<string, unknown>;
  const code = valueAsString(fields['code']);
  const decision = valueAsString(fields['decision']);
  const entitlementCode =
    valueAsString(fields['requiredEntitlement']) ?? valueAsString(fields['entitlementCode']);
  if (
    status !== 402 &&
    code !== 'COMMERCIAL_ENTITLEMENT_REQUIRED' &&
    !entitlementCode &&
    !decision?.startsWith('DENIED_')
  ) {
    return null;
  }
  const requiredModule = valueAsString(fields['requiredModule']) ?? valueAsString(fields['module']);
  const module = requiredModule
    ? `i18n:commercial.module.${requiredModule}`
    : entitlementCode || '-';
  if (decision === 'DENIED_POLICY_MISSING') {
    return { key: 'commercial.entitlement.policyMissing', params: { module } };
  }
  if (decision === 'DENIED_TENANT_REQUIRED') {
    return { key: 'commercial.entitlement.tenantRequired', params: { module } };
  }
  if (entitlementCode) {
    return {
      key: 'commercial.entitlement.required',
      params: { module, entitlement: entitlementCode },
    };
  }
  return { key: 'commercial.entitlement.requiredModule', params: { module } };
}

/** An HTTP failure (Angular response, or a test double carrying a numeric status). */
export function isHttpError(error: unknown): error is HttpErrorResponse {
  return (
    error instanceof HttpErrorResponse ||
    (!!error &&
      typeof error === 'object' &&
      typeof (error as { status?: unknown }).status === 'number' &&
      'error' in error)
  );
}

/**
 * The one message chain for a failed call, used by the API interceptor and by the CRUD pages:
 * domain codes first, billing and entitlement with params, then the server text. A script error
 * (TypeError and other built-in errors) never reaches the user as raw English text.
 */
export function apiErrorMessage(error: unknown): ApiErrorMessage {
  const http = isHttpError(error);
  // Rate limiting is a transport-level message for every API error except the tenant-AI
  // mapper's intentional domain-specific response.
  if (http && error.status === 429 && !tenantAiError(error)) {
    return { key: TOO_MANY_REQUESTS_MESSAGE };
  }
  for (const mapper of DOMAIN_MAPPERS) {
    const message = mapper(error);
    if (message) return parseSnackParams(message);
  }
  const billing = billingErrorText(error);
  if (billing) return billing.params ? { key: billing.key, params: billing.params } : billing;
  const entitlement = entitlementErrorMessage(error);
  if (entitlement) return entitlement;

  if (http && error.status === 0) return { key: OFFLINE_ERROR_MESSAGE };
  if (http && error.status === 429) return { key: TOO_MANY_REQUESTS_MESSAGE };

  const body = (error as { error?: unknown } | null)?.error;
  if (body && typeof body === 'object') {
    const raw =
      (body as { error?: unknown }).error || (body as { message?: unknown }).message || null;
    if (typeof raw === 'string' && raw.trim()) return { key: raw };
    if (raw !== null && raw !== undefined) {
      try {
        return { key: JSON.stringify(raw) };
      } catch {
        return { key: String(raw) };
      }
    }
  }
  if (http) return { key: UNEXPECTED_ERROR_MESSAGE };
  if (error instanceof Error) {
    // Only a plain Error carries a message written for the user; built-in errors are bugs.
    return error.name === 'Error' && error.message.trim()
      ? { key: error.message }
      : { key: OPERATION_FAILED_MESSAGE };
  }
  const message = valueAsString((error as { message?: unknown } | null)?.message);
  return { key: message ?? OPERATION_FAILED_MESSAGE };
}
