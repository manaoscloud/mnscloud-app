import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudFieldContext,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const CATEGORY_KIND_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'income', label: 'financial.categories.kind.income' },
  { value: 'expense', label: 'financial.categories.kind.expense' },
];

export const CATEGORY_DRE_GROUP_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'revenue', label: 'financial.categories.dre_group.revenue' },
  { value: 'deduction', label: 'financial.categories.dre_group.deduction' },
  { value: 'cost', label: 'financial.categories.dre_group.cost' },
  { value: 'operating_expense', label: 'financial.categories.dre_group.operating_expense' },
  { value: 'financial', label: 'financial.categories.dre_group.financial' },
  { value: 'other', label: 'financial.categories.dre_group.other' },
];

const INCOME_DRE_GROUPS = new Set(['revenue', 'financial', 'other']);
const EXPENSE_DRE_GROUPS = new Set([
  'deduction',
  'cost',
  'operating_expense',
  'financial',
  'other',
]);

export function dreGroupOptionsForKind(kind: unknown): readonly ConfigurableCrudOption[] {
  const allowed = String(kind ?? '') === 'income' ? INCOME_DRE_GROUPS : EXPENSE_DRE_GROUPS;
  return CATEGORY_DRE_GROUP_OPTIONS.filter((opt) => allowed.has(String(opt.value)));
}

const statusOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

const isSystemRow = ({ editing, values }: ConfigurableCrudFieldContext): boolean =>
  editing && Number(values['isSystem'] ?? 0) === 1;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export const financialCategoriesConfig = defineCrud({
  serverSidePagination: true,
  serverSideFiltering: true,
  endpoint: 'financial/categories',
  uuidField: 'FcaUUID',
  pageTitle: 'Financial Categories',
  pageDescription:
    'Chart of categories for receivables, payables and the managerial income statement (DRE).',
  createTitle: 'New financial category',
  editTitle: 'Edit financial category',
  searchPlaceholder: 'Code or name',
  emptyLabel: 'No financial categories found.',
  savedMessage: 'Financial category saved.',
  canDelete: true,
  bulkDelete: 'per-row',
  canDeleteRow: (row) => Number(row['FcaIsSystem'] ?? 0) !== 1,
  statusOptions,
  initialValues: {
    status: 1,
    code: '',
    name: '',
    kind: 'expense',
    dreGroup: 'operating_expense',
    parentUUID: '',
    sortOrder: 0,
    isSystem: 0,
  },
  listFilters: [
    {
      key: 'kind',
      label: 'financial.categories.field.kind',
      type: 'select',
      options: CATEGORY_KIND_OPTIONS,
      translateOptions: true,
      span: 1,
    },
  ],
  fieldChange: (key, value, next) => {
    if (key !== 'kind') return next;
    const allowed = String(value) === 'income' ? INCOME_DRE_GROUPS : EXPENSE_DRE_GROUPS;
    if (allowed.has(String(next['dreGroup'] ?? ''))) return next;
    return {
      ...next,
      dreGroup: String(value) === 'income' ? 'revenue' : 'operating_expense',
    };
  },
  columns: [
    { id: 'code', label: 'Code', field: 'FcaCode', uuidField: 'FcaUUID', kind: 'identity' },
    { id: 'name', label: 'Name', field: 'FcaName' },
    {
      id: 'kind',
      label: 'financial.categories.field.kind',
      field: 'FcaKind',
      options: CATEGORY_KIND_OPTIONS,
    },
    {
      id: 'dreGroup',
      label: 'financial.categories.field.dre_group',
      field: 'FcaDreGroup',
      options: CATEGORY_DRE_GROUP_OPTIONS,
    },
    { id: 'parent', label: 'financial.categories.field.parent', field: 'ParentName' },
    {
      id: 'origin',
      label: 'financial.categories.field.origin',
      field: 'FcaIsSystem',
      kind: 'status',
      sortable: false,
      value: (row, translate) =>
        Number(row['FcaIsSystem'] ?? 0) === 1
          ? translate('financial.categories.system_badge')
          : '—',
      chipClass: (_value, row) =>
        Number(row['FcaIsSystem'] ?? 0) === 1 ? 'chip-info' : 'chip-skipped',
    },
    { id: 'status', label: 'Status', field: 'FcaStatus', kind: 'status' },
  ],
  fields: [
    {
      key: 'status',
      source: 'FcaStatus',
      label: 'Status',
      type: 'status',
      span: 1,
      options: statusOptions,
    },
    {
      key: 'code',
      source: 'FcaCode',
      label: 'Code',
      required: true,
      span: 1,
      disabledWhen: isSystemRow,
    },
    {
      key: 'name',
      source: 'FcaName',
      label: 'Name',
      required: true,
      span: 1,
    },
    {
      key: 'kind',
      source: 'FcaKind',
      label: 'financial.categories.field.kind',
      type: 'select',
      required: true,
      span: 1,
      options: CATEGORY_KIND_OPTIONS,
      disabledWhen: isSystemRow,
    },
    {
      key: 'dreGroup',
      source: 'FcaDreGroup',
      label: 'financial.categories.field.dre_group',
      type: 'select',
      required: true,
      span: 1,
      options: CATEGORY_DRE_GROUP_OPTIONS,
      optionsWhen: ({ values }) => dreGroupOptionsForKind(values['kind']),
      disabledWhen: isSystemRow,
    },
    {
      key: 'parentUUID',
      source: 'FcaParentFcaUUID',
      label: 'financial.categories.field.parent',
      type: 'search-select',
      span: 1,
      disabledWhen: isSystemRow,
      quickCreate: false,
      quickCreateExemptReason: 'Parent categories are created directly on this categories page.',
      remoteLookup: {
        endpoint: 'financial/categories?status=1',
        uuidField: 'FcaUUID',
        labelField: 'FcaName',
        descriptionField: 'FcaCode',
        selectedLabelField: 'ParentName',
        parameters: { kind: 'kind' },
        searchParam: 'q',
        accept: (item) => !item['FcaParentFcaUUID'],
      },
    },
    {
      key: 'sortOrder',
      source: 'FcaSortOrder',
      label: 'financial.categories.field.sort_order',
      type: 'number',
      span: 1,
    },
    {
      key: 'isSystem',
      source: 'FcaIsSystem',
      label: 'System',
      hidden: true,
    },
  ],
  payload: (values) => ({
    code: text(values['code']),
    name: text(values['name']),
    kind: values['kind'],
    dreGroup: values['dreGroup'],
    parentUUID: values['parentUUID'] || null,
    sortOrder: Number(values['sortOrder'] ?? 0) || 0,
    status: Number(values['status'] ?? 1) === 1 ? 1 : 0,
  }),
});

@Component({
  selector: 'app-financial-categories',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialCategoriesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(financialCategoriesConfig);
  }
}
