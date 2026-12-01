import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { sellerField, sellerFilter, commissionError } from '../commission-shared';

const config = defineCrud({
  endpoint: 'sale/commission-rules',
  uuidField: 'ScmUUID',
  pageTitle: 'Commission rules',
  pageDescription:
    'Commission percentages by seller, product or category, with optional validity dates.',
  createTitle: 'New commission rule',
  editTitle: 'Edit commission rule',
  bulkDelete: true,
  initialPageSize: 5,
  serverSidePagination: true,
  serverSideFiltering: true,
  // The API has no text-search parameter; use its seller and status filters.
  searchEnabled: false,
  listFilters: [sellerFilter],
  initialValues: {
    sellerUUID: '',
    productUUID: '',
    categoryUUID: '',
    percent: 0,
    validFrom: '',
    validUntil: '',
    status: 1,
    notes: '',
    revision: null,
  },
  fields: [
    { key: 'status', source: 'ScmStatus', label: 'Status', type: 'status', span: 1 },
    sellerField,
    {
      key: 'productUUID',
      source: 'SaleProductSprUUID',
      label: 'Product',
      type: 'search-select',
      span: 1,
      remoteLookup: { endpoint: 'sale/products', uuidField: 'SprUUID', labelField: 'SprName' },
    },
    {
      key: 'categoryUUID',
      source: 'SaleCategoryScaUUID',
      label: 'Category',
      type: 'search-select',
      span: 1,
      remoteLookup: { endpoint: 'sale/categories', uuidField: 'ScaUUID', labelField: 'ScaName' },
    },
    {
      key: 'percent',
      source: 'ScmPercent',
      label: 'Commission (%)',
      type: 'number',
      required: true,
      span: 1,
      help: 'From 0 to 100, with up to four decimal places.',
    },
    { key: 'validFrom', source: 'ScmValidFrom', label: 'Valid from', type: 'date', span: 1 },
    { key: 'validUntil', source: 'ScmValidUntil', label: 'Valid until', type: 'date', span: 1 },
    { key: 'revision', source: 'ScmRevision', label: 'Revision', hidden: true },
    {
      key: 'notes',
      source: 'ScmNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  columns: [
    {
      id: 'seller',
      field: 'SaleSellerSslUUID',
      label: 'Seller',
      kind: 'identity',
      uuidField: 'ScmUUID',
    },
    { id: 'product', field: 'SaleProductSprUUID', label: 'Product' },
    { id: 'category', field: 'SaleCategoryScaUUID', label: 'Category' },
    {
      id: 'percent',
      field: 'ScmPercent',
      label: 'Commission (%)',
      kind: 'number',
      maximumFractionDigits: 4,
    },
    { id: 'from', field: 'ScmValidFrom', label: 'Valid from' },
    { id: 'until', field: 'ScmValidUntil', label: 'Valid until' },
    { id: 'status', field: 'ScmStatus', label: 'Status', kind: 'status' },
  ],
  payload: (v, editing) => ({
    sellerUUID: v['sellerUUID'] || null,
    productUUID: v['productUUID'] || null,
    categoryUUID: v['categoryUUID'] || null,
    percent: Number(v['percent']),
    validFrom: v['validFrom'] || null,
    validUntil: v['validUntil'] || null,
    status: Number(v['status']),
    notes: String(v['notes'] ?? '').trim() || null,
    ...(editing ? { revision: Number(v['revision']) } : {}),
  }),
});

@Component({
  selector: 'app-commission-rules',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleCommissionRulesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const permissions = inject(AuthService).user()?.permissions ?? [];
    super({
      ...config,
      canCreate: hasEffectivePermission(permissions, 'tenant.sale.commission-rules.write'),
      canEdit: hasEffectivePermission(permissions, 'tenant.sale.commission-rules.write'),
      canDelete: hasEffectivePermission(permissions, 'tenant.sale.commission-rules.delete'),
    });
  }

  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return `${super.deleteUrlFor(row)}?revision=${Number(row['ScmRevision'])}`;
  }

  protected override validatePayload(v: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(v)) return false;
    if (v['productUUID'] && v['categoryUUID'])
      return this.rejectField('categoryUUID', 'Select a product or a category, never both.');
    if (!v['productUUID'] && !v['categoryUUID'] && !v['sellerUUID'])
      return this.rejectField(
        'sellerUUID',
        'Select a seller for a rule without product or category.',
      );
    const percent = Number(v['percent']);
    if (
      !Number.isFinite(percent) ||
      percent < 0 ||
      percent > 100 ||
      Math.abs(percent * 10000 - Math.round(percent * 10000)) > 0.000001
    )
      return this.rejectField('percent', 'From 0 to 100, with up to four decimal places.');
    if (v['validFrom'] && v['validUntil'] && String(v['validFrom']) > String(v['validUntil']))
      return this.rejectField('validUntil', 'The end date must not precede the start date.');
    if (String(v['notes'] ?? '').length > 2000)
      return this.rejectField('notes', 'Use at most 2000 characters.');
    return true;
  }

  protected override errorMessage(error: unknown): string {
    return commissionError(error) || super.errorMessage(error);
  }
}
