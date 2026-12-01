import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudFilters,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const metrics = [
  { field: 'SalesCount', label: 'Sales count', amount: false },
  { field: 'SalesGross', label: 'Gross sales', amount: true },
  { field: 'SalesDiscount', label: 'Sales discounts', amount: true },
  { field: 'SalesNet', label: 'Net sales', amount: true },
  { field: 'CanceledCount', label: 'Canceled sales', amount: false },
  { field: 'QuotationsCount', label: 'Quotations count', amount: false },
  { field: 'QuotationsApprovedCount', label: 'Approved quotations', amount: false },
  { field: 'QuotationsApprovedTotal', label: 'Approved quotations total', amount: true },
];

function currentPeriod() {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    from: `${month}-01`,
    until: `${month}-${new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()}`,
  };
}

function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

const config = defineCrud({
  endpoint: 'sale/sellers/report',
  uuidField: 'SellerUUID',
  pageTitle: 'Seller performance',
  pageDescription:
    'Sales and quotations by seller for an inclusive period, including sellers without activity.',
  canCreate: false,
  canEdit: false,
  canDelete: false,
  statusFilter: false,
  searchEnabled: false,
  serverSideFiltering: true,
  listExport: true,
  listFilters: [
    { key: 'from', label: 'From day', type: 'text', placeholder: 'YYYY-MM-DD', span: 1 },
    { key: 'until', label: 'Until day', type: 'text', placeholder: 'YYYY-MM-DD', span: 1 },
    {
      key: 'sellerUUID',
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
  columns: [
    {
      id: 'seller',
      label: 'Seller',
      field: 'SellerName',
      uuidField: 'SellerUUID',
      kind: 'identity',
      detail: (row) => String(row['SellerCode'] ?? ''),
    },
    { id: 'code', label: 'Code', field: 'SellerCode' },
    {
      id: 'profile',
      label: 'Profile',
      field: 'Profile',
      options: [
        { value: 'seller', label: 'Seller' },
        { value: 'cashier', label: 'Cashier' },
        { value: 'supervisor', label: 'Supervisor' },
      ],
    },
    ...metrics.map(({ field, label, amount }) => ({
      id: field,
      label,
      field,
      kind: 'number' as const,
      minimumFractionDigits: amount ? 2 : 0,
      maximumFractionDigits: amount ? 2 : 0,
    })),
  ],
  fields: [],
});

@Component({
  selector: 'app-sale-seller-report',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleSellerReportPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
    this.resetPeriod();
  }

  override clearSearchFilters(): void {
    super.clearSearchFilters();
    this.resetPeriod();
  }

  private resetPeriod(): void {
    const extra = currentPeriod();
    this.listFilterValues.set(extra);
    this.appliedFilters.set({ search: '', status: '', extra });
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const from = String(filters.extra['from'] ?? '');
    const until = String(filters.extra['until'] ?? '');
    if (!validDay(from) || !validDay(until) || from > until) {
      throw new Error(this.t('Enter a valid inclusive period in YYYY-MM-DD format.'));
    }
    const context = this.parameters.contextKey();
    const query = new URLSearchParams({ from, until });
    const seller = String(filters.extra['sellerUUID'] ?? '');
    if (seller) query.set('sellerUUID', seller);
    // No pagination: the endpoint returns every seller, so totals cover the entire period.
    const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
      `sale/sellers/report?${query}`,
    );
    if (
      abortSignal?.aborted ||
      this.destroyRef.destroyed ||
      context !== this.parameters.contextKey()
    )
      throw new DOMException('Aborted', 'AbortError');
    return response.data?.items ?? [];
  }

  override listSummary() {
    if (!this.itemsResource.hasValue()) return [];
    return metrics.map(({ field, label }) => ({
      key: field,
      label,
      value:
        Math.round(this.rows().reduce((sum, row) => sum + Number(row[field] ?? 0), 0) * 100) / 100,
      chipClass: 'chip-info',
      tooltip: 'Totals for the selected period and seller',
    }));
  }
}
