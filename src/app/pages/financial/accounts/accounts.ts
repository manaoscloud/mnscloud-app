import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudFieldContext,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const ACCOUNT_KIND_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'bank', label: 'financial.accounts.kind.bank' },
  { value: 'cash', label: 'financial.accounts.kind.cash' },
  { value: 'pay', label: 'financial.accounts.kind.pay' },
];

const statusOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

const booleanOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Yes' },
  { value: 0, label: 'No' },
];

const isAccountInUse = ({ editing, values }: ConfigurableCrudFieldContext): boolean =>
  editing && Number(values['inUse'] ?? 0) === 1;

function text(value: unknown): string | null {
  const trimmed = String(value ?? '').trim();
  return trimmed || null;
}

export function formatAccountDetails(row: ConfigurableCrudRecord): string {
  const kind = String(row['FacKind'] ?? '');
  if (kind === 'pay') {
    return String(row['GatewayAccountName'] ?? '').trim() || '—';
  }
  if (kind === 'bank') {
    const parts = [row['FacBankCode'], row['FacAgency'], row['FacAccountNumber']]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean);
    return parts.length ? parts.join(' · ') : '—';
  }
  return '—';
}

export const financialAccountsConfig = defineCrud({
  serverSidePagination: true,
  serverSideFiltering: true,
  endpoint: 'financial/accounts',
  uuidField: 'FacUUID',
  pageTitle: 'financial.accounts.title',
  pageDescription: 'financial.accounts.description',
  createTitle: 'financial.accounts.create_title',
  editTitle: 'financial.accounts.edit_title',
  searchPlaceholder: 'Name',
  emptyLabel: 'financial.accounts.empty',
  savedMessage: 'financial.accounts.saved',
  canDelete: true,
  bulkDelete: true,
  statusOptions,
  initialValues: {
    status: 1,
    name: '',
    kind: 'bank',
    bankCode: '',
    agency: '',
    accountNumber: '',
    gatewayAccountUUID: '',
    openingBalance: 0,
    openingDate: new Date().toISOString().slice(0, 10),
    isDefault: 0,
    inUse: 0,
  },
  listFilters: [
    {
      key: 'kind',
      label: 'financial.accounts.field.kind',
      type: 'select',
      options: ACCOUNT_KIND_OPTIONS,
      translateOptions: true,
      span: 1,
    },
  ],
  fieldChange: (key, value, next) => {
    if (key !== 'kind') return next;
    const kind = String(value ?? '');
    if (kind === 'bank') {
      return { ...next, gatewayAccountUUID: '' };
    }
    if (kind === 'pay') {
      return { ...next, bankCode: '', agency: '', accountNumber: '' };
    }
    return { ...next, bankCode: '', agency: '', accountNumber: '', gatewayAccountUUID: '' };
  },
  columns: [
    { id: 'name', label: 'Name', field: 'FacName', uuidField: 'FacUUID', kind: 'identity' },
    {
      id: 'kind',
      label: 'financial.accounts.field.kind',
      field: 'FacKind',
      options: ACCOUNT_KIND_OPTIONS,
    },
    {
      id: 'details',
      label: 'financial.accounts.field.details',
      field: 'FacBankCode',
      sortable: false,
      value: (row) => formatAccountDetails(row),
    },
    {
      id: 'balance',
      label: 'financial.accounts.field.balance',
      field: 'FacBalance',
      kind: 'currency',
    },
    {
      id: 'isDefault',
      label: 'financial.accounts.field.default',
      field: 'FacIsDefault',
      kind: 'status',
      sortable: false,
      value: (row, translate) =>
        Number(row['FacIsDefault'] ?? 0) === 1
          ? translate('financial.accounts.default_badge')
          : '—',
      chipClass: (_value, row) =>
        Number(row['FacIsDefault'] ?? 0) === 1 ? 'chip-info' : 'chip-skipped',
    },
    { id: 'status', label: 'Status', field: 'FacStatus', kind: 'status' },
  ],
  fields: [
    {
      key: 'status',
      source: 'FacStatus',
      label: 'Status',
      type: 'status',
      span: 1,
      options: statusOptions,
    },
    {
      key: 'name',
      source: 'FacName',
      label: 'Name',
      required: true,
      span: 1,
    },
    {
      key: 'kind',
      source: 'FacKind',
      label: 'financial.accounts.field.kind',
      type: 'select',
      required: true,
      span: 1,
      options: ACCOUNT_KIND_OPTIONS,
      translateOptions: true,
      disabledWhen: isAccountInUse,
    },
    {
      key: 'isDefault',
      source: 'FacIsDefault',
      label: 'financial.accounts.field.default',
      type: 'select',
      span: 1,
      options: booleanOptions,
    },
    {
      key: 'bankCode',
      source: 'FacBankCode',
      label: 'financial.accounts.field.bank_code',
      span: 1,
      hiddenWhen: ({ values }) => String(values['kind'] ?? '') !== 'bank',
    },
    {
      key: 'agency',
      source: 'FacAgency',
      label: 'financial.accounts.field.agency',
      span: 1,
      hiddenWhen: ({ values }) => String(values['kind'] ?? '') !== 'bank',
    },
    {
      key: 'accountNumber',
      source: 'FacAccountNumber',
      label: 'financial.accounts.field.account_number',
      span: 1,
      hiddenWhen: ({ values }) => String(values['kind'] ?? '') !== 'bank',
    },
    {
      key: 'gatewayAccountUUID',
      source: 'FinGatewayAccountFgaUUID',
      label: 'financial.accounts.field.gateway_account',
      type: 'search-select',
      span: 1,
      hiddenWhen: ({ values }) => String(values['kind'] ?? '') !== 'pay',
      requiredWhen: ({ values }) => String(values['kind'] ?? '') === 'pay',
      remoteLookup: {
        endpoint: 'financial/gateway-accounts?status=1',
        uuidField: 'FgaUUID',
        labelField: 'FgaName',
        selectedLabelField: 'GatewayAccountName',
        searchParam: 'q',
      },
    },
    {
      key: 'openingBalance',
      source: 'FacOpeningBalance',
      label: 'financial.accounts.field.opening_balance',
      type: 'currency',
      required: true,
      span: 1,
      disabledWhen: isAccountInUse,
    },
    {
      key: 'openingDate',
      source: 'FacOpeningDate',
      label: 'financial.accounts.field.opening_date',
      type: 'date',
      required: true,
      span: 1,
      disabledWhen: isAccountInUse,
    },
    {
      key: 'inUse',
      source: 'InUse',
      label: 'In use',
      hidden: true,
    },
  ],
  payload: (values) => {
    const kind = String(values['kind'] ?? 'bank');
    return {
      name: String(values['name'] ?? '').trim(),
      kind,
      bankCode: kind === 'bank' ? text(values['bankCode']) : null,
      agency: kind === 'bank' ? text(values['agency']) : null,
      accountNumber: kind === 'bank' ? text(values['accountNumber']) : null,
      gatewayAccountUUID: kind === 'pay' ? values['gatewayAccountUUID'] || null : null,
      openingBalance: Number(values['openingBalance'] ?? 0) || 0,
      openingDate: values['openingDate'] || null,
      isDefault: Number(values['isDefault'] ?? 0) === 1 ? 1 : 0,
      status: Number(values['status'] ?? 1) === 1 ? 1 : 0,
    };
  },
});

@Component({
  selector: 'app-financial-accounts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialAccountsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(financialAccountsConfig);
  }

  protected override markServerRejectedFields(error: unknown): void {
    super.markServerRejectedFields(error);
    const raw =
      (error instanceof Error ? error.message : '') ||
      String((error as { error?: { message?: string } })?.error?.message ?? '') ||
      this.errorMessage(error);
    if (raw.includes('Financial account in use') || this.errorMessage(error).includes('Financial account in use')) {
      this.setFieldValue('inUse', 1);
    }
  }
}
