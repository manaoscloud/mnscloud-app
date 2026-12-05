import { ActivatedRoute } from '@angular/router';
import { ACTIVE_MODEL_TYPES } from '../../network/network-catalog-selection';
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
  listUrl: equipmentEndpoint('Model'),
  listQuery: { includeHidden: '1' },
  serverSideFiltering: true,
  canEditRow: (row) => isTenantEquipment('Model', row),
  canDeleteRow: (row) => isTenantEquipment('Model', row),
  canSelectRow: (row) => isTenantEquipment('Model', row),
  serverSidePagination: true,
  serverSideSorting: true,
  sortQuery: equipmentSort,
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
      rowAction: 'system-details',
    },
    ...equipmentColumns('Model'),
    {
      id: 'type',
      sortable: false,
      label: 'Type',
      field: 'VendorModelType',
      value: (row, t) => t(`network.modelType.${row['VendorModelType']}`),
    },
    { id: 'vendor', sortable: false, label: 'Vendor', field: 'VendorName' },
    { id: 'status', sortable: false, label: 'Status', field: 'VendorModelStatus', kind: 'status' },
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
    const activeEquipmentOnly =
      inject(ActivatedRoute).snapshot.data['activeEquipmentOnly'] === true;
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    super({
      ...config,
      fields: activeEquipmentOnly
        ? config.fields.map((field) => {
            if (field.key === 'vendorUUID' || field.key === 'status')
              return { ...field, disabledWhen: () => true };
            if (field.key === 'type')
              return {
                ...field,
                options: modelTypes.filter((option) =>
                  ACTIVE_MODEL_TYPES.some((type) => type === option.value),
                ),
              };
            return field;
          })
        : config.fields,
      canCreate: can('write'),
      canEdit: can('write'),
      canDelete: can('delete'),
      rowActions: equipmentActions('Model', can('write'), (row) => {
        void this.showSystemDetails(row, dialog, destroyRef);
      }),
    });
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    signal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    return (await super.fetchItems(filters, signal)).map((row) => equipmentRow('Model', row));
  }

  private async showSystemDetails(
    row: ConfigurableCrudRecord,
    dialog: MatDialog,
    destroyRef: DestroyRef,
  ): Promise<void> {
    const current = this.captureSaveContext();
    const context = this.parameters.contextKey();
    try {
      const response = await this.api.get<{ data: { item: ConfigurableCrudRecord } }>(
        `network/catalog-models/${encodeURIComponent(String(row['EquipmentModelUUID']))}`,
      );
      if (!current() || context !== this.parameters.contextKey() || destroyRef.destroyed) return;
      const item = response.data?.item;
      if (!item || item['IcmUUID'] !== row['EquipmentModelUUID']) return;
      const binding = openDataViewerDialog(dialog, equipmentDetails('Model', { ...row, ...item }));
      destroyRef.onDestroy(() => binding.ref.close());
    } catch {
      /* ApiService reports failed reads. */
    }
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
        `${this.config.endpoint}/${encodeURIComponent(String(row['VendorModelUUID']))}`,
      );
      if (
        !current() ||
        generation !== this.editGeneration ||
        context !== this.parameters.contextKey()
      )
        return;
      const item = response.data?.item;
      if (item?.['VendorModelUUID'] !== row['VendorModelUUID']) {
        this.snack.error(this.t('Unable to load records. Use Refresh to try again.'));
        return;
      }
      super.startEdit({ ...item, EquipmentModelOrigin: 'tenant' });
    } catch {
      /* ApiService reports the failed read; never open an incomplete projection. */
    }
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      status: Number(payload['status']),
      catalogModelUUID: payload['catalogModelUUID'] || null,
    };
  }
}
