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

/** Provider kind of a binding row (D4Sign needs the secret and the safe). */
export function gedSignatureProviderOf(value: unknown): 'clicksign' | 'd4sign' {
  return String(value ?? '').toLowerCase() === 'd4sign' ? 'd4sign' : 'clicksign';
}

/** Body of `POST/PUT ged/signature-providers`; an empty secret is omitted so the stored one stays. */
export function gedSignatureProviderPayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const provider = gedSignatureProviderOf(values['provider']);
  const body: ConfigurableCrudRecord = {
    provider,
    environment: String(values['environment'] ?? 'sandbox'),
    name: String(values['name'] ?? '').trim(),
    isActive: Number(values['status'] ?? 1) === 1,
    gedDefault: Number(values['gedDefault']) === 1,
  };
  const optional = (key: string, value: unknown) => {
    const text = String(value ?? '').trim();
    if (text) body[key] = text;
  };
  optional('apiKey', values['apiKey']);
  optional('webhookSecret', values['webhookSecret']);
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
