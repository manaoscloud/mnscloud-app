import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

/** True when the account lets its portal customers send documents (absent column reads off). */
export function gedAccountPortalUploadOn(row: ConfigurableCrudRecord): boolean {
  return Number(row['GacPortalUploadEnabled']) === 1;
}

/** Column text: Yes/No translation key resolved by `translate`. */
export function gedAccountPortalUploadText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  return translate(gedAccountPortalUploadOn(row) ? 'Yes' : 'No');
}

/** Form value (0|1) of the "enabled" select for an account row. */
export function gedAccountPortalUploadValue(value: unknown): number {
  return Number(value) === 1 ? 1 : 0;
}

/** Body of `PUT ged/accounts/:uuid/portal-upload`; the inbox folder only travels when enabled. */
export function gedAccountPortalUploadPayload(
  values: ConfigurableCrudRecord,
): ConfigurableCrudRecord {
  const enabled = Number(values['enabled']) === 1;
  const inbox = String(values['inboxDossierUUID'] ?? '').trim();
  return {
    revision: values['revision'],
    enabled,
    inboxDossierUUID: enabled && inbox ? inbox : null,
  };
}
