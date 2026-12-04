import type { ConfigurableCrudField } from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { quickCreateFor } from '../../shared/crud/configurable-crud/quick-create';
import { ACTIVE_MODEL_TYPES } from './network-catalog-selection';

/** Explicit route scope, including quick-create; platform devices never query tenant catalogs. */
export function deviceCatalogFields(platform: boolean): ConfigurableCrudField[] {
  const vendorKey = platform ? 'catalogVendorUUID' : 'vendorUUID';
  return [
    {
      key: vendorKey,
      source: platform ? 'IspCatalogVendorIcvUUID' : 'IspVendorIveUUID',
      label: 'network.manufacturer',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: platform ? 'system/network/catalog-vendors?status=1' : 'network/vendors?status=1',
        uuidField: platform ? 'IcvUUID' : 'VendorUUID',
        labelField: platform ? 'IcvName' : 'VendorName',
        selectedLabelField: platform ? 'IcvName' : 'IveName',
      },
      quickCreate: quickCreateFor(platform ? 'IspCatalogVendorIcvUUID' : 'IspVendorIveUUID'),
    },
    {
      key: platform ? 'catalogModelUUID' : 'vendorModelUUID',
      source: platform ? 'IspCatalogModelIcmUUID' : 'IspVendorModelIvmUUID',
      label: 'network.equipmentModel',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: platform
          ? 'system/network/catalog-models?status=1'
          : 'network/vendor-models?status=1',
        uuidField: platform ? 'IcmUUID' : 'VendorModelUUID',
        labelField: platform ? 'IcmName' : 'VendorModelName',
        selectedLabelField: platform ? 'IcmName' : 'IvmName',
        parameters: { vendorUUID: vendorKey },
        accept: (row) =>
          ACTIVE_MODEL_TYPES.some((type) => type === row[platform ? 'IcmType' : 'VendorModelType']),
      },
      quickCreate: {
        ...quickCreateFor(platform ? 'IspCatalogModelIcmUUID' : 'IspVendorModelIvmUUID'),
        initialValues: ({ values }) => ({ vendorUUID: values[vendorKey] }),
        enabled: ({ values }) => Boolean(values[vendorKey]),
      },
    },
  ];
}
