import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import {
  ispNetworkDeviceColumns,
  ispNetworkDeviceField,
  ispSyncNetworkDeviceAction,
} from '../isp-network-bridge';

const config = defineCrud({
  endpoint: 'isp/olts',
  uuidField: 'IolUUID',
  serverSidePagination: true,
  serverSideSorting: true,
  deletePayload: (row) => ({ revision: Number(row['IolRevision']) }),
  bulkDeletePayload: (rows) => ({
    revisions: Object.fromEntries(
      rows.map((row) => [String(row['IolUUID']), Number(row['IolRevision'])]),
    ),
  }),
  pageTitle: 'OLT',
  pageDescription: 'Optical Line Terminals mapped to each POP.',
  bulkDelete: true,
  initialValues: {
    status: 1,
    popUUID: '',
    name: '',
    ip: '',
    vendorUUID: '',
    vendorModelUUID: '',
    networkDeviceUUID: '',
    notes: '',
  },
  columns: [
    { id: 'name', label: 'Name', field: 'IolName', uuidField: 'IolUUID', kind: 'identity' },
    { id: 'ip', label: 'IP', field: 'IolIp' },
    { id: 'vendor', label: 'Vendor', field: 'IolVendorName' },
    { id: 'model', label: 'Model', field: 'IolVendorModelName' },
    { id: 'pop', label: 'POP', field: 'IppName' },
    ...ispNetworkDeviceColumns(),
    { id: 'status', label: 'Status', field: 'IolStatus', kind: 'status' },
  ],
  rowActions: [ispSyncNetworkDeviceAction('olts', 'IolUUID', 'IolRevision')],
  fields: [
    { key: 'revision', source: 'IolRevision', label: 'Revision', type: 'number', hidden: true },
    { key: 'status', source: 'IolStatus', label: 'Status', type: 'status', span: 1 },
    {
      key: 'popUUID',
      source: 'IspPopIppUUID',
      label: 'POP',
      type: 'search-select',
      required: true,
      remoteLookup: { endpoint: 'isp/pops', uuidField: 'IppUUID', labelField: 'IppName' },
      span: 1,
    },
    { key: 'name', source: 'IolName', label: 'Name', required: true, span: 1 },
    { key: 'ip', source: 'IolIp', label: 'IP', required: true, span: 1 },
    {
      key: 'vendorUUID',
      source: 'IspVendorIveUUID',
      label: 'Vendor',
      type: 'search-select',
      required: true,
      remoteLookup: { endpoint: 'isp/vendors', uuidField: 'VendorUUID', labelField: 'VendorName' },
      span: 1,
    },
    {
      key: 'vendorModelUUID',
      source: 'IspVendorModelIvmUUID',
      label: 'Model',
      type: 'search-select',
      required: true,
      remoteLookup: {
        parameters: { vendorUUID: 'vendorUUID' },
        endpoint: 'isp/vendor-models?type=OLT',
        uuidField: 'VendorModelUUID',
        labelField: 'VendorModelName',
      },
      span: 1,
    },
    ispNetworkDeviceField(),
    {
      key: 'notes',
      source: 'IolNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
});

@Component({
  selector: 'app-isp-olt',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspOltPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      status: Number(payload['status']),
      networkDeviceUUID: payload['networkDeviceUUID'] || null,
    };
  }
}
