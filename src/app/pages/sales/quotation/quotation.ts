import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

const statuses = [
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'canceled', label: 'Canceled' },
];

// Quotation items are a full child CRUD; the database recalculates the quotation totals
// whenever an item is created, updated or deleted.
function items(quotation: ConfigurableCrudRecord) {
  const quotationUUID = String(quotation['SaleQuotationUUID']);
  return defineCrud({
    endpoint: `sale/quotations/${quotationUUID}/items`,
    uuidField: 'SqiUUID',
    pageTitle: 'Items',
    pageDescription: 'Add products and pricing details.',
    bulkDelete: 'per-row',
    statusFilter: false,
    initialValues: { productUUID: '', description: '', quantity: 1, unitPrice: 0, discount: 0 },
    columns: [
      {
        id: 'product',
        label: 'Product',
        field: 'SaleProductName',
        uuidField: 'SqiUUID',
        kind: 'identity',
      },
      { id: 'quantity', label: 'Quantity', field: 'SqiQuantity', kind: 'number' },
      { id: 'unitPrice', label: 'Unit Price', field: 'SqiUnitPrice', kind: 'currency' },
      { id: 'discount', label: 'Discount', field: 'SqiDiscount', kind: 'currency' },
      { id: 'total', label: 'Total', field: 'SqiTotal', kind: 'currency' },
    ],
    fields: [
      {
        key: 'productUUID',
        source: 'SaleProductSprUUID',
        label: 'Product',
        type: 'search-select',
        required: true,
        remoteLookup: {
          endpoint: 'sale/products?status=1',
          uuidField: 'SprUUID',
          labelField: 'SprName',
          selectedLabelField: 'SaleProductName',
        },
      },
      {
        key: 'quantity',
        source: 'SqiQuantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        span: 1,
      },
      {
        key: 'unitPrice',
        source: 'SqiUnitPrice',
        label: 'Unit Price',
        type: 'currency',
        required: true,
        span: 1,
      },
      { key: 'discount', source: 'SqiDiscount', label: 'Discount', type: 'currency', span: 1 },
      { key: 'description', source: 'SqiDescription', label: 'Description', span: 1 },
    ],
    payload: (values) => ({
      productUUID: values['productUUID'],
      description: String(values['description'] ?? '').trim() || null,
      quantity: Number(values['quantity'] ?? 0),
      unitPrice: Number(values['unitPrice'] ?? 0),
      discount: Number(values['discount'] ?? 0),
    }),
  });
}

