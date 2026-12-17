import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const FORECAST_DIRECTION_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'in', label: 'financial.forecast_entries.direction.in' },
  { value: 'out', label: 'financial.forecast_entries.direction.out' },
];

export const FORECAST_RECURRENCE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'none', label: 'financial.forecast_entries.recurrence.none' },
  { value: 'monthly', label: 'financial.forecast_entries.recurrence.monthly' },
];

const statusOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

export const financialForecastEntriesConfig = defineCrud({
  serverSidePagination: true,
  serverSideFiltering: true,
  endpoint: 'financial/forecast-entries',
  uuidField: 'FfeUUID',
  pageTitle: 'financial.forecast_entries.title',
  pageDescription: 'financial.forecast_entries.description',
  createTitle: 'financial.forecast_entries.create_title',
  editTitle: 'financial.forecast_entries.edit_title',
  searchPlaceholder: 'Description',
  emptyLabel: 'financial.forecast_entries.empty',
  savedMessage: 'financial.forecast_entries.saved',
  canDelete: true,
  bulkDelete: true,
  statusOptions,
  initialValues: {
    status: 1,
    description: '',
    direction: 'out',
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    recurrence: 'none',
    until: null,
    categoryUUID: '',
    accountUUID: '',
  },
  listFilters: [
    {
      key: 'direction',
      label: 'financial.forecast_entries.field.direction',
      type: 'select',
      options: FORECAST_DIRECTION_OPTIONS,
      translateOptions: true,
      span: 1,
    },
  ],
  fieldChange: (key, value, next) => {
    if (key === 'recurrence' && String(value ?? '') !== 'monthly') {
      return { ...next, until: null };
    }
    return next;
  },
  columns: [
    {
      id: 'description',
      label: 'Description',
      field: 'FfeDescription',
      uuidField: 'FfeUUID',
      kind: 'identity',
    },
    {
      id: 'direction',
      label: 'financial.forecast_entries.field.direction',
      field: 'FfeDirection',
      options: FORECAST_DIRECTION_OPTIONS,
    },
    {
      id: 'amount',
      label: 'Amount',
      field: 'FfeAmount',
      kind: 'currency',
    },
    {
      id: 'date',
      label: 'Date',
      field: 'FfeDate',
      kind: 'date',
    },
    {
      id: 'recurrence',
      label: 'financial.forecast_entries.field.recurrence',
      field: 'FfeRecurrence',
      options: FORECAST_RECURRENCE_OPTIONS,
    },
    {
      id: 'until',
      label: 'financial.forecast_entries.field.until',
      field: 'FfeUntil',
      kind: 'date',
    },
    {
      id: 'category',
      label: 'financial.titles.category',
      field: 'CategoryName',
    },
    {
      id: 'account',
      label: 'financial.accounts.singular',
      field: 'AccountName',
    },
    { id: 'status', label: 'Status', field: 'FfeStatus', kind: 'status' },
  ],
  fields: [
    {
      key: 'status',
      source: 'FfeStatus',
      label: 'Status',
      type: 'status',
      span: 1,
      options: statusOptions,
    },
    {
      key: 'description',
      source: 'FfeDescription',
      label: 'Description',
      required: true,
      span: 2,
    },
    {
      key: 'direction',
      source: 'FfeDirection',
      label: 'financial.forecast_entries.field.direction',
      type: 'select',
      required: true,
      span: 1,
      options: FORECAST_DIRECTION_OPTIONS,
      translateOptions: true,
    },
    {
      key: 'amount',
      source: 'FfeAmount',
      label: 'Amount',
      type: 'currency',
      required: true,
      positive: true,
      span: 1,
    },
    {
      key: 'date',
      source: 'FfeDate',
      label: 'Date',
      type: 'date',
      required: true,
      span: 1,
    },
    {
      key: 'recurrence',
      source: 'FfeRecurrence',
      label: 'financial.forecast_entries.field.recurrence',
      type: 'select',
      required: true,
      span: 1,
      options: FORECAST_RECURRENCE_OPTIONS,
      translateOptions: true,
    },
    {
      key: 'until',
      source: 'FfeUntil',
      label: 'financial.forecast_entries.field.until',
      type: 'date',
      span: 1,
      hiddenWhen: ({ values }) => String(values['recurrence'] ?? '') !== 'monthly',
      requiredWhen: ({ values }) => String(values['recurrence'] ?? '') === 'monthly',
    },
    {
      key: 'categoryUUID',
      source: 'FinCategoryFcaUUID',
      label: 'financial.titles.category',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'financial/categories?status=1',
        uuidField: 'FcaUUID',
        labelField: 'FcaName',
        descriptionField: 'FcaCode',
        selectedLabelField: 'CategoryName',
        searchParam: 'q',
      },
    },
    {
      key: 'accountUUID',
      source: 'FinAccountFacUUID',
      label: 'financial.accounts.singular',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'financial/accounts?status=1',
        uuidField: 'FacUUID',
        labelField: 'FacName',
        selectedLabelField: 'AccountName',
        searchParam: 'q',
      },
    },
  ],
  payload: (values) => {
    const recurrence = String(values['recurrence'] ?? 'none');
    return {
      description: String(values['description'] ?? '').trim(),
      direction: values['direction'],
      amount: Number(values['amount']),
      date: values['date'] || null,
      recurrence,
      until: recurrence === 'monthly' ? values['until'] || null : null,
      categoryUUID: values['categoryUUID'] || null,
      accountUUID: values['accountUUID'] || null,
      status: Number(values['status'] ?? 1) === 1 ? 1 : 0,
    };
  },
});

@Component({
  selector: 'app-financial-forecast-entries',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialForecastEntriesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(financialForecastEntriesConfig);
  }
}
