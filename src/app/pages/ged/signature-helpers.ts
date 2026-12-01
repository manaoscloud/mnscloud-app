import type {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const GED_SIGNATURE_STATE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'draft', label: 'ged.signature.state.draft' },
  { value: 'sent', label: 'ged.signature.state.sent' },
  { value: 'signed', label: 'ged.signature.state.signed' },
  { value: 'completed', label: 'ged.signature.state.completed' },
  { value: 'cancelled', label: 'ged.signature.state.cancelled' },
  { value: 'failed', label: 'ged.signature.state.failed' },
];

export const GED_SIGNATURE_PROVIDER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'clicksign', label: 'Clicksign' },
  { value: 'd4sign', label: 'D4Sign' },
  { value: 'mnscloud', label: 'ged.signature.provider.mnscloud' },
];

export const GED_SIGNATURE_ENVIRONMENT_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'sandbox', label: 'ged.signature.environment.sandbox' },
  { value: 'production', label: 'ged.signature.environment.production' },
];

/** Most signers one request carries (API limit). */
export const GED_SIGNATURE_MAX_SIGNERS = 10;

const STATES = new Set(GED_SIGNATURE_STATE_OPTIONS.map((option) => String(option.value)));

export function gedSignatureState(row: ConfigurableCrudRecord): string {
  const state = String(row['GsrState'] ?? '').toLowerCase();
  return STATES.has(state) ? state : 'draft';
}

export function gedSignatureStateText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  return translate(`ged.signature.state.${gedSignatureState(row)}`);
}

export function gedSignatureStateChipClass(row: ConfigurableCrudRecord): string {
  switch (gedSignatureState(row)) {
    case 'completed':
      return 'chip-success';
    case 'sent':
    case 'signed':
      return 'chip-warning';
    case 'failed':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
}

/** Draft and sent requests can still be cancelled. */
export function gedSignatureCancellable(row: ConfigurableCrudRecord): boolean {
  const state = gedSignatureState(row);
  return state === 'draft' || state === 'sent';
}

/** The provider finished but the signed file was not stored yet. */
export function gedSignatureFetchable(row: ConfigurableCrudRecord): boolean {
  return gedSignatureState(row) === 'signed';
}

/** "simple" / "qualified" (also the `RdvSignatureLevel` of a signed version); empty otherwise. */
export function gedSignatureLevelKey(value: unknown): string {
  const level = String(value ?? '').toLowerCase();
  return level === 'simple' || level === 'qualified' ? `ged.signature.level.${level}` : '';
}

export function gedSignatureLevelText(value: unknown, translate: (key: string) => string): string {
  const key = gedSignatureLevelKey(value);
  return key ? translate(key) : '';
}

/** Badge of a document version that stores a signed file ("Signed - simple/qualified"). */
export function gedVersionSignatureText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  const level = String(row['RdvSignatureLevel'] ?? '').toLowerCase();
  if (level !== 'simple' && level !== 'qualified') return '';
  return translate(`ged.signature.signedVersion.${level}`);
}

export function gedVersionSignatureChipClass(row: ConfigurableCrudRecord): string {
  return gedVersionSignatureText(row, (key) => key) ? 'chip-success' : '';
}

/** Signer names of a request, comma separated. */
export function gedSignatureSignersText(row: ConfigurableCrudRecord): string {
  const signers = row['GsrSigners'];
  if (!Array.isArray(signers)) return '';
  return signers
    .map((signer) => String((signer as Record<string, unknown> | null)?.['name'] ?? '').trim())
    .filter(Boolean)
    .join(', ');
}

/** Only a ready PDF that is not itself a signed copy can be sent for signature. */
export function gedVersionSignable(row: ConfigurableCrudRecord): boolean {
  return (
    row['RdvState'] === 'ready' &&
    String(row['RdvMimeType'] ?? '').toLowerCase() === 'application/pdf' &&
    !row['RdvSignatureLevel']
  );
}

const filled = (value: unknown): boolean => String(value ?? '').trim() !== '';

