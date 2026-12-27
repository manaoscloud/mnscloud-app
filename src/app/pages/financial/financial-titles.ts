import type {
  ConfigurableCrudColumn,
  ConfigurableCrudField,
  ConfigurableCrudListFilter,
  ConfigurableCrudQuickCreateConfig,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { quickCreateFor } from '../../shared/crud/configurable-crud/quick-create';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { formatReminderOffsetDays } from './alert-settings/reminder-steps';
import { auditFinancialExport } from './shared/financial-export-audit';
import { settlementsCollection } from './settlements';

/** Building blocks of the Financial title pages: receivables and payables differ only by party. */

export type FinancialTitleSpec = {
  /** Settlement direction and the title UUID field (`FinReceivableUUID`, `FinPayableUUID`). */
  direction: 'receivable' | 'payable';
  categoryKind: 'income' | 'expense';
  uuidField: string;
  /** Counterparty: customer of a receivable, supplier of a payable. */
  party: {
    key: string;
    source: string;
    label: string;
    nameField: string;
    endpoint: string;
    quickCreate: ConfigurableCrudQuickCreateConfig;
  };
  settlementsLabel: string;
};

export const FINANCIAL_TITLE_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'partial', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'canceled', label: 'Canceled' },
];

export const FINANCIAL_TITLE_FORM_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'canceled', label: 'Canceled' },
];

export const FINANCIAL_TITLE_AGING_OPTIONS = [
  { value: '1-15', label: '1 to 15 days' },
  { value: '16-30', label: '16 to 30 days' },
  { value: '31-60', label: '31 to 60 days' },
  { value: '61-90', label: '61 to 90 days' },
  { value: '90+', label: 'Over 90 days' },
];

/** Status behaviour, bulk delete and initial values shared by every title page. */
export function financialTitleBase(spec: FinancialTitleSpec) {
  return {
    bulkDelete: true,
    listExport: true,
    listExportExcludeColumns: [
      'CustomerDocument',
      'CustomerEmail',
      'SupplierDocument',
      'SupplierEmail',
      'BankAccount',
      'PayerBankData',
      'document',
      'email',
    ],
    listExportAudit: ({
      format,
      rows,
      capped,
      filters,
      api,
    }: {
      format: 'csv' | 'pdf';
      rows: number;
      capped: boolean;
      filters: Record<string, unknown>;
      api: Parameters<typeof auditFinancialExport>[0];
    }) =>
      auditFinancialExport(api, {
        resource: spec.direction === 'receivable' ? 'receivables' : 'payables',
        format,
        rows,
        capped,
        filters,
      }),
    serverSidePagination: true,
    serverSideFiltering: true,
    statusMode: 'string' as const,
    activeValue: 'open',
    inactiveValue: 'canceled',
    statusOptions: FINANCIAL_TITLE_STATUSES,
    activeStatusValues: ['open', 'partial', 'paid'],
    initialValues: {
      status: 'open',
      [spec.party.key]: '',
      description: '',
      docNumber: '',
      dueDate: null,
      competenceDate: null,
      amount: 0,
      categoryUUID: '',
      costCenterUUID: '',
      companyUUID: '',
      notes: '',
    },
    payload: financialTitlePayload,
  };
}

export function financialTitleColumns(spec: FinancialTitleSpec): ConfigurableCrudColumn[] {
  return [
    {
      id: 'description',
      label: 'Description',
      field: 'Description',
      uuidField: spec.uuidField,
      kind: 'identity',
    },
    {
      id: spec.party.key.replace(/UUID$/, ''),
      label: spec.party.label,
      field: spec.party.nameField,
    },
    { id: 'docNumber', label: 'Document number', field: 'DocNumber' },
    { id: 'category', label: 'financial.titles.category', field: 'CategoryName' },
    { id: 'dueDate', label: 'Due date', field: 'DueDate', kind: 'date' },
    {
      id: 'competenceDate',
      label: 'financial.titles.competence_date',
      field: 'CompetenceDate',
      kind: 'date',
    },
    {
      id: 'daysOverdue',
      label: 'Days overdue',
      field: 'DaysOverdue',
      kind: 'number',
      visibleWhen: (row) => Number(row['DaysOverdue'] ?? 0) > 0,
    },
    { id: 'amount', label: 'Amount', field: 'Amount', kind: 'currency' },
    { id: 'open', label: 'Open balance', field: 'OpenAmount', kind: 'currency' },
    { id: 'status', label: 'Status', field: 'Status', kind: 'status' },
  ];
}

