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
  const selection = equipmentSelection(values['equipmentVendor']);
  const model = equipmentSelection(values['equipmentModel']);
  const unified = !platform && ('equipmentVendor' in values || 'equipmentModel' in values);
  const system = platform || (unified && selection.origin === 'system');
  const keys = system
    ? ['catalogVendorUUID', 'catalogModelUUID']
    : ['vendorUUID', 'vendorModelUUID'];
  const columns = system
    ? ['IspCatalogVendorIcvUUID', 'IspCatalogModelIcmUUID']
    : ['IspVendorIveUUID', 'IspVendorModelIvmUUID'];
  if (unified) {
    values = {
      [keys[0]]: selection.uuid,
      [keys[1]]: selection.uuid && model.origin === selection.origin ? model.uuid : null,
    };
  }
  const normalize = (value: unknown) => String(value ?? '').trim() || null;
  if (
    (!unified || selection.uuid || !original?.['IspCatalogVendorIcvUUID']) &&
    keys.every((key, index) => normalize(values[key]) === normalize(original?.[columns[index]]))
  )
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

/** Plain UUIDs are canonical tenant quick-create results; prefixed values distinguish union rows. */
export function equipmentSelection(value: unknown): { origin: 'system' | 'tenant'; uuid: string } {
  const text = String(value ?? '').trim();
  if (text.startsWith('system:')) return { origin: 'system', uuid: text.slice(7) };
  return { origin: 'tenant', uuid: text.startsWith('tenant:') ? text.slice(7) : text };
}

export function equipmentSelectionFromRecord(row: ConfigurableCrudRecord, model = false): string {
  const system = row[model ? 'IspCatalogModelIcmUUID' : 'IspCatalogVendorIcvUUID'];
  const tenant = row[model ? 'IspVendorModelIvmUUID' : 'IspVendorIveUUID'];
  return tenant ? String(tenant) : system ? `system:${system}` : '';
}
