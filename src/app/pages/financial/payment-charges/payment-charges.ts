import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

const statuses = [
  { value: 'open', label: 'Open' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'refunded', label: 'Refunded' },
];
// Charges issued at the tenant gateway (boleto or Pix) for receivables, POS Pix and manual billing.
// Financial records use individual deletion only; bank-backed records remain protected by DB/API.
const config = defineCrud({
  serverSidePagination: true,
  canEditRow: (row) => !row['GatewayChargeId'] && !row['GatewayAccountUUID'],
  // A charge the bank refused (rejected, never issued) may be deleted; issued ones are canceled.
  canDeleteRow: (row) =>
    !row['GatewayChargeId'] && (!row['GatewayAccountUUID'] || row['GatewayStatus'] === 'rejected'),
  endpoint: 'financial/payment-charges',
  uuidField: 'FinPayChargeUUID',
  pageTitle: 'Boletos and Pix',
  pageDescription: 'financial.description.payment-charges',
  bulkDelete: 'per-row',
  statusMode: 'string',
  activeValue: 'open',
  inactiveValue: 'canceled',
  statusOptions: statuses,
  initialValues: {
    title: '',
    amount: 0,
    status: 'open',
    dueDate: null,
    notes: '',
    billingType: 'BOLETO',
    issueAtGateway: true,
    customerUUID: '',
    gatewayAccountUUID: '',
  },
  columns: [
    { id: 'title', label: 'Title', field: 'Title', kind: 'identity' },
    { id: 'date', label: 'Due date', field: 'DueDate', kind: 'date' },
    { id: 'amount', label: 'Amount', field: 'Amount', kind: 'currency' },
    { id: 'billingType', label: 'Method', field: 'BillingType', kind: 'text' },
    { id: 'status', label: 'Status', field: 'Status', kind: 'status' },
    { id: 'paidAmount', label: 'Amount received', field: 'PaidAmount', kind: 'currency' },
  ],
  fields: [
    {
      key: 'status',
      source: 'Status',
      label: 'Status',
      type: 'status',
      span: 1,
      options: statuses,
    },
    { key: 'title', source: 'Title', label: 'Title', required: true, span: 1 },
    {
      key: 'customerUUID',
      remoteLookup: {
        endpoint: 'registry/customers?status=1',
        searchParam: 'q',
        uuidField: 'CustomerUUID',
        labelField: 'Name',
      },
      source: 'CustomerUUID',
      label: 'Customer',
      type: 'search-select',
      quickCreate: quickCreateFor('RegCustomerRcuUUID'),
      span: 1,
    },
    { key: 'amount', source: 'Amount', label: 'Amount', type: 'currency', required: true, span: 1 },
    { key: 'dueDate', source: 'DueDate', label: 'Due date', type: 'date', required: true, span: 1 },
    {
      key: 'billingType',
      source: 'BillingType',
      label: 'Payment method',
      type: 'select',
      span: 1,
      options: [
        { value: 'BOLETO', label: 'Boleto' },
        { value: 'PIX', label: 'Pix' },
        { value: 'CREDIT_CARD', label: 'Credit card' },
      ],
      hiddenWhen: ({ editing }) => editing,
    },
    {
      key: 'issueAtGateway',
      label: 'Issue at bank',
      type: 'select',
      span: 1,
      options: [
        { value: true, label: 'Yes' },
        { value: false, label: 'No' },
      ],
      hiddenWhen: ({ editing }) => editing,
    },
    {
      key: 'gatewayAccountUUID',
      remoteLookup: {
        endpoint: 'financial/gateway-accounts?status=1',
        uuidField: 'FgaUUID',
        labelField: 'FgaName',
      },
      source: 'GatewayAccountUUID',
      label: 'Payment gateway',
      type: 'search-select',
      quickCreate: quickCreateFor('FinGatewayAccountFgaUUID'),
      span: 1,
      hiddenWhen: ({ editing, values }) => editing || !values['issueAtGateway'],
    },
    { key: 'notes', source: 'Notes', label: 'Notes', type: 'textarea', tab: 'notes', span: 4 },
  ],
  rowActions: [
    {
      key: 'checkout-link',
      label: 'Open payment link',
      icon: 'open_in_new',
      visible: (r) => Boolean(r['InvoiceUrl']),
      run: (r) => {
        if (typeof window !== 'undefined' && r['InvoiceUrl']) {
          window.open(String(r['InvoiceUrl']), '_blank', 'noopener,noreferrer');
        }
      },
    },
    {
      key: 'sync',
      label: 'Synchronize payment',
      icon: 'sync',
      visible: (r) => Boolean(r['GatewayChargeId']),
    },
    {
      key: 'cancel-at-bank',
      label: 'Cancel at the bank',
      icon: 'cancel',
      visible: (r) =>
        Boolean(r['GatewayChargeId']) && (r['Status'] === 'open' || r['Status'] === 'overdue'),
      request: {
        method: 'post',
        endpoint: (r) => `financial/payment-charges/${String(r['FinPayChargeUUID'] ?? '')}/cancel`,
        successMessage: 'Charge canceled at the bank.',
      },
    },
  ],
  payload: (v, editing) =>
    editing
      ? {
          title: v['title'],
          customerUUID: v['customerUUID'],
          amount: v['amount'],
          status: v['status'],
          dueDate: v['dueDate'],
          notes: v['notes'],
        }
      : {
          ...v,
          billingType: v['billingType'] || 'BOLETO',
          gatewayAccountUUID: v['issueAtGateway'] ? v['gatewayAccountUUID'] : null,
          gatewayPayload: null,
        },
});

@Component({
  selector: 'app-financial-payment-charge',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialPaymentChargePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key !== 'sync') return;
    try {
      await this.api.post(`${this.config.endpoint}/${this.recordUUID(row)}/sync`, {});
      this.snack.success(this.t('Payment synchronized.'));
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
  }
  override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    if (!Number.isFinite(Number(payload['amount'])) || Number(payload['amount']) <= 0) {
      return this.rejectField('amount', 'Amount must be greater than zero.');
    }
    return true;
  }
}