export function financialTitleListFilters(
  spec: FinancialTitleSpec,
): ConfigurableCrudListFilter[] {
  return [
    {
      key: spec.party.key,
      label: spec.party.label,
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: spec.party.endpoint,
        searchParam: 'q',
        uuidField: spec.party.source,
        labelField: 'Name',
        selectedLabelField: spec.party.nameField,
      },
    },
    { key: 'dueFrom', label: 'Due from', type: 'date', span: 1 },
    { key: 'dueTo', label: 'Due to', type: 'date', span: 1 },
    {
      key: 'aging',
      label: 'Aging',
      type: 'select',
      options: FINANCIAL_TITLE_AGING_OPTIONS,
      translateOptions: true,
      span: 1,
    },
    {
      key: 'categoryUUID',
      label: 'financial.titles.category',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: `financial/categories?status=1&kind=${spec.categoryKind}`,
        searchParam: 'q',
        uuidField: 'FcaUUID',
        labelField: 'FcaName',
        descriptionField: 'FcaCode',
        selectedLabelField: 'CategoryName',
      },
    },
    {
      key: 'costCenterUUID',
      label: 'financial.titles.cost_center',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'registry/cost-centers?status=1',
        searchParam: 'q',
        uuidField: 'RccUUID',
        labelField: 'RccName',
        descriptionField: 'RccCode',
        selectedLabelField: 'CostCenterName',
      },
    },
    {
      key: 'companyUUID',
      label: 'Company',
      type: 'search-select',
      span: 1,
      remoteLookup: {
        endpoint: 'registry/companies?status=1',
        searchParam: 'q',
        uuidField: 'CompanyUUID',
        labelField: 'Name',
        selectedLabelField: 'CompanyName',
      },
    },
  ];
}

export function financialTitleFields(spec: FinancialTitleSpec): ConfigurableCrudField[] {
  return [
    {
      key: 'status',
      source: 'Status',
      label: 'Status',
      type: 'status',
      options: FINANCIAL_TITLE_FORM_STATUSES,
      span: 1,
    },
    {
      key: spec.party.key,
      source: spec.party.source,
      label: spec.party.label,
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: spec.party.endpoint,
        searchParam: 'q',
        uuidField: spec.party.source,
        labelField: 'Name',
        selectedLabelField: spec.party.nameField,
      },
      quickCreate: spec.party.quickCreate,
      span: 1,
    },
    { key: 'description', source: 'Description', label: 'Description', required: true, span: 1 },
    { key: 'docNumber', source: 'DocNumber', label: 'Document number', span: 1 },
    { key: 'dueDate', source: 'DueDate', label: 'Due date', type: 'date', required: true, span: 1 },
    {
      key: 'competenceDate',
      source: 'CompetenceDate',
      label: 'financial.titles.competence_date',
      type: 'date',
      span: 1,
    },
    {
      key: 'amount',
      source: 'Amount',
      label: 'Amount',
      type: 'currency',
      required: true,
      positive: true,
      span: 1,
    },
    {
      key: 'categoryUUID',
      source: 'CategoryUUID',
      label: 'financial.titles.category',
      type: 'search-select',
      span: 1,
      quickCreate: quickCreateFor('FinCategoryFcaUUID'),
      remoteLookup: {
        endpoint: `financial/categories?status=1&kind=${spec.categoryKind}`,
        searchParam: 'q',
        uuidField: 'FcaUUID',
        labelField: 'FcaName',
        descriptionField: 'FcaCode',
        selectedLabelField: 'CategoryName',
      },
    },
    {
      key: 'costCenterUUID',
      source: 'CostCenterUUID',
      label: 'financial.titles.cost_center',
      type: 'search-select',
      span: 1,
      quickCreate: quickCreateFor('RegCostCenterRccUUID'),
      remoteLookup: {
        endpoint: 'registry/cost-centers?status=1',
        searchParam: 'q',
        uuidField: 'RccUUID',
        labelField: 'RccName',
        descriptionField: 'RccCode',
        selectedLabelField: 'CostCenterName',
      },
    },
    {
      key: 'companyUUID',
      source: 'CompanyUUID',
      label: 'Company',
      type: 'search-select',
      span: 1,
      quickCreate: quickCreateFor('RegCompanyRcoUUID'),
      remoteLookup: {
        endpoint: 'registry/companies?status=1',
        searchParam: 'q',
        uuidField: 'CompanyUUID',
        labelField: 'Name',
        selectedLabelField: 'CompanyName',
      },
    },
    {
      key: 'notes',
      source: 'Notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ];
}

export function financialTitleRowActions(spec: FinancialTitleSpec): ConfigurableCrudRowAction[] {
  return [
    {
      key: 'settlements',
      label: spec.settlementsLabel,
      icon: 'payments',
      collection: settlementsCollection(spec.direction, spec.uuidField),
    },
  ];
}

/** Payload sent by both title pages: optional texts as null, amount as a number. */
export function financialTitlePayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
  return {
    ...payload,
    docNumber: payload['docNumber'] || null,
    notes: payload['notes'] || null,
    categoryUUID: payload['categoryUUID'] || null,
    costCenterUUID: payload['costCenterUUID'] || null,
    companyUUID: payload['companyUUID'] || null,
    competenceDate: payload['competenceDate'] || null,
    amount: Number(payload['amount']),
  };
}

