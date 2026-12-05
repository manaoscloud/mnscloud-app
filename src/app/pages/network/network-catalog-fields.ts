import type { ConfigurableCrudField } from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { quickCreateFor } from '../../shared/crud/configurable-crud/quick-create';
import {
  ACTIVE_MODEL_TYPES,
  equipmentSelection,
  equipmentSelectionFromRecord,
  deviceVendorLabel,
  deviceModelLabel,
} from './network-catalog-selection';
import { suggestedDeviceClass, type NetworkTaxonomy } from './network-taxonomy';

/** Explicit route scope, including quick-create; platform devices never query tenant catalogs. */
export function deviceCatalogFields(
  platform: boolean,
  taxonomy: () => NetworkTaxonomy | undefined = () => undefined,
): ConfigurableCrudField[] {
  if (!platform) return tenantDeviceCatalogFields(taxonomy);
  const vendorKey = 'catalogVendorUUID';
  return [
    {
      key: vendorKey,
      source: 'IspCatalogVendorIcvUUID',
      label: 'network.manufacturer',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'system/network/catalog-vendors?status=1',
        uuidField: 'IcvUUID',
        labelField: 'IcvName',
        selectedLabelField: 'IcvName',
      },
      quickCreate: quickCreateFor('IspCatalogVendorIcvUUID'),
    },
    {
      key: 'catalogModelUUID',
      source: 'IspCatalogModelIcmUUID',
      label: 'network.equipmentModel',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'system/network/catalog-models?status=1',
        uuidField: 'IcmUUID',
        labelField: 'IcmName',
        selectedLabelField: 'IcmName',
        parameters: { vendorUUID: vendorKey },
        fill: { deviceClass: 'SuggestedDeviceClass' },
        fillReplacesCreateDefault: true,
        mapItem: (row) => ({
          ...row,
          SuggestedDeviceClass: suggestedDeviceClass(taxonomy(), row['IcmType']),
        }),
        accept: (row) => ACTIVE_MODEL_TYPES.some((type) => type === row['IcmType']),
      },
      quickCreate: {
        ...quickCreateFor('IspCatalogModelIcmUUID'),
        initialValues: ({ values }) => ({ vendorUUID: values[vendorKey] }),
        enabled: ({ values }) => Boolean(values[vendorKey]),
      },
    },
  ];
}

export function tenantDeviceCatalogFields(
  taxonomy: () => NetworkTaxonomy | undefined = () => undefined,
): ConfigurableCrudField[] {
  return [
    {
      key: 'equipmentVendor',
      source: 'IspVendorIveUUID',
      fromRecord: (_value, row) => equipmentSelectionFromRecord(row),
      label: 'network.manufacturer',
      help: 'network.equipment.help',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'network/equipment-vendors?status=1',
        uuidField: 'EquipmentSelection',
        labelField: 'EquipmentVendorName',
        mapItem: (row) => ({
          ...row,
          EquipmentSelection:
            row['EquipmentVendorOrigin'] === 'system'
              ? `system:${row['EquipmentVendorUUID']}`
              : row['EquipmentVendorUUID'],
        }),
        description: (row, t) =>
          row['EquipmentVendorOrigin'] === 'system' ? t('network.equipment.system') : '',
        selectedLabel: deviceVendorLabel,
      },
      quickCreate: quickCreateFor('IspVendorIveUUID'),
    },
    {
      key: 'equipmentModel',
      source: 'IspVendorModelIvmUUID',
      fromRecord: (_value, row) => equipmentSelectionFromRecord(row, true),
      label: 'network.equipmentModel',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'network/equipment-models?status=1',
        uuidField: 'EquipmentSelection',
        labelField: 'EquipmentModelName',
        fill: { vendorType: 'SuggestedVendorType', deviceClass: 'SuggestedDeviceClass' },
        fillReplacesCreateDefault: true,
        mapItem: (row) => ({
          ...row,
          SuggestedDeviceClass: suggestedDeviceClass(taxonomy(), row['EquipmentModelType']),
          SuggestedVendorType:
            row['EquipmentModelOrigin'] === 'system'
              ? row['EquipmentModelDefaultVendorType']
              : null,
          EquipmentSelection:
            row['EquipmentModelOrigin'] === 'system'
              ? `system:${row['EquipmentModelUUID']}`
              : row['EquipmentModelUUID'],
        }),
        description: (row, t) =>
          row['EquipmentModelOrigin'] === 'system' ? t('network.equipment.system') : '',
        selectedLabel: deviceModelLabel,
        parameters: { vendorUUID: 'equipmentVendor', vendorOrigin: 'equipmentVendor' },
        parameterValue: (parameter, value) => {
          const selection = equipmentSelection(value);
          return selection.uuid
            ? parameter === 'vendorOrigin'
              ? selection.origin
              : selection.uuid
            : '';
        },
        accept: (row) => ACTIVE_MODEL_TYPES.some((type) => type === row['EquipmentModelType']),
      },
      quickCreate: {
        ...quickCreateFor('IspVendorModelIvmUUID'),
        routeData: { scope: 'tenant', activeEquipmentOnly: true },
        initialValues: ({ values }) => ({
          vendorUUID: equipmentSelection(values['equipmentVendor']).uuid,
          type: 'ROUTER',
        }),
        enabled: ({ values }) => {
          const vendor = equipmentSelection(values['equipmentVendor']);
          return Boolean(vendor.uuid) && vendor.origin === 'tenant';
        },
      },
    },
  ];
}
