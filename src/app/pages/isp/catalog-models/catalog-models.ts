import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import {
  ispCatalogCodeField,
  ispCatalogHeadFields,
  ispCatalogListOptions,
  ispCatalogNotesField,
  ispCatalogPayload,
} from '../catalog-crud';

const modelTypes = [
  'OLT',
  'ONU',
  'NAS',
  'CPE',
  'OPTICAL_CABLE',
  'UTP_CABLE',
  'SPLITTER',
  'ROUTER',
  'SWITCH',
  'FIREWALL',
  'AP',
].map((value) => ({ value, label: `network.modelType.${value}` }));

const config = defineCrud({
  endpoint: 'system/network/catalog-models',
  uuidField: 'IcmUUID',
  ...ispCatalogListOptions('Icm'),
  pageTitle: 'isp.catalogModels',
  pageDescription: 'isp.catalogModelsDescription',
  initialValues: {
    status: 1,
    vendorUUID: '',
    code: '',
    name: '',
    type: 'OLT',
    partNumber: '',
    defaultVendorType: '',
    endOfSale: '',
    endOfSupport: '',
    discoveryAliases: '',
    oltDriver: '',
    tr069: 0,
    notes: '',
  },
  // Vendor and code are fixed at creation.
  payload: (values, editing) => ({
    ...ispCatalogPayload(
      values,
      editing,
      ['vendorUUID', 'code'],
      [
        'oltDriver',
        'partNumber',
        'defaultVendorType',
        'endOfSale',
        'endOfSupport',
        'discoveryAliases',
      ],
    ),
    tr069: Number(values['tr069'] ?? 0),
  }),
  columns: [
    { id: 'name', label: 'Model', field: 'IcmName', uuidField: 'IcmUUID', kind: 'identity' },
    { id: 'code', label: 'Code', field: 'IcmCode', translateValue: false },
    {
      id: 'type',
      label: 'Type',
      field: 'IcmType',
      value: (row, t) => t(`network.modelType.${row['IcmType']}`),
    },
    { id: 'vendor', label: 'Vendor', field: 'IcvName' },
    { id: 'status', label: 'Status', field: 'IcmStatus', kind: 'status' },
  ],
  fields: [
    ...ispCatalogHeadFields('Icm'),
    {
      key: 'vendorUUID',
      source: 'IspCatalogVendorIcvUUID',
      label: 'Vendor',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'system/network/catalog-vendors',
        uuidField: 'IcvUUID',
        labelField: 'IcvName',
      },
      quickCreate: quickCreateFor('IspCatalogVendorIcvUUID'),
      span: 1,
      disabledWhen: ({ editing }) => editing,
    },
    ispCatalogCodeField('Icm'),
    { key: 'name', source: 'IcmName', label: 'Model', required: true, span: 1 },
    {
      key: 'type',
      source: 'IcmType',
      label: 'Type',
      type: 'select',
      required: true,
      options: modelTypes,
      translateOptions: true,
      span: 1,
    },
    { key: 'oltDriver', source: 'IcmOltDriver', label: 'isp.oltDriver', span: 1 },
    {
      key: 'tr069',
      source: 'IcmTr069',
      label: 'isp.tr069',
      type: 'select',
      translateOptions: true,
      options: [
        { value: 0, label: 'No' },
        { value: 1, label: 'Yes' },
      ],
      span: 1,
    },
    { key: 'partNumber', source: 'IcmPartNumber', label: 'network.model.partNumber', span: 1 },
    {
      key: 'defaultVendorType',
      source: 'IcmDefaultVendorType',
      label: 'network.model.defaultVendorType',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'system/network/device-types',
        searchEnabled: false,
        uuidField: 'code',
        labelField: 'label',
      },
      quickCreate: false,
      quickCreateExemptReason: 'Device adapters are provided by the API catalog.',
    },
    {
      key: 'endOfSale',
      source: 'IcmEndOfSale',
      label: 'network.model.endOfSale',
      type: 'date',
      span: 1,
    },
    {
      key: 'endOfSupport',
      source: 'IcmEndOfSupport',
      label: 'network.model.endOfSupport',
      type: 'date',
      span: 1,
    },
    {
      key: 'discoveryAliases',
      source: 'IcmDiscoveryAliases',
      label: 'network.model.discoveryAliases',
      help: 'network.model.discoveryAliasesHelp',
      type: 'textarea',
      rows: 4,
      span: 4,
    },
    ispCatalogNotesField('Icm'),
  ],
});

@Component({
  selector: 'app-isp-catalog-models',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspCatalogModelsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