const config = defineCrud({
  endpoint: 'sale/quotations',
  uuidField: 'SaleQuotationUUID',
  pageTitle: 'Quotation',
  pageDescription: 'Prepare quotations with customer and line items.',
  dialogDescription: 'Fill out the quotation data before adding items.',
  bulkDelete: true,
  serverSideFiltering: true,
  serverSidePagination: true,
  listFilters: [
    {
      key: 'sellerUUID',
      paramKey: 'sellerUUID',
      label: 'Seller',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'sale/sellers',
        uuidField: 'SaleSellerUUID',
        labelField: 'EmployeeName',
      },
    },
  ],
  statusMode: 'string',
  activeValue: 'approved',
  inactiveValue: 'canceled',
  statusOptions: statuses,
  activeStatusValues: ['sent', 'approved'],
  defaultCurrencyFields: ['currency'],
  initialValues: {
    status: 'draft',
    customerUUID: '',
    sellerUUID: '',
    number: '',
    title: '',
    currency: '',
    validUntil: null,
    description: '',
    notes: '',
  },
  columns: [
    {
      id: 'title',
      label: 'Title',
      field: 'Title',
      uuidField: 'SaleQuotationUUID',
      kind: 'identity',
    },
    { id: 'number', label: 'Number', field: 'Number' },
    {
      id: 'seller',
      label: 'Seller',
      field: 'SellerName',
      kind: 'related',
      uuidField: 'SellerUUID',
      detail: (row) => String(row['SellerCode'] ?? ''),
    },
    { id: 'customer', label: 'Customer', field: 'CustomerName' },
    { id: 'validUntil', label: 'Valid Until', field: 'ValidUntil', kind: 'date' },
    {
      id: 'total',
      label: 'Total',
      field: 'Total',
      kind: 'currency',
      currencyField: 'Currency',
    },
    { id: 'status', label: 'Status', field: 'Status', kind: 'status' },
  ],
  fields: [
    {
      key: 'status',
      source: 'Status',
      label: 'Status',
      type: 'status',
      options: statuses,
      span: 1,
    },
    {
      key: 'customerUUID',
      source: 'CustomerUUID',
      label: 'Customer',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'registry/customers',
        searchParam: 'q',
        uuidField: 'CustomerUUID',
        labelField: 'Name',
        selectedLabelField: 'CustomerName',
      },
      quickCreate: quickCreateFor('RegCustomerRcuUUID'),
      span: 1,
    },
    {
      key: 'sellerUUID',
      source: 'SellerUUID',
      label: 'Seller',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'sale/sellers?status=1',
        uuidField: 'SaleSellerUUID',
        labelField: 'EmployeeName',
        selectedLabelField: 'SellerName',
      },
      quickCreate: quickCreateFor('SaleSellerSslUUID'),
    },
    { key: 'title', source: 'Title', label: 'Title', required: true, span: 1 },
    // The database numbers each quotation with its QUO- public protocol; it is shown, never typed.
    {
      key: 'number',
      source: 'Number',
      label: 'Number',
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
      disabledWhen: () => true,
    },
    { key: 'currency', source: 'Currency', label: 'Currency', required: true, span: 1 },
    { key: 'validUntil', source: 'ValidUntil', label: 'Valid Until', type: 'date', span: 1 },
    { key: 'description', source: 'Description', label: 'Description', span: 1 },
    {
      key: 'notes',
      source: 'Notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  rowActions: [{ key: 'items', label: 'Items', icon: 'list_alt', collection: items }],
});

@Component({
  selector: 'app-sale-quotation',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleQuotationPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  // The unfiltered API total is only the returned page size. Count successive pages before
  // slicing that result; seller-filtered requests use the authoritative server total directly.
  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const context = this.parameters.contextKey();
    const rows: ConfigurableCrudRecord[] = [];
    const paging = filters as ConfigurableCrudListParams;
    const query = new URLSearchParams({ limit: '200', q: filters.search });
    if (filters.status !== '') query.set('status', String(filters.status));
    const seller = String(filters.extra['sellerUUID'] ?? '');
    if (seller) {
      query.set('sellerUUID', seller);
      query.set('limit', String(paging.limit));
    }
    for (let offset = 0; ; offset += 200) {
      if (
        abortSignal?.aborted ||
        this.destroyRef.destroyed ||
        context !== this.parameters.contextKey()
      )
        throw new DOMException('Aborted', 'AbortError');
      query.set('offset', String(seller ? paging.offset : offset));
      const response = await this.api.get<{
        data?: { items?: ConfigurableCrudRecord[]; total?: number };
      }>(`sale/quotations?${query}`);
      if (
        abortSignal?.aborted ||
        this.destroyRef.destroyed ||
        context !== this.parameters.contextKey()
      )
        throw new DOMException('Aborted', 'AbortError');
      const page = response.data?.items ?? [];
      if (seller) {
        this.serverTotal.set(Number(response.data?.total ?? 0));
        return page;
      }
      rows.push(...page);
      if (page.length < 200) {
        this.serverTotal.set(rows.length);
        return rows.slice(paging.offset, paging.offset + paging.limit);
      }
    }
  }

  // ProcSaleQuotationUpdate stores the totals it receives; resend the item-derived totals
  // computed by the database so editing the header never resets them.
  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const current = this.editingRecord();
    const optional = (key: string) => String(payload[key] ?? '').trim() || null;
    return {
      ...payload,
      sellerUUID: optional('sellerUUID'),
      number: optional('number'),
      description: optional('description'),
      notes: optional('notes'),
      currency: String(payload['currency'] ?? '')
        .trim()
        .toUpperCase(),
      subtotal: Number(current?.['Subtotal'] ?? 0),
      discount: Number(current?.['Discount'] ?? 0),
      total: Number(current?.['Total'] ?? 0),
    };
  }
}
