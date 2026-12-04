import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { Component, inject } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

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
  endpoint: 'network/vendor-models',
  uuidField: 'VendorModelUUID',
  serverSidePagination: true,
  serverSideSorting: true,
  deletePayload: (row) => ({ revision: Number(row['IvmRevision']) }),
  bulkDeletePayload: (rows) => ({
    revisions: Object.fromEntries(
      rows.map((row) => [String(row['VendorModelUUID']), Number(row['IvmRevision'])]),
    ),
  }),
  pageTitle: 'network.vendorModels',
  pageDescription: 'network.vendorModelsDescription',
  bulkDelete: true,
  initialValues: {
    status: 1,
    vendorUUID: '',
    name: '',
    type: 'OLT',
    catalogModelUUID: '',
    notes: '',
  },
  columns: [
    {
      id: 'name',
      label: 'Model',
      field: 'VendorModelName',
      uuidField: 'VendorModelUUID',
      kind: 'identity',
    },
    {
      id: 'type',
      label: 'Type',
      field: 'VendorModelType',
      value: (row, t) => t(`network.modelType.${row['VendorModelType']}`),
    },
    { id: 'vendor', label: 'Vendor', field: 'VendorName' },
    { id: 'status', label: 'Status', field: 'VendorModelStatus', kind: 'status' },
  ],
  fields: [
    { key: 'revision', source: 'IvmRevision', label: 'Revision', type: 'number', hidden: true },
    { key: 'status', source: 'VendorModelStatus', label: 'Status', type: 'status', span: 1 },
    {
      key: 'vendorUUID',
      source: 'VendorUUID',
      label: 'Vendor',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'network/vendors',
        uuidField: 'VendorUUID',
        labelField: 'VendorName',
      },
      quickCreate: quickCreateFor('IspVendorIveUUID'),
      span: 1,
    },
    { key: 'name', source: 'VendorModelName', label: 'Model', required: true, span: 1 },
    {
      key: 'type',
      source: 'VendorModelType',
      label: 'Type',
      type: 'select',
      required: true,
      options: modelTypes,
      translateOptions: true,
      span: 1,
    },
    {
      key: 'catalogModelUUID',
      source: 'CatalogModelUUID',
      label: 'isp.catalogModel',
      help: 'isp.catalogModelHelp',
      type: 'search-select',
      remoteLookup: {
        parameters: { type: 'type' },
        endpoint: 'network/catalog-models',
        uuidField: 'IcmUUID',
        labelField: 'IcmName',
        selectedLabelField: 'CatalogModelName',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'The Network catalog is platform data managed by the master in the platform area.',
      span: 1,
    },
    {
      key: 'notes',
      source: 'VendorModelNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
});

@Component({
  selector: 'app-isp-vendor-model',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspVendorModelPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const permissions = inject(AuthService).user()?.permissions ?? [];
    const can = (action: string) =>
      hasEffectivePermission(permissions, `tenant.network.vendor-models.${action}`);
    super({ ...config, canCreate: can('write'), canEdit: can('write'), canDelete: can('delete') });
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      status: Number(payload['status']),
      catalogModelUUID: payload['catalogModelUUID'] || null,
    };
  }
}
