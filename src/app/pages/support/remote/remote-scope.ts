/**
 * Support remote scope (task remote-support-scope-app, SC3): the perimeter a session covers
 * (customer, device group or the tenant own infrastructure instead of hand-picked devices), the AI
 * autonomy inside it and its credit budget. Pure helpers shared by the new session dialog, the
 * console and the assistant panel. Session and device records keep the database column names
 * (`SrsScopeKind`, `SrsAiBudgetCredits`, `SrdAttachedByAi`, ...); the API and the database decide
 * what is eligible, the App only shows it.
 */
import { RemoteEvent, RemoteRecord, eventData, text } from './remote-session';

export const REMOTE_SCOPE_KINDS = ['devices', 'customer', 'group', 'tenant_internal'] as const;
export type RemoteScopeKind = (typeof REMOTE_SCOPE_KINDS)[number];
export type RemoteAiAutonomy = 'off' | 'read';

/** AI credit budget of a scoped session when the tenant has no default (decision D6). */
export const DEFAULT_SCOPE_BUDGET = 500;
/** Devices the AI may attach when the tenant has no limit saved yet (API default). */
export const DEFAULT_SCOPE_MAX_DEVICES = 50;
export const SCOPE_MAX_DEVICES_CEILING = 200;
/** Permission that opens a scoped session (tenant); the platform desk uses platform.master.access. */
export const SCOPE_PERMISSION = 'tenant.support.remote.scope';

export function scopeKindOf(value: unknown): RemoteScopeKind {
  const kind = text(value);
  return (REMOTE_SCOPE_KINDS as readonly string[]).includes(kind)
    ? (kind as RemoteScopeKind)
    : 'devices';
}

/**
 * Scope kinds that fit the customer chosen in the new session dialog: `customer` needs a customer,
 * `tenant_internal` needs none; `devices` and `group` always fit (the group list follows the
 * customer boundary).
 */
export function scopeKindsFor(hasCustomer: boolean): RemoteScopeKind[] {
  return REMOTE_SCOPE_KINDS.filter((kind) =>
    kind === 'customer' ? hasCustomer : kind === 'tenant_internal' ? !hasCustomer : true,
  );
}

function uuidKey(value: unknown): string {
  return text(value)
    .toLowerCase()
    .replace(/[^0-9a-f]/g, '');
}

/**
 * A device group fits the session when its boundary is the chosen customer, or the tenant own
 * infrastructure (no customer) when the session has none. The database refuses any other group.
 */
export function groupFitsCustomer(group: RemoteRecord, customerUUID: string | null): boolean {
  return uuidKey(group['RegCustomerRcuUUID']) === uuidKey(customerUUID);
}

export function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export type SessionScope = {
  kind: RemoteScopeKind;
  scoped: boolean;
  groupUUID: string;
  groupName: string;
  autonomy: RemoteAiAutonomy;
  budget: number | null;
  used: number;
  maxDevices: number | null;
  snapshotAt: string;
};

export function sessionScope(session: RemoteRecord | null | undefined): SessionScope {
  const kind = scopeKindOf(session?.['SrsScopeKind']);
  return {
    kind,
    scoped: kind !== 'devices',
    groupUUID: text(session?.['NetworkDeviceGroupNdgUUID']),
    groupName: text(session?.['GroupName']),
    autonomy: text(session?.['SrsAiAutonomy']) === 'read' ? 'read' : 'off',
    budget: numberOrNull(session?.['SrsAiBudgetCredits']),
    used: numberOrNull(session?.['SrsAiCreditsUsed']) ?? 0,
    maxDevices: numberOrNull(session?.['SrsScopeMaxDevices']),
    snapshotAt: text(session?.['SrsScopeSnapshotAt']),
  };
}

export type AiMeter = {
  used: number;
  budget: number | null;
  exhausted: boolean;
  /** 0-100 for the progress bar; 0 without a budget. */
  percent: number;
};

/**
 * Live meter "credits used / budget": the session record, raised by newer events that carry the
 * values (`ai_reply`/`ai_error`: aiCreditsUsed/aiBudgetCredits; `ai_budget_exhausted`:
 * creditsUsed/budgetCredits; `ai_budget_raised`: to). Used credits and the budget only grow, so the
 * largest value seen is the current one.
 */