/** Whether signer row `index` (1-based) is filled in either field. */
export function gedSignerRowFilled(values: ConfigurableCrudRecord, index: number): boolean {
  return filled(values[`signer${index}Name`]) || filled(values[`signer${index}Email`]);
}

/** Row 1 is always shown; the next row appears once the previous one is being filled. */
export function gedSignerRowVisible(values: ConfigurableCrudRecord, index: number): boolean {
  return index <= 1 || gedSignerRowFilled(values, index) || gedSignerRowFilled(values, index - 1);
}

/** Body of `POST .../versions/:version/signature`; empty optionals are left out. */
export function gedSignatureSendPayload(values: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const signers: { name: string; email: string }[] = [];
  for (let index = 1; index <= GED_SIGNATURE_MAX_SIGNERS; index += 1) {
    if (!gedSignerRowFilled(values, index)) continue;
    signers.push({
      name: String(values[`signer${index}Name`] ?? '').trim(),
      email: String(values[`signer${index}Email`] ?? '').trim(),
    });
  }
  const body: ConfigurableCrudRecord = {
    uuid: values['uuid'],
    signers,
    icp: Number(values['icp']) === 1,
  };
  const message = String(values['message'] ?? '').trim();
  if (message) body['message'] = message;
  const dueDate = String(values['dueDate'] ?? '').trim();
  if (dueDate) body['dueDate'] = dueDate.slice(0, 10);
  return body;
}

export type GedSignatureProviderKind = 'clicksign' | 'd4sign' | 'mnscloud';

/** Provider kind of a binding row (D4Sign needs the secret and the safe; MNSCloud needs nothing). */
export function gedSignatureProviderOf(value: unknown): GedSignatureProviderKind {
  const provider = String(value ?? '').toLowerCase();
  if (provider === 'd4sign' || provider === 'mnscloud') return provider;
  return 'clicksign';
}

/** Display name of a provider code (also used by the public verification page). */
export function gedSignatureProviderLabel(value: unknown): string {
  switch (gedSignatureProviderOf(value)) {
    case 'd4sign':
      return 'D4Sign';
    case 'mnscloud':
      return 'MNSCloud';
    default:
      return 'Clicksign';
  }
}

/** Body of `POST/PUT ged/signature-providers`; an empty secret is omitted so the stored one stays. */
export function gedSignatureProviderPayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const provider = gedSignatureProviderOf(values['provider']);
  const body: ConfigurableCrudRecord = {
    provider,
    environment: provider === 'mnscloud' ? 'production' : String(values['environment'] ?? 'sandbox'),
    name: String(values['name'] ?? '').trim(),
    isActive: Number(values['status'] ?? 1) === 1,
    gedDefault: Number(values['gedDefault']) === 1,
  };
  const optional = (key: string, value: unknown) => {
    const text = String(value ?? '').trim();
    if (text) body[key] = text;
  };
  if (provider !== 'mnscloud') {
    optional('apiKey', values['apiKey']);
    optional('webhookSecret', values['webhookSecret']);
  }
  if (provider === 'd4sign') {
    optional('apiSecret', values['apiSecret']);
    optional('externalAccountId', values['externalAccountId']);
  }
  if (editing) body['revision'] = values['revision'];
  return body;
}

/** Body of `PUT ged/accounts/:uuid/signature`; no provider falls back to the tenant default. */
export function gedAccountSignaturePayload(values: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const binding = String(values['bindingUUID'] ?? '').trim();
  return { bindingUUID: binding || null, revision: values['revision'] };
}

/** A create answer that already reports a failed or cancelled request (defensive; the API answers 409). */
export function gedSignatureAnswerFailed(response: unknown): boolean {
  const body = response as { data?: Record<string, unknown> } | null;
  const state = String(body?.data?.['GsrState'] ?? '').toLowerCase();
  return state === 'failed' || state === 'cancelled';
}

