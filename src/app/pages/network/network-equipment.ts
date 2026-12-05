import type {
  ConfigurableCrudColumn,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import type { DataViewerDialogData } from '../../shared/data-viewer-dialog/data-viewer-dialog';

export type EquipmentKind = 'Vendor' | 'Model';
export const equipmentEndpoint = (kind: EquipmentKind) =>
  kind === 'Vendor' ? 'network/equipment-vendors' : 'network/equipment-models';
export const isTenantEquipment = (kind: EquipmentKind, row: ConfigurableCrudRecord) =>
  row[`Equipment${kind}Origin`] === 'tenant';

/** Keep the canonical tenant form/quick-create identity while listing the unified projection. */
export function equipmentRow(
  kind: EquipmentKind,
  row: ConfigurableCrudRecord,
): ConfigurableCrudRecord {
  const target = kind === 'Vendor' ? 'Vendor' : 'VendorModel';
  const result = { ...row };
  for (const field of ['UUID', 'Name', 'Website', 'Status', 'Type'])
    result[`${target}${field}`] = row[`Equipment${kind}${field}`];
  result[kind === 'Vendor' ? 'IveRevision' : 'IvmRevision'] = row[`Equipment${kind}Revision`];
  if (kind === 'Model') result['VendorName'] = row['EquipmentVendorName'];
  return result;
}

export function equipmentColumns(kind: EquipmentKind): ConfigurableCrudColumn[] {
  return [
    {
      id: 'origin',
      label: 'network.equipment.origin',
      field: `Equipment${kind}Origin`,
      kind: 'status',
      value: (row, t) =>
        t(isTenantEquipment(kind, row) ? 'network.equipment.tenant' : 'network.equipment.system'),
      chipClass: () => 'chip-queued',
    },
    ...(kind === 'Model'
      ? [
          {
            id: 'endOfSupport',
            label: 'network.model.endOfSupport',
            field: 'EquipmentModelEndOfSupport',
            sortable: false,
            kind: 'status' as const,
            value: (row: ConfigurableCrudRecord, t: (key: string) => string) =>
              equipmentModelEol(row)
                ? t('network.model.eol')
                : textValue(row['EquipmentModelEndOfSupport']) || '—',
            chipClass: (_value: unknown, row: ConfigurableCrudRecord) =>
              equipmentModelEol(row) ? 'chip-failed' : 'chip-queued',
          },
        ]
      : []),
    {
      id: 'visibility',
      sortable: false,
      label: 'network.equipment.visibility',
      field: `Equipment${kind}Hidden`,
      value: (row, t) =>
        isTenantEquipment(kind, row)
          ? '—'
          : t(
              Number(row[`Equipment${kind}Hidden`]) === 1
                ? 'network.equipment.hidden'
                : 'network.equipment.visible',
            ),
    },
  ];
}

export function equipmentDetails(
  kind: EquipmentKind,
  row: ConfigurableCrudRecord,
): DataViewerDialogData {
  return {
    title: kind === 'Vendor' ? 'network.vendors' : 'network.vendorModels',
    description: 'network.equipment.help',
    details: [
      { label: 'Name', value: row[`Equipment${kind}Name`] },
      { label: 'Code', value: row[`Equipment${kind}Code`] },
      ...(kind === 'Vendor'
        ? [{ label: 'Website', value: row['EquipmentVendorWebsite'] }]
        : [
            { label: 'Vendor', value: row['EquipmentVendorName'] },
            ...[
              'PartNumber',
              'DefaultVendorType',
              'EndOfSale',
              'EndOfSupport',
              'DiscoveryAliases',
            ].map((field) => ({
              label: `network.model.${field[0].toLowerCase()}${field.slice(1)}`,
              value: row[`EquipmentModel${field}`] ?? row[`Icm${field}`],
            })),
            {
              label: 'Type',
              value: `network.modelType.${row['EquipmentModelType']}`,
              translate: true,
            },
          ]),
    ],
  };
}

export function equipmentActions(
  kind: EquipmentKind,
  canWrite: boolean,
  view: (row: ConfigurableCrudRecord) => void,
): ConfigurableCrudRowAction[] {
  const system = (row: ConfigurableCrudRecord) => row[`Equipment${kind}Origin`] === 'system';
  return [
    { key: 'system-details', label: 'View', icon: 'visibility', visible: system, run: view },
    ...[true, false].map((hidden): ConfigurableCrudRowAction => ({
      key: hidden ? 'hide' : 'show',
      label: hidden ? 'network.equipment.hide' : 'network.equipment.show',
      icon: hidden ? 'visibility_off' : 'visibility',
      visible: (row) =>
        canWrite && system(row) && (Number(row[`Equipment${kind}Hidden`]) === 1) !== hidden,
      request: {
        method: 'put',
        endpoint: (row) =>
          `${equipmentEndpoint(kind)}/${encodeURIComponent(String(row[`Equipment${kind}UUID`]))}/visibility`,
        body: () => ({ hidden }),
        successMessage: 'network.equipment.visibilitySaved',
      },
    })),
  ];
}

/** These union endpoints order globally by name or origin, never just within the current page. */
export function equipmentSort(field: string, direction: string): Readonly<Record<string, string>> {
  return { sort: field.endsWith('Origin') ? 'origin' : 'name', sortDirection: direction };
}

/** Date-only lifecycle values are compared with today's local calendar date. */
export function equipmentModelEol(row: ConfigurableCrudRecord, today = new Date()): boolean {
  const date = textValue(row['EquipmentModelEndOfSupport']);
  const localDay = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date < localDay;
}

/** Scalar API values as text; objects never stringify to "[object Object]". */
function textValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}