export function aiMeter(
  session: RemoteRecord | null | undefined,
  events: readonly RemoteEvent[],
): AiMeter {
  const scope = sessionScope(session);
  let used = scope.used;
  let budget = scope.budget;
  const raise = (value: unknown) => {
    const number = numberOrNull(value);
    if (number !== null && number > 0) budget = budget === null ? number : Math.max(budget, number);
  };
  for (const event of events) {
    const data = eventData(event);
    switch (event.SreKind) {
      case 'ai_reply':
      case 'ai_error':
        used = Math.max(used, numberOrNull(data['aiCreditsUsed']) ?? 0);
        raise(data['aiBudgetCredits']);
        break;
      case 'ai_budget_exhausted':
        used = Math.max(used, numberOrNull(data['creditsUsed']) ?? 0);
        raise(data['budgetCredits']);
        break;
      case 'ai_budget_raised':
        raise(data['to']);
        break;
      default:
        break;
    }
  }
  const exhausted = budget !== null && used >= budget;
  const percent = budget ? Math.min(100, Math.round((used / budget) * 100)) : 0;
  return { used, budget, exhausted, percent };
}

/** Devices of the session the AI attached by itself (still in the session). */
export function aiAttachedCount(devices: readonly RemoteRecord[]): number {
  return devices.filter(
    (device) => Number(device['SrdAttachedByAi']) === 1 && !text(device['SrdRemovedAt']),
  ).length;
}

export function isAiAttached(device: RemoteRecord): boolean {
  return Number(device['SrdAttachedByAi']) === 1;
}

const INELIGIBLE_REASONS = [
  'not_in_scope',
  'deleted',
  'remote_support_disabled',
  'created_after_snapshot',
] as const;

/** Translation key of a perimeter ineligibility reason; '' when the device can be attached. */
export function ineligibleReasonKey(reason: unknown): string {
  const value = text(reason);
  if (!value) return '';
  // Another owner's device reads as not in scope (the API already maps it; kept for safety).
  const known = value === 'other_owner' ? 'not_in_scope' : value;
  return (INELIGIBLE_REASONS as readonly string[]).includes(known)
    ? `support.remote.scope.reason.${known}`
    : 'support.remote.scope.reason.unknown';
}

/** Error key of a device outside the scope, with its reason after the colon of the message. */
export function outOfScopeKey(reason: unknown): string {
  const value = text(reason).trim();
  const known = value === 'other_owner' ? 'not_in_scope' : value;
  return (INELIGIBLE_REASONS as readonly string[]).includes(known)
    ? `support.remote.scope.error.outOfScope.${known}`
    : 'support.remote.scope.error.outOfScope';
}

export type SkippedDeviceReason = { deviceUUID?: unknown; code?: unknown; message?: unknown };

/** Translation key of a device that could not join a new session (`skippedDeviceReasons`). */
export function skippedReasonKey(reason: SkippedDeviceReason): string {
  switch (text(reason.code)) {
    case 'SUPPORT_REMOTE_DEVICE_OUT_OF_SCOPE': {
      const message = text(reason.message);
      const colon = message.lastIndexOf(':');
      return outOfScopeKey(colon >= 0 ? message.slice(colon + 1) : '');
    }
    case 'SUPPORT_REMOTE_CUSTOMER_REQUIRED':
      return 'support.remote.scope.error.customerRequired';
    case 'SUPPORT_REMOTE_SCOPE_LIMIT':
      return 'support.remote.scope.error.limit';
    case 'SUPPORT_REMOTE_DEVICE_OTHER_CUSTOMER':
      return 'support.remote.error.deviceOtherCustomer';
    case 'SUPPORT_REMOTE_DEVICE_NOT_FOUND':
      return 'support.remote.scope.skipped.notFound';
    default:
      return 'support.remote.scope.skipped.unknown';
  }
}

/** Distinct translation keys of the skipped devices, in order of appearance. */
export function skippedReasonKeys(reasons: unknown): string[] {
  if (!Array.isArray(reasons)) return [];
  return [...new Set(reasons.map((item) => skippedReasonKey((item ?? {}) as SkippedDeviceReason)))];
}
