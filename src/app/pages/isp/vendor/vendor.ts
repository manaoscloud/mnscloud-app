import { MatDialog } from '@angular/material/dialog';
import { openDataViewerDialog } from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import {
  equipmentSort,
  equipmentActions,
  equipmentColumns,
  equipmentDetails,
  equipmentEndpoint,
  equipmentRow,
  isTenantEquipment,
} from '../../network/network-equipment';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { Component, DestroyRef, inject } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

const config = defineCrud({
  endpoint: 'network/vendors',
  uuidField: 'VendorUUID',
  listUrl: equipmentEndpoint('Vendor'),
  listQuery: { includeHidden: '1' },
  serverSideFiltering: true,
  canEditRow: (row) => isTenantEquipment('Vendor', row),
  canDeleteRow: (row) => isTenantEquipment('Vendor', row),
  canSelectRow: (row) => isTenantEquipment('Vendor', row),
  serverSidePagination: true,
  serverSideSorting: true,
  sortQuery: equipmentSort,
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
    {
      id: 'name',
      label: 'Name',
      field: 'VendorName',
      uuidField: 'VendorUUID',
      kind: 'identity',
      rowAction: 'system-details',
    },
    ...equipmentColumns('Vendor'),
    { id: 'supplier', sortable: false, label: 'Supplier', field: 'SupplierName' },
    { id: 'website', sortable: false, label: 'Website', field: 'VendorWebsite' },
    { id: 'supportEmail', sortable: false, label: 'Support Email', field: 'VendorSupportEmail' },
    { id: 'status', sortable: false, label: 'Status', field: 'VendorStatus', kind: 'status' },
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
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    super({
      ...config,
      canCreate: can('write'),
      canEdit: can('write'),
      canDelete: can('delete'),
      rowActions: equipmentActions('Vendor', can('write'), (row) => {
        const binding = openDataViewerDialog(dialog, equipmentDetails('Vendor', row));
        destroyRef.onDestroy(() => binding.ref.close());
      }),
    });
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    signal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    return (await super.fetchItems(filters, signal)).map((row) => equipmentRow('Vendor', row));
  }

  private editGeneration = 0;

  override startCreate(): void {
    this.editGeneration++;
    super.startCreate();
  }

  override startEdit(row: ConfigurableCrudRecord): void {
    void this.loadForEdit(row);
  }

  private async loadForEdit(row: ConfigurableCrudRecord): Promise<void> {
    if (!this.canEditRow(row)) return;
    const current = this.captureSaveContext();
    const context = this.parameters.contextKey();
    const generation = ++this.editGeneration;
    try {
      const response = await this.api.get<{ data: { item: ConfigurableCrudRecord } }>(
        `${this.config.endpoint}/${encodeURIComponent(String(row['VendorUUID']))}`,
      );
      if (
        !current() ||
        generation !== this.editGeneration ||
        context !== this.parameters.contextKey()
      )
        return;
      const item = response.data?.item;
      if (item?.['VendorUUID'] !== row['VendorUUID']) {
        this.snack.error(this.t('Unable to load records. Use Refresh to try again.'));
        return;
      }
      super.startEdit({ ...item, EquipmentVendorOrigin: 'tenant' });
    } catch {
      /* ApiService reports the failed read; never open an incomplete projection. */
    }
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
