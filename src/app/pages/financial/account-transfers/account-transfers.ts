import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';

export const financialAccountTransfersConfig = defineCrud({
  serverSidePagination: true,
  serverSideFiltering: true,
  endpoint: 'financial/account-transfers',
  uuidField: 'FatUUID',
  pageTitle: 'financial.account_transfers.title',
  pageDescription: 'financial.account_transfers.description',
  createTitle: 'financial.account_transfers.create_title',
  emptyLabel: 'financial.account_transfers.empty',
  savedMessage: 'financial.account_transfers.saved',
  canEdit: false,
  canDelete: true,
  bulkDelete: 'per-row',
  statusFilter: false,
  initialValues: {
    fromAccountUUID: '',
    toAccountUUID: '',
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  },
  listFilters: [
    {
      key: 'accountUUID',
      label: 'financial.account_transfers.field.account',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'financial/accounts?status=1',
        uuidField: 'FacUUID',
        labelField: 'FacName',
        searchParam: 'q',
      },
    },
    { key: 'from', label: 'financial.account_transfers.filter.from', type: 'date', span: 1 },
    { key: 'to', label: 'financial.account_transfers.filter.to', type: 'date', span: 1 },
  ],
  columns: [
    {
      id: 'from',
      label: 'financial.account_transfers.field.from_account',
      field: 'FromAccountName',
      uuidField: 'FatUUID',
      kind: 'identity',
    },
    {
      id: 'to',
      label: 'financial.account_transfers.field.to_account',
      field: 'ToAccountName',
    },
    {
      id: 'amount',
      label: 'Amount',
      field: 'FatAmount',
      kind: 'currency',
    },
    {
      id: 'date',
      label: 'Date',
      field: 'FatDate',
      kind: 'date',
    },
    {
      id: 'notes',
      label: 'Notes',
      field: 'FatNotes',
    },
  ],
  fields: [
    {
      key: 'fromAccountUUID',
      source: 'FatFromFacUUID',
      label: 'financial.account_transfers.field.from_account',
      type: 'search-select',
      required: true,
      span: 1,
      quickCreate: quickCreateFor('FinAccountFacUUID'),
      remoteLookup: {
        endpoint: 'financial/accounts?status=1',
        uuidField: 'FacUUID',
        labelField: 'FacName',
        selectedLabelField: 'FromAccountName',
        searchParam: 'q',
      },
    },
    {
      key: 'toAccountUUID',
      source: 'FatToFacUUID',
      label: 'financial.account_transfers.field.to_account',
      type: 'search-select',
      required: true,
      span: 1,
      quickCreate: quickCreateFor('FinAccountFacUUID'),
      remoteLookup: {
        endpoint: 'financial/accounts?status=1',
        uuidField: 'FacUUID',
        labelField: 'FacName',
        selectedLabelField: 'ToAccountName',
        searchParam: 'q',
      },
    },
    {
      key: 'amount',
      source: 'FatAmount',
      label: 'Amount',
      type: 'currency',
      required: true,
      positive: true,
      span: 1,
    },
    {
      key: 'date',
      source: 'FatDate',
      label: 'Date',
      type: 'date',
      required: true,
      span: 1,
    },
    {
      key: 'notes',
      source: 'FatNotes',
      label: 'Notes',
      span: 1,
    },
  ],
  payload: (values) => ({
    fromAccountUUID: values['fromAccountUUID'] || null,
    toAccountUUID: values['toAccountUUID'] || null,
    amount: Number(values['amount']),
    date: values['date'] || null,
    notes: String(values['notes'] ?? '').trim() || null,
  }),
});

@Component({
  selector: 'app-financial-account-transfers',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialAccountTransfersPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(financialAccountTransfersConfig);
  }
}
