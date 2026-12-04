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

const config = defineCrud({
  endpoint: 'network/vendors',
  uuidField: 'VendorUUID',
  serverSidePagination: true,
  serverSideSorting: true,
  deletePayload: (row) => ({ revision: Number(row['IveRevision']) }),
  bulkDeletePayload: (rows) => ({
    revisions: Object.fromEntries(
      rows.map((row) => [String(row['VendorUUID']), Number(row['IveRevision'])]),
    ),
  }),
  pageTitle: 'network.vendors',
  pageDescription: 'network.vendorsDescription',
  bulkDelete: true,
  initialValues: {
    status: 1,
    name: '',
    supplierUUID: '',
    catalogVendorUUID: '',
    website: '',
    supportEmail: '',
    supportPhone: '',
    notes: '',
  },
  columns: [
    { id: 'name', label: 'Name', field: 'VendorName', uuidField: 'VendorUUID', kind: 'identity' },
    { id: 'supplier', label: 'Supplier', field: 'SupplierName' },
    { id: 'website', label: 'Website', field: 'VendorWebsite' },
    { id: 'supportEmail', label: 'Support Email', field: 'VendorSupportEmail' },
    { id: 'status', label: 'Status', field: 'VendorStatus', kind: 'status' },
  ],
  fields: [
    { key: 'revision', source: 'IveRevision', label: 'Revision', type: 'number', hidden: true },
    { key: 'status', source: 'VendorStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'VendorName', label: 'Name', required: true, span: 1 },
    {
      key: 'supplierUUID',
      source: 'SupplierUUID',
      label: 'Supplier',
      type: 'search-select',
      remoteLookup: {
        endpoint: 'registry/suppliers',
        uuidField: 'SupplierUUID',
        labelField: 'Name',
      },
      quickCreate: quickCreateFor('RegSupplierRsuUUID'),
      span: 1,
    },
    {
      key: 'catalogVendorUUID',
      source: 'CatalogVendorUUID',
      label: 'isp.catalogVendor',
      help: 'isp.catalogVendorHelp',
      type: 'search-select',
      remoteLookup: {
        endpoint: 'network/catalog-vendors',
        uuidField: 'IcvUUID',
        labelField: 'IcvName',
        selectedLabelField: 'CatalogVendorName',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'The Network catalog is platform data managed by the master in the platform area.',
      span: 1,
    },
    { key: 'website', source: 'VendorWebsite', label: 'Website', span: 1 },
    {
      key: 'supportEmail',
      source: 'VendorSupportEmail',
      label: 'Support Email',
      type: 'email',
      span: 1,
    },
    {
      key: 'supportPhone',
      source: 'VendorSupportPhone',
      label: 'Support Phone',
      type: 'phone',
      span: 1,
    },
    {
      key: 'notes',
      source: 'VendorNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
});

@Component({
  selector: 'app-isp-vendor',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspVendorPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const permissions = inject(AuthService).user()?.permissions ?? [];
    const can = (action: string) =>
      hasEffectivePermission(permissions, `tenant.network.vendors.${action}`);
    super({ ...config, canCreate: can('write'), canEdit: can('write'), canDelete: can('delete') });
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      supplierUUID: payload['supplierUUID'] || null,
      catalogVendorUUID: payload['catalogVendorUUID'] || null,
      status: Number(payload['status']),
    };
  }
}
