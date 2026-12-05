import { ConfigurableCrudOption } from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';

/** Release lifecycle of a bank partner (GET/PUT system/pay/bank-partner-releases). */
export const RELEASE_ENDPOINT = 'system/pay/bank-partner-releases';
export const RELEASED = 'released';

export const releaseStateOptions: readonly ConfigurableCrudOption[] = [
  { value: 'development', label: 'In development' },
  { value: 'homologation', label: 'In homologation' },
  { value: 'released', label: 'Released' },
  { value: 'suspended', label: 'Suspended' },
];

export const releaseProviderOptions: readonly ConfigurableCrudOption[] = [
  { value: 'inter_business', label: 'Inter Empresas' },
  { value: 'asaas', label: 'Asaas' },
];

const stateChip = (value: unknown): string => {
  switch (String(value ?? '')) {
    case 'released':
      return 'status-active';
    case 'suspended':
      return 'status-inactive';
    default:
      return '';
  }
};

export const bankReleasesConfig = defineCrud({
  serverSidePagination: false,
  endpoint: RELEASE_ENDPOINT,
  uuidField: 'provider',
  pageTitle: 'Pay — Bank release',
  pageDescription: 'pay.description.bankReleases',
  searchPlaceholder: 'Bank',
  emptyLabel: 'No banks found.',
  // The lifecycle is changed through audited row actions only.
  canCreate: false,
  canEdit: false,
  canDelete: false,
  // crud-bulk-delete-exempt: bank release rows are a fixed catalog; they are never deleted.
  bulkDelete: false,
  initialValues: {},
  fields: [],
  columns: [
    {
      id: 'provider',
      label: 'Bank',
      field: 'provider',
      kind: 'identity',
      options: releaseProviderOptions,
    },
    {
      id: 'state',
      label: 'Release state',
      field: 'state',
      options: releaseStateOptions,
      chipClass: stateChip,
    },
    { id: 'checklist', label: 'Checklist reference', field: 'checklistRef', kind: 'text' },
    { id: 'updated', label: 'Updated at', field: 'updatedAt', kind: 'datetime' },
    { id: 'exceptions', label: 'Tenant exceptions', field: 'tenantExceptions', kind: 'number' },
  ],
  rowActions: [
    { key: 'state', label: 'Change state', icon: 'published_with_changes' },
    { key: 'history', label: 'History', icon: 'history' },
    { key: 'tenants', label: 'Tenants with access', icon: 'groups' },
  ],
});
