import type {
  ConfigurableCrudField,
  ConfigurableCrudListFilter,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const sellerField: ConfigurableCrudField = {
  key: 'sellerUUID',
  source: 'SaleSellerSslUUID',
  label: 'Seller',
  type: 'search-select',
  span: 1,
  remoteLookup: {
    endpoint: 'sale/sellers',
    uuidField: 'SaleSellerUUID',
    labelField: 'EmployeeName',
    descriptionField: 'Code',
  },
};
export const sellerFilter: ConfigurableCrudListFilter = {
  key: 'sellerUUID',
  label: 'Seller',
  type: 'search-select',
  span: 1,
  remoteLookup: sellerField.remoteLookup,
};

/** One safe recovery instruction for both commission workflows. */
export function commissionError(error: unknown): string {
  const problem = error as { status?: number; error?: { code?: string } } | null;
  return problem?.error?.code === 'COMMISSION_CONFLICT' || problem?.status === 409
    ? 'Commission data changed. Reload before retrying. If sales or payments changed, generate the draft again before approval.'
    : '';
}
