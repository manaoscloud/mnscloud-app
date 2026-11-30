import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { confirmedPost, HrPageOps, showHrSecret } from '../../hr/hr-crud-shared';

const ENDPOINT = 'sale/sellers';

const profiles = [
  { value: 'seller', label: 'Seller' },
  { value: 'cashier', label: 'Cashier' },
  { value: 'supervisor', label: 'Supervisor' },
];

type SellerPin = { Pin?: string };

/** PIN state of a seller row, from the flags the API returns. */
export function sellerPinState(row: Record<string, unknown>): string {
  if (Number(row['PinLocked'] ?? 0) === 1) return 'Locked';
  if (Number(row['HasPin'] ?? 0) !== 1) return 'No PIN';
  if (Number(row['PinMustChange'] ?? 0) === 1) return 'Change pending';
  return 'PIN set';
}

// Sellers sign in to the POS with their code and a PIN generated here; the PIN is shown once and
// never stored by the App.
const config = defineCrud({
  endpoint: ENDPOINT,
  uuidField: 'SaleSellerUUID',
  pageTitle: 'Sellers',
  pageDescription: 'Sellers, cashiers and supervisors who sign in to the POS with a code and PIN.',
  createTitle: 'New seller',
  editTitle: 'Edit seller',
  searchPlaceholder: 'Code or employee',
  emptyLabel: 'No sellers found.',
  bulkDelete: 'per-row',
  serverSidePagination: true,
  initialValues: {
    status: 1,
    employeeUUID: '',
    code: '',
    profile: 'seller',
    maxDiscountPercent: 0,
    commissionPercent: 0,
    revision: null,
    notes: '',
  },
  columns: [
    { id: 'code', label: 'Code', field: 'Code', uuidField: 'SaleSellerUUID', kind: 'identity' },
    { id: 'employee', label: 'Employee', field: 'EmployeeName' },
    {
      id: 'profile',
      label: 'Profile',
      field: 'Profile',
      value: (row, t) => t(profiles.find((p) => p.value === row['Profile'])?.label ?? ''),
    },
    { id: 'status', label: 'Status', field: 'Status', kind: 'status' },
    {
      id: 'pin',
      label: 'PIN',
      field: 'HasPin',
      value: (row, t) => t(sellerPinState(row)),
    },
    { id: 'lastSignIn', label: 'Last sign-in', field: 'LastSignInAt', kind: 'datetime' },
  ],
  fields: [
    { key: 'status', source: 'Status', label: 'Status', type: 'status', span: 1 },
    {
      key: 'employeeUUID',
      source: 'EmployeeUUID',
      label: 'Employee',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'registry/employees',
        uuidField: 'EmployeeUUID',
        labelField: 'Name',
        selectedLabelField: 'EmployeeName',
      },
      quickCreate: quickCreateFor('RegEmployeeRemUUID'),
      span: 1,
    },
    {
      key: 'code',
      source: 'Code',
      label: 'Code',
      help: 'Code typed at the POS sign-in; empty generates one.',
      disabledWhen: ({ editing }) => editing,
      span: 1,
    },
    {
      key: 'profile',
      source: 'Profile',
      label: 'Profile',
      type: 'select',
      options: profiles,
      required: true,
      span: 1,
    },
    {
      key: 'maxDiscountPercent',
      source: 'MaxDiscountPercent',
      label: 'Maximum discount (%)',
      type: 'number',
      help: 'Line discount the seller may give without authorization; the server checks it.',
      span: 1,
    },
    {
      key: 'commissionPercent',
      source: 'CommissionPercent',
      label: 'Default commission (%)',
      type: 'number',
      span: 1,
    },
    { key: 'revision', source: 'Revision', label: 'Revision', hidden: true },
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
  rowActions: [
    { key: 'generatePin', label: 'Generate PIN', icon: 'pin', tooltip: 'Generate PIN' },
    {
      key: 'endSessions',
      label: 'End sessions',
      icon: 'logout',
      tooltip: 'End sessions',
      visible: (row) => Number(row['ActiveSessions'] ?? 0) > 0,
    },
  ],
  payload: (values, editing) => ({
    ...(editing ? { revision: Number(values['revision']) } : {}),
    employeeUUID: values['employeeUUID'],
    ...(String(values['code'] ?? '').trim() ? { code: String(values['code']).trim() } : {}),
    profile: values['profile'],
    maxDiscountPercent: Number(values['maxDiscountPercent'] ?? 0),
    commissionPercent: Number(values['commissionPercent'] ?? 0),
    status: Number(values['status'] ?? 1),
    notes: String(values['notes'] ?? '').trim() || null,
  }),
});

@Component({
  selector: 'app-sale-seller',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleSellerPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly ops: HrPageOps = {
    confirm: (title, message, label) => this.confirmAction(title, message, label),
    post: (path, body) => this.api.post(path, body),
    success: (message) => this.snack.success(this.t(message)),
    failure: (error, fallback) => this.snack.error(this.t(this.errorMessage(error) || fallback)),
    refresh: () => this.refreshList(),
  };

  constructor() {
    super(config);
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    const uuid = this.recordUUID(row);
    if (!uuid) return;
    if (action.key === 'endSessions') {
      await confirmedPost(
        this.ops,
        'End sessions',
        'Sign the seller out of the POS on every device? They must sign in again with the PIN.',
        `${ENDPOINT}/${uuid}/sessions/revoke`,
        {},
        'Seller sessions ended.',
        'Failed to end the sessions.',
      );
      return;
    }
    if (action.key !== 'generatePin') return;
    const confirmed = await this.confirmAction(
      'Generate PIN',
      'Generate a new PIN? The previous PIN stops working immediately and the seller must change the new one at the first sign-in.',
      'Generate PIN',
    );
    if (!confirmed) return;
    try {
      const response = await this.api.post<{ data?: SellerPin }>(`${ENDPOINT}/${uuid}/pin`, {});
      this.refreshList();
      showHrSecret(
        this.dialog,
        'Seller PIN',
        'Give this PIN to the seller securely. It is used with the seller code at the POS and is not shown again; the seller changes it at the first sign-in.',
        [
          { label: 'Seller', value: String(row['EmployeeName'] ?? ''), translate: false },
          { label: 'Code', value: String(row['Code'] ?? ''), monospace: true, translate: false },
        ],
        response?.data?.Pin ?? '',
        'PIN',
      );
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'Failed to generate the PIN.'));
    }
  }
}
