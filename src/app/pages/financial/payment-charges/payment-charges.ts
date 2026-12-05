import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { ConfigurableCrudCollectionDialog } from '../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

const statuses = [
  { value: 'open', label: 'Open' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'refunded', label: 'Refunded' },
];
const money = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
/** Paid amount that was not refunded yet. */
const refundableAmount = (row: ConfigurableCrudRecord): number =>
  Math.max(0, Math.round((money(row['PaidAmount']) - money(row['ReversedAmount'])) * 100) / 100);

const refundForm = (row: ConfigurableCrudRecord): ConfigurableCrudConfig => {
  const remaining = refundableAmount(row);
  // A boleto refund is always full: the payer informs the bank account through a link.
  const boleto = row['BillingType'] === 'BOLETO';
  return defineCrud({
    endpoint: `financial/payment-charges/${String(row['FinPayChargeUUID'] ?? '')}/refund`,
    uuidField: 'FinPayChargeUUID',
    pageTitle: 'Refund charge',
    pageDescription: boleto
      ? 'A boleto is refunded in full. The payer receives a link to inform the bank account that will receive the refund.'
      : 'Return the amount received to the payer through the payment gateway.',
    createTitle: 'Refund charge',
    savedMessage: 'Refund requested.',
    initialValues: { value: remaining, description: '', maxValue: remaining },
    payload: (v) => ({ value: v['value'], description: v['description'] || undefined }),
    fields: [
      { key: 'maxValue', label: 'Amount', hiddenWhen: () => true },
      {
        key: 'value',
        label: 'Amount to refund',
        type: 'currency',
        required: true,
        span: 1,
        hiddenWhen: () => boleto,
        help: 'Defaults to the remaining refundable amount; it cannot be greater than that.',
      },
      // business-description: refund reason sent to the payment gateway with the refund request.
      {
        key: 'description',
        label: 'Description',
        type: 'textarea',
        span: 4,
      },
    ],
    columns: [],
  });
};

@Component({
  selector: 'mns-payment-charge-refund-link-dialog',
  standalone: true,
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'Refund request link' | transloco }}</h2>
          <p>
            {{
              'Send this link to the payer. They will inform the bank account that receives the refund.'
                | transloco
            }}
          </p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        <pre class="refund-link" data-report-mask><code>{{ data.url }}</code></pre>
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button mat-flat-button color="primary" type="button" [cdkCopyToClipboard]="data.url">
            <mat-icon>content_copy</mat-icon>
            {{ 'Copy link' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
  styles: ['.refund-link { white-space: pre-wrap; word-break: break-all; }'],
})
export class PaymentChargeRefundLinkDialog {
  protected readonly data = inject<{ url: string }>(MAT_DIALOG_DATA);
}

/** One-shot refund dialog: the amount must be above zero and within the refundable balance. */
@Component({
  selector: 'mns-payment-charge-refund-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
  host: { '[class.collection-dialog-host]': '!config.formOnly' },
})
export class PaymentChargeRefundDialog extends ConfigurableCrudCollectionDialog {
  protected override afterSave(context: { response: unknown }): void {
    const body = context.response as { data?: { refundRequestUrl?: unknown } } | null;
    const url = body?.data?.refundRequestUrl;
    if (typeof url === 'string' && url) {
      this.dialog.open(PaymentChargeRefundLinkDialog, {
        data: { url },
        panelClass: 'crud-form-dialog',
        width: '560px',
        maxWidth: '95vw',
      });
    }
  }
  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const value = Number(payload['value']);
    const max = Number(this.formValues()['maxValue']);
    if (!Number.isFinite(value) || value <= 0 || (Number.isFinite(max) && value > max)) {
      return this.rejectField(
        'value',
        'The refund amount must be greater than zero and not exceed the refundable amount.',
      );
    }
    return true;
  }
}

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
    {
      key: 'refund',
      label: 'Refund charge',
      icon: 'undo',
      visible: (r) => r['Status'] === 'paid' && refundableAmount(r) > 0,
      form: refundForm,
    },
    {
      key: 'sandbox-confirm',
      label: 'Simulate payment (sandbox)',
      icon: 'science',
      visible: (r) => r['GatewayEnvironment'] === 'sandbox' && r['Status'] === 'open',
      request: {
        method: 'post',
        endpoint: (r) =>
          `financial/payment-charges/${String(r['FinPayChargeUUID'] ?? '')}/sandbox-confirm`,
        successMessage: 'Sandbox payment simulated.',
        confirm: {
          title: 'Simulate payment (sandbox)',
          message: 'Simulate the payment of this charge in the bank sandbox? No real money moves.',
          confirmLabel: 'Simulate payment',
        },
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

  protected override openFormOnlyDialog(
    config: ConfigurableCrudConfig,
    component?: Parameters<
      ConfigurableCrudPageBase<ConfigurableCrudRecord>['openFormOnlyDialog']
    >[1],
  ): Promise<void> {
    return super.openFormOnlyDialog(
      config,
      component ?? (config.endpoint.endsWith('/refund') ? PaymentChargeRefundDialog : undefined),
    );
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