/** Signers of a request that the native flow tracks one by one (`GsrSignerStatus`). */
export interface GedSignerStatus {
  uuid: string;
  name: string;
  email: string;
  state: string;
  viewedAt: string | null;
  signedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  method: string | null;
}

const textOrNull = (value: unknown): string | null => {
  const text = String(value ?? '').trim();
  return text ? text : null;
};

/** Normalizes `GsrSignerStatus` (array or JSON text) of the request detail. */
export function gedSignerStatuses(value: unknown): GedSignerStatus[] {
  let list: unknown = value;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    return {
      uuid: String(item['GsgUUID'] ?? ''),
      name: String(item['GsgName'] ?? ''),
      email: String(item['GsgEmail'] ?? ''),
      state: String(item['GsgState'] ?? 'pending').toLowerCase(),
      viewedAt: textOrNull(item['GsgViewedAt']),
      signedAt: textOrNull(item['GsgSignedAt']),
      declinedAt: textOrNull(item['GsgDeclinedAt']),
      declineReason: textOrNull(item['GsgDeclineReason']),
      method: textOrNull(item['GsgMethod']),
    };
  });
}

/** Translation key of a signer state (pending, signed or declined). */
export function gedSignerStateKey(state: string): string {
  return state === 'signed' || state === 'declined'
    ? `ged.signature.signerState.${state}`
    : 'ged.signature.signerState.pending';
}

/** Only a pending signer of an open request can get a new e-mail. */
export function gedSignerResendable(requestState: string, signer: GedSignerStatus): boolean {
  return signer.state === 'pending' && requestState === 'sent' && signer.uuid !== '';
}

/** The MNSCloud (native) requests are the ones with per signer statuses. */
export function gedSignatureNative(row: ConfigurableCrudRecord): boolean {
  return gedSignatureProviderOf(row['GsrProvider']) === 'mnscloud';
}

/** `emailFailures` of a send answer (MNSCloud only); 0 when absent. */
export function gedSignatureEmailFailures(response: unknown): number {
  const body = response as { data?: Record<string, unknown> } | null;
  const count = Number(body?.data?.['emailFailures'] ?? 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

/** Translation key of the public signing/verification error for an HTTP status and API code. */
export function gedPublicSignatureErrorKey(error: unknown): string {
  // A resource wraps a thrown non-Error (an HttpErrorResponse) and keeps it as `cause`.
  const wrapped = error as { cause?: unknown } | null;
  const failure = (wrapped?.cause ?? error) as {
    status?: number;
    error?: { code?: unknown };
  } | null;
  const code = failure?.error?.code;
  if (code === 'GED_SIGNATURE_DOCUMENT_CHANGED') return 'ged.public.sign.error.changed';
  if (code === 'GED_SIGNATURE_DOCUMENT_NOT_OPENED') return 'ged.public.sign.error.notOpened';
  if (code === 'GED_SIGNATURE_DOCUMENT_UNSUPPORTED') return 'ged.public.sign.error.unsupported';
  if (code === 'GED_SIGNATURE_DOCUMENT_UNAVAILABLE') return 'ged.public.sign.error.unavailable';
  if (failure?.status === 404 || code === 'GED_SIGNATURE_LINK_INVALID') {
    return 'ged.public.sign.error.invalid';
  }
  if (failure?.status === 409) return 'ged.public.sign.error.conflict';
  return 'ged.public.sign.error.generic';
}

/** Body of `POST public/ged/signatures/session/action`. */
export function gedPublicSignatureActionBody(
  action: 'sign' | 'decline',
  seenSha256: string,
  reason: string,
): Record<string, unknown> {
  if (action === 'sign') return { action, seenSha256 };
  const text = reason.trim().slice(0, 500);
  return text ? { action, reason: text } : { action };
}

/** Translation key of a signer method (`email-link` or `portal`). */
export function gedSignerMethodKey(method: string | null): string {
  return method === 'portal'
    ? 'ged.signature.signerMethod.portal'
    : 'ged.signature.signerMethod.email-link';
}

/** Lowercase hex SHA-256 of the bytes the browser received. */
export async function gedSha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