export const RECEIVABLE_TITLE: FinancialTitleSpec = {
  direction: 'receivable',
  categoryKind: 'income',
  uuidField: 'FinReceivableUUID',
  party: {
    key: 'customerUUID',
    source: 'CustomerUUID',
    label: 'Customer',
    nameField: 'CustomerName',
    endpoint: 'registry/customers',
    quickCreate: quickCreateFor('RegCustomerRcuUUID'),
  },
  settlementsLabel: 'Receipts',
};

export const PAYABLE_TITLE: FinancialTitleSpec = {
  direction: 'payable',
  categoryKind: 'expense',
  uuidField: 'FinPayableUUID',
  party: {
    key: 'supplierUUID',
    source: 'SupplierUUID',
    label: 'Supplier',
    nameField: 'SupplierName',
    endpoint: 'registry/suppliers',
    quickCreate: quickCreateFor('RegSupplierRsuUUID'),
  },
  settlementsLabel: 'Payments',
};

export const REMINDER_LOG_STATUSES = [
  { value: 'pending', label: 'financial.receivables.reminders.status.pending' },
  { value: 'sent', label: 'financial.receivables.reminders.status.sent' },
  { value: 'skipped', label: 'financial.receivables.reminders.status.skipped' },
  { value: 'failed', label: 'financial.receivables.reminders.status.failed' },
];

/** Read-only reminder dispatch history for a single receivable. */
export function receivableRemindersConfig(parentUUID: string) {
  return defineCrud({
    endpoint: `financial/receivables/${parentUUID}/reminders`,
    uuidField: 'FrlUUID',
    pageTitle: 'financial.receivables.reminders.tab',
    pageDescription: 'financial.receivables.reminders.description',
    emptyLabel: 'financial.receivables.reminders.empty',
    readOnly: true,
    serverSidePagination: false,
    pagination: false,
    searchEnabled: false,
    statusFilter: false,
    statusMode: 'string',
    activeValue: 'sent',
    inactiveValue: 'failed',
    statusOptions: REMINDER_LOG_STATUSES,
    fields: [],
    columns: [
      {
        id: 'step',
        label: 'financial.receivables.reminders.step',
        field: 'FrsOffsetDays',
        uuidField: 'FrlUUID',
        kind: 'identity',
        value: (row, translate) => formatReminderOffsetDays(row['FrsOffsetDays'], translate),
      },
      {
        id: 'episode',
        label: 'financial.receivables.reminders.episode',
        field: 'FrlEpisodeDate',
        kind: 'date',
      },
      {
        id: 'charge',
        label: 'financial.receivables.reminders.charge',
        field: 'FinPayChargeFpcUUID',
        value: (row) =>
          String(row['FinPayChargeFpcUUID'] ?? row['FpcUUID'] ?? '').trim() || '—',
      },
      {
        id: 'status',
        label: 'Status',
        field: 'FrlStatus',
        kind: 'status',
        options: REMINDER_LOG_STATUSES,
      },
      {
        id: 'attempts',
        label: 'financial.receivables.reminders.attempts',
        field: 'FrlAttempts',
        kind: 'number',
      },
      {
        id: 'error',
        label: 'financial.receivables.reminders.error',
        field: 'FrlError',
        value: (row) => String(row['FrlError'] ?? '').trim() || '—',
      },
      {
        id: 'sentAt',
        label: 'financial.receivables.reminders.sent_at',
        field: 'FrlSentAt',
        kind: 'datetime',
      },
    ],
  });
}

/** A title page configuration except its endpoint, identity, texts and fields. */
export function financialTitleCrud(spec: FinancialTitleSpec) {
  return {
    ...financialTitleBase(spec),
    columns: financialTitleColumns(spec),
    listFilters: financialTitleListFilters(spec),
    rowActions: financialTitleRowActions(spec),
    ...(spec.direction === 'receivable'
      ? {
          relatedCollections: [
            {
              key: 'reminders',
              label: 'financial.receivables.reminders.tab',
              emptyLabel: 'financial.receivables.reminders.empty',
              endpoint: (parentUUID: string) => `financial/receivables/${parentUUID}/reminders`,
              deleteEndpoint: () => '',
              uuidField: 'FrlUUID',
              initialValues: {},
              fields: [],
              columns: [],
              config: (parentUUID: string) => receivableRemindersConfig(parentUUID),
            },
          ],
        }
      : {}),
  };
}
