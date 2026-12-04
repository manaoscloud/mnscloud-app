import type { ConfigurableCrudRecord } from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const ACTIVE_MODEL_TYPES = [
  'OLT',
  'ONU',
  'NAS',
  'CPE',
  'ROUTER',
  'SWITCH',
  'FIREWALL',
  'AP',
] as const;

/** Only the rendered pair participates in change detection. Missing/unrendered links survive. */
export function deviceCatalogPayload(
  values: ConfigurableCrudRecord,
  platform: boolean,
  original: ConfigurableCrudRecord | null,
): ConfigurableCrudRecord {
  const keys = platform
    ? ['catalogVendorUUID', 'catalogModelUUID']
    : ['vendorUUID', 'vendorModelUUID'];
  const columns = platform
    ? ['IspCatalogVendorIcvUUID', 'IspCatalogModelIcmUUID']
    : ['IspVendorIveUUID', 'IspVendorModelIvmUUID'];
  const normalize = (value: unknown) => String(value ?? '').trim() || null;
  if (keys.every((key, index) => normalize(values[key]) === normalize(original?.[columns[index]])))
    return {};
  return {
    catalogVendorUUID: null,
    catalogModelUUID: null,
    vendorUUID: null,
    vendorModelUUID: null,
    [keys[0]]: normalize(values[keys[0]]),
    [keys[1]]: normalize(values[keys[1]]),
  };
}

export function deviceVendorLabel(row: ConfigurableCrudRecord): string {
  return String(row['IveName'] || row['IcvName'] || row['NwdVendorType'] || '');
}

export function deviceModelLabel(row: ConfigurableCrudRecord): string {
  return String(row['IvmName'] || row['IcmName'] || row['NwdModel'] || '');
}
