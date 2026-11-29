import { Component, inject } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { BillingProduct, BillingService } from '../../shared/billing.service';
import {
  BILLING_STATUS_OPTIONS,
  BillingLookupState,
  YES_NO_OPTIONS,
  cleanPayload,
  numberOrNull,
} from '../../shared/billing-crud';

const PRODUCT_PAYLOAD_KEYS = [
  'code',
  'name',
  'notes',
  'salesMode',
  'isPublic',
  'publicSlug',
  'publicName',
  'publicSummary',
  'publicDescription',
  'publicSortOrder',
  'status',
] as const;

const SALES_MODE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'STANDALONE', label: 'Individual sale only' },
  { value: 'PACKAGE_ONLY', label: 'Package inclusion only' },
  { value: 'BOTH', label: 'Individual sale and package inclusion' },
];

const PRODUCT_CONFIG: ConfigurableCrudConfig = {
  endpoint: 'system/billing/products',
  uuidField: 'BprUUID',
  pageTitle: 'Billing products',
  pageDescription: 'Configure commercial products from official tenant-eligible definitions.',
  createTitle: 'New billing product',
  editTitle: 'Edit billing product',
  dialogDescription: 'Maintain commercial details. Access scope is defined by the official code.',
  searchPlaceholder: 'Search',
  emptyLabel: 'No billing products found.',
  deleteTitle: 'Delete billing product',
  deleteMessage: 'Delete this billing product?',
  deleteSelectedTitle: 'Delete selected billing products',
  deleteSelectedMessage: 'Delete {count} selected billing products?',
  savedMessage: 'Billing product saved successfully.',
  deletedMessage: 'Billing product deleted successfully.',
  deleteFailedMessage: 'Failed to delete billing product.',
  bulkDelete: 'per-row',
  serverSidePagination: true,
  ...BILLING_STATUS_OPTIONS,
  initialValues: {
    code: '',
    name: '',
    notes: '',
    salesMode: 'BOTH',
    isPublic: 0,
    publicSlug: '',
    publicName: '',
    publicSummary: '',
    publicDescription: '',
    publicSortOrder: 1000,
    status: 1,
  },
  columns: [
    { id: 'name', label: 'Name', kind: 'identity', field: 'BprName', uuidField: 'BprUUID' },
    { id: 'code', label: 'Code', field: 'BprCode' },
    { id: 'module', label: 'Module', field: 'BprModule' },
    { id: 'scope', label: 'Billing scope', field: 'BprBillingScope' },
    {
      id: 'salesMode',
      label: 'Sales mode',
      field: 'BprSalesMode',
      value: (row, t) =>
        t(SALES_MODE_OPTIONS.find((option) => option.value === row['BprSalesMode'])?.label ?? ''),
    },
    { id: 'prices', label: 'Prices', field: 'ActivePrices' },
    { id: 'status', label: 'Status', kind: 'status', field: 'BprStatus', className: 'status-col' },
  ],
  fields: [
    {
      key: 'status',
      source: 'BprStatus',
      payloadKey: 'status',
      label: 'Status',
      type: 'status',
      span: 1,
      lineFillAfter: 3,
    },
    // wide-field: Record tab layout decided by user (2026-11-25): Status on line 1, Code (2) + Sales mode (1) + Name (1) on line 2.
    {
      key: 'code',
      source: 'BprCode',
      payloadKey: 'code',
      label: 'Code',
      type: 'search-select',
      required: true,
      span: 2,
      wideField: true,
      breakBefore: true,
      hiddenWhen: ({ editing }) => editing,
    },
    {
      key: 'salesMode',
      source: 'BprSalesMode',
      payloadKey: 'salesMode',
      label: 'Sales mode',
      type: 'select',
      options: SALES_MODE_OPTIONS,
      required: true,
      span: 1,
    },
    {
      key: 'name',
      source: 'BprName',
      payloadKey: 'name',
      label: 'Name',
      required: true,
      span: 1,
    },
    {
      key: 'isPublic',
      source: 'BprIsPublic',
      payloadKey: 'isPublic',
      label: 'Public',
      type: 'select',
      options: YES_NO_OPTIONS,
      tab: 'public',
      span: 1,
      lineFillAfter: 3,
    },
    {
      key: 'publicName',
      source: 'BprPublicName',
      payloadKey: 'publicName',
      label: 'Public name',
      tab: 'public',
      span: 1,
      breakBefore: true,
    },
    {
      key: 'publicSlug',
      source: 'BprPublicSlug',
      payloadKey: 'publicSlug',
      label: 'Public slug',
      tab: 'public',
      span: 1,
    },
    {
      key: 'publicSortOrder',
      source: 'BprPublicSortOrder',
      payloadKey: 'publicSortOrder',
      label: 'Public sort order',
      type: 'number',
      tab: 'public',
      span: 1,
    },
    {
      key: 'publicSummary',
      source: 'BprPublicSummary',
      payloadKey: 'publicSummary',
      label: 'Public summary',
      tab: 'public',
      span: 1,
    },
    {
      key: 'publicDescription',
      source: 'BprPublicDescription',
      payloadKey: 'publicDescription',
      label: 'Public description',
      type: 'textarea',
      tab: 'public',
      span: 4,
      breakBefore: true,
    },
    {
      key: 'notes',
      source: 'BprNotes',
      payloadKey: 'notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
};

@Component({
  selector: 'app-billing-system-products',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class BillingSystemProductsPage extends ConfigurableCrudPageBase<
  BillingProduct & ConfigurableCrudRecord
> {
  private readonly billing = inject(BillingService);
  private readonly lookups = new BillingLookupState(this.billing);

  constructor() {
    super(PRODUCT_CONFIG);
    void this.lookups.load();
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    if (key === 'code') return this.lookups.productDefinitionCodeOptions();
    return [];
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const next = cleanPayload(payload, PRODUCT_PAYLOAD_KEYS);
    next['publicSortOrder'] = numberOrNull(next['publicSortOrder']);
    return next;
  }

  protected override onFieldValueChanged(key: string, value: unknown): void {
    if (key !== 'code' || this.editingRecord()) return;
    const definition = this.lookups.productDefinition(value);
    if (definition?.BpdName) this.patchFormValues({ name: definition.BpdName });
  }
}
