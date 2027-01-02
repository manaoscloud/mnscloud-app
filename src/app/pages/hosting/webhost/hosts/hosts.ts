import { AuthService } from '../../../../services/auth.service';
import { readStoredEnvironmentUUID } from '../../../../core/environment/environment-context';
import { hasEffectivePermission } from '../../../../core/guards/permission.guard';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';
import { openDataViewerDialog } from '../../../../shared/data-viewer-dialog/data-viewer-dialog';
import { importAvailable, isObservedHost, unlinkObservedHost } from './import-session';
import { WebhostImportDialog } from './import-dialog';
import { WebhostConnectionProfileDialog } from './connection-profile-dialog';
import { WebhostDnsSetupDialog } from './dns-setup-dialog';
import { webhostResaleActions } from './resale-actions';
import { Component, computed, inject, signal } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudColumn,
  ConfigurableCrudFilters,
  ConfigurableCrudFilterAction,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import type { HostingDnsRegisterOption } from '../webhost.types';
import {
  WEBHOST_HOST_STATUS_OPTIONS,
  YES_NO_OPTIONS,
  appendWebhostListParams,
  asRecord,
  lifecycleChipClass,
  normalizeString,
  truthyNumber,
} from '../webhost-shared';

type PlanCatalogOption = {
  HwlUUID: string;
  HwlName: string;
  HwlIsActive: number;
  HwlCurrency?: string | null;
  HwlPrice?: number | string | null;
};

type CustomerOption = {
  CustomerUUID: string;
  Name: string;
  Document?: string | null;
};

const PROVISION_ACTION: ConfigurableCrudRowAction = {
  key: 'provision',
  label: 'Provision',
  icon: 'cloud_upload',
  tooltip: 'Provision',
};
const SYNC_ACTION: ConfigurableCrudRowAction = {
  key: 'sync',
  label: 'Sync',
  icon: 'sync',
  tooltip: 'Sync',
};
const SUSPEND_ACTION: ConfigurableCrudRowAction = {
  key: 'suspend',
  label: 'Suspend',
  icon: 'pause_circle',
  tooltip: 'Suspend',
};
const UNSUSPEND_ACTION: ConfigurableCrudRowAction = {
  key: 'unsuspend',
  label: 'Unsuspend',
  icon: 'play_circle',
  tooltip: 'Unsuspend',
};
const CONFIGURE_ACTION: ConfigurableCrudRowAction = {
  key: 'configure',
  label: 'webhost.connection.configure',
  icon: 'mail',
  tooltip: 'webhost.connection.configure',
};
const DNS_ACTION: ConfigurableCrudRowAction = {
  key: 'dns',
  label: 'webhost.dns.action',
  icon: 'dns',
  tooltip: 'webhost.dns.action',
};

/** Filter: provisioned yes/no only (create already queues provision). */
const PROVISIONED_FILTER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'provisioned', label: 'Yes' },
  { value: 'not_provisioned', label: 'No' },
];

export function webhostBillingStateLabel(
  state: unknown,
  translate: (key: string) => string,
): string {
  switch (String(state ?? '')) {
    case 'SUSPEND_PENDING':
    case 'SUSPENDED':
      return translate('webhost.billing.suspended');
    case 'UNSUSPEND_PENDING':
      return translate('webhost.billing.reactivating');
    case 'REMOVE_PENDING':
      return translate('webhost.billing.removalPending');
    default:
      return '';
  }
}

export function formatWebhostMoney(
  value: number | string | null | undefined,
  currency: string | null | undefined,
): string {
  const code = String(currency || 'BRL').toUpperCase();
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return `${code} —`;
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: code }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

const HOST_CONFIG: ConfigurableCrudConfig = {
  endpoint: 'hosting/webhost/hosts',
  uuidField: 'HwhUUID',
  pageTitle: 'Webhost Hosts',
  pageDescription:
    'Manage Webhost accounts linked to plans and domain registers. Create starts provisioning automatically.',
  createTitle: 'New webhost host',
  editTitle: 'Edit webhost host',
  dialogDescription:
    'Configure host identity, customer, plan and domain. Provision starts automatically.',
  searchPlaceholder: 'Name, register, username or customer',
  emptyLabel: 'No webhost hosts found.',
  deleteTitle: 'Delete webhost host',
  deleteMessage:
    'Delete this webhost host? If it is provisioned on the provider, it will be removed automatically.',
  deleteSelectedTitle: 'Delete selected webhost hosts',
  deleteSelectedMessage:
    'Delete {count} selected webhost hosts? Provisioned accounts will be removed from the provider automatically.',
  savedMessage: 'Webhost host saved successfully.',
  deletedMessage: 'Webhost host deleted successfully.',
  deleteFailedMessage: 'Failed to delete webhost host.',
  statusMode: 'number',
  activeValue: 1,
  inactiveValue: 0,
  bulkDelete: true,
  canEditRow: (row) => !isObservedHost(row),
  canDeleteRow: (row) => !isObservedHost(row),
  statusFilter: true,
  tabLabels: {
    notes: 'Notes',
  },
  rowActions: [PROVISION_ACTION, SYNC_ACTION, SUSPEND_ACTION, UNSUSPEND_ACTION],
  listFilters: [
    {
      key: 'customerUUID',
      label: 'Customer',
      paramKey: 'customerUUID',
      type: 'search-select',
      placeholder: 'Search customers',
      emptyLabel: 'No records found.',
    },
    {
      key: 'planUUID',
      label: 'Plan',
      paramKey: 'planUUID',
      type: 'search-select',
      placeholder: 'Search plans',
      emptyLabel: 'No records found.',
    },
    {
      key: 'hostingDnsRegisterUUID',
      label: 'Register',
      paramKey: 'hostingDnsRegisterUUID',
      type: 'search-select',
      placeholder: 'Search registers',
      emptyLabel: 'No records found.',
    },
    {
      key: 'provisionStatus',
      label: 'Provisioned',
      paramKey: 'provisionStatus',
      type: 'search-select',
      placeholder: 'Search',
      emptyLabel: 'No records found.',
    },
  ],
  initialValues: {
    name: '',
    customerUUID: '',
    planUUID: '',
    hostingDnsRegisterUUID: '',
    notes: '',
    status: 1,
  },
  columns: [
    {
      id: 'origin',
      label: 'webhostImport.origin',
      value: (row, t) =>
        t(isObservedHost(row) ? 'webhostImport.adopted' : 'webhostImport.provisioned'),
    },
    {
      id: 'situation',
      label: 'Situation',
      kind: 'status',
      field: 'HwhStatus',
      options: WEBHOST_HOST_STATUS_OPTIONS,
      className: 'status-col',
      chipClass: lifecycleChipClass,
    },
    { id: 'name', label: 'Name', kind: 'identity', field: 'HwhName', uuidField: 'HwhUUID' },
    {
      id: 'customer',
      label: 'Customer',
      kind: 'related',
      field: 'CustomerName',
      uuidField: 'RegCustomerRcuUUID',
    },
    { id: 'domain', label: 'Domain', field: 'DomainLabel' },
    {
      id: 'plan',
      label: 'Plan',
      kind: 'related',
      field: 'PlanName',
      uuidField: 'HostingWebhostPlanHwlUUID',
    },
    { id: 'provider', label: 'Provider', field: 'ProviderName' },
    { id: 'user', label: 'Username', field: 'HwhUsername', copyable: true },
    { id: 'tempUrl', label: 'Temp URL', field: 'HostTempUrlLabel', copyable: true },
    {
      id: 'provision',
      label: 'Provisioned',
      kind: 'status',
      field: 'ProvisionedLabel',
      options: YES_NO_OPTIONS,
      className: 'status-col',
      chipClass: lifecycleChipClass,
    },
    {
      id: 'status',
      label: 'Status',
      kind: 'status',
      field: 'HwhIsActive',
      className: 'status-col',
    },
    {
      id: 'billing',
      label: 'Webhost billing status',
      kind: 'status',
      field: 'HwhBillingState',
      className: 'status-col',
      value: (row, t) => webhostBillingStateLabel(row['HwhBillingState'], t),
      chipClass: () => 'chip-warning',
      visibleWhen: (row) => Boolean(String(row['HwhBillingState'] ?? '').trim()),
    },
  ],
  fields: [
    {
      key: 'status',
      source: 'HwhIsActive',
      payloadKey: 'status',
      label: 'Status',
      type: 'status',
      span: 1,
    },
    {
      key: 'customerUUID',
      source: 'RegCustomerRcuUUID',
      payloadKey: 'customerUUID',
      label: 'Customer',
      type: 'search-select',
      disabledWhen: ({ editing }) => editing,
      help: 'webhostResale.identityLocked',
      required: true,
      span: 1,
    },
    {
      key: 'planUUID',
      source: 'HostingWebhostPlanHwlUUID',
      payloadKey: 'planUUID',
      label: 'Plan',
      type: 'search-select',
      disabledWhen: ({ editing }) => editing,
      help: 'webhostResale.identityLocked',
      required: true,
      span: 1,
    },
    {
      key: 'hostingDnsRegisterUUID',
      source: 'HostingDnsRegisterHrgUUID',
      payloadKey: 'hostingDnsRegisterUUID',
      label: 'Register',
      type: 'search-select',
      disabledWhen: ({ editing }) => editing,
      help: 'webhostResale.identityLocked',
      required: true,
      span: 1,
    },
    { key: 'name', source: 'HwhName', payloadKey: 'name', label: 'Name', required: true, span: 1 },
    {
      key: 'notes',
      payloadKey: 'notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
    },
  ],
};

@Component({
  selector: 'app-hosting-webhost-hosts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class HostingWebhostHostsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly importAuth = inject(AuthService);
  private readonly importEnabled = signal(false);
  private importTenant: string | null = null;
  private importGeneration: number | null = null;
  private readonly customers = signal<CustomerOption[]>([]);
  private readonly plans = signal<PlanCatalogOption[]>([]);
  private readonly registers = signal<HostingDnsRegisterOption[]>([]);
  private readonly rootEndpoint = computed(() => 'hosting/webhost');
  private readonly endpoint = computed(() => `${this.rootEndpoint()}/hosts`);

  private readonly customerOptions = computed<ConfigurableCrudOption[]>(() =>
    this.customers().map((customer) => ({
      value: customer.CustomerUUID,
      label: customer.Name,
      description: customer.Document ?? undefined,
      searchText: [customer.Name, customer.Document].filter(Boolean).join(' '),
    })),
  );
  private readonly planOptions = computed<ConfigurableCrudOption[]>(() =>
    this.plans()
      .filter((plan) => plan.HwlIsActive === 1)
      .map((plan) => ({
        value: plan.HwlUUID,
        label: plan.HwlName,
        searchText: plan.HwlName,
      })),
  );
  private readonly registerOptions = computed<ConfigurableCrudOption[]>(() => {
    const customerUUID = String(
      this.formValues()['customerUUID'] || this.listFilterValues()['customerUUID'] || '',
    );
    return this.registers()
      .filter((register) => register.HrgStatus === undefined || register.HrgStatus === 1)
      .filter((register) => !customerUUID || register.RegCustomerRcuUUID === customerUUID)
      .map((register) => ({
        value: register.HrgUUID,
        label: register.HrgName,
        description: register.CustomerName ?? undefined,
        searchText: `${register.HrgName} ${register.CustomerName ?? ''}`,
      }));
  });

  constructor() {
    super(HOST_CONFIG);
    const planField = this.config.fields.find((field) => field.key === 'planUUID');
    if (planField) {
      planField.helpWhen = ({ editing, values }) => {
        if (editing || !String(values['planUUID'] ?? '').trim()) return '';
        return 'webhost.billing.monthlyPrice';
      };
      planField.helpParams = ({ values }) => {
        const plan = this.plans().find((item) => item.HwlUUID === String(values['planUUID'] ?? ''));
        return { price: formatWebhostMoney(plan?.HwlPrice, plan?.HwlCurrency) };
      };
    }
    void Promise.all([this.fetchCustomers(), this.fetchPlans(), this.fetchRegisters()]);
  }

  protected override listEndpoint(): string {
    return this.endpoint();
  }

  protected override createEndpoint(): string {
    return this.endpoint();
  }

  protected override updateEndpoint(): string {
    return this.endpoint();
  }

  protected override deleteEndpointFor(_row: ConfigurableCrudRecord): string {
    return this.endpoint();
  }

  protected override bulkDeleteEndpoint(): string {
    return `${this.endpoint()}/bulk`;
  }

  override statusChipTooltip(row: ConfigurableCrudRecord, column: ConfigurableCrudColumn): string {
    if (column.id === 'billing') return normalizeString(row['HwhBillingError']) ?? '';
    return super.statusChipTooltip(row, column);
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    if (key === 'customerUUID') return this.customerOptions();
    if (key === 'planUUID') return this.planOptions();
    if (key === 'hostingDnsRegisterUUID') return this.registerOptions();
    if (key === 'provisionStatus') return PROVISIONED_FILTER_OPTIONS;
    return [];
  }

  protected override async fetchItems(filters: ConfigurableCrudFilters) {
    await Promise.all([
      this.customers().length ? Promise.resolve() : this.fetchCustomers(),
      this.plans().length ? Promise.resolve() : this.fetchPlans(),
      this.registers().length ? Promise.resolve() : this.fetchRegisters(),
    ]);
    await this.loadImportAvailability();
    const params = new URLSearchParams();
    const nextFilters: ConfigurableCrudFilters = {
      ...filters,
      extra: { ...filters.extra },
    };
    const provisionFilter = String(nextFilters.extra['provisionStatus'] ?? '');
    if (provisionFilter === 'not_provisioned') {
      delete nextFilters.extra['provisionStatus'];
    }
    appendWebhostListParams(params, nextFilters, this.listFilters());
    const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
      `${this.listEndpoint()}?${params.toString()}`,
    );
    let items = (response?.data?.items ?? []).map((item) => {
      const config = asRecord(item['HwhConfig']);
      const ip = normalizeString(config['ip'] ?? config['ipAddress'] ?? '');
      const username = normalizeString(item['HwhUsername']);
      const temporaryUrl =
        normalizeString(config['temporaryUrl']) ||
        (ip && username ? `http://${ip}/~${username}/` : null);
      const registerName = normalizeString(item['RegisterName']);
      const domainName = normalizeString(item['DomainName']);
      const provisionStatus = String(item['HwhProvisionStatus'] ?? '');
      const provisioned = provisionStatus === 'provisioned' ? 1 : 0;
      return {
        ...item,
        HwhConfig: config,
        HostIpLabel: ip || '—',
        HostTempUrlLabel: temporaryUrl || '—',
        CustomerEmail: normalizeString(item['CustomerEmail']) || '—',
        DomainLabel: registerName || domainName || '—',
        ProvisionedLabel: provisioned,
        HwhProvisionStatusDisplay: provisionStatus,
      };
    });
    if (provisionFilter === 'not_provisioned') {
      items = items.filter((item) => Number(item['ProvisionedLabel']) !== 1);
    }
    return items;
  }

  protected override onFieldValueChanged(key: string, value: unknown): void {
    if (key !== 'customerUUID') return;
    const registerUUID = String(this.formValues()['hostingDnsRegisterUUID'] ?? '');
    const register = this.registers().find((item) => item.HrgUUID === registerUUID);
    if (register && register.RegCustomerRcuUUID !== String(value ?? '')) {
      this.patchFormValues({ hostingDnsRegisterUUID: '' });
    }
  }

  protected override formValuesFromRecord(row: ConfigurableCrudRecord): ConfigurableCrudRecord {
    this.ensureRegisterOption(row);
    const config = asRecord(row['HwhConfig']);
    return {
      ...super.formValuesFromRecord(row),
      status: truthyNumber(row['HwhIsActive']),
      notes: String(config['notes'] ?? ''),
    };
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const registerUUID = String(payload['hostingDnsRegisterUUID'] ?? '');
    const customerUUID = String(payload['customerUUID'] ?? '');
    const register = this.registers().find((item) => item.HrgUUID === registerUUID);
    if (!register || register.RegCustomerRcuUUID !== customerUUID) {
      return this.rejectField(
        'hostingDnsRegisterUUID',
        'Select a register linked to the selected customer.',
      );
    }
    return true;
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      name: payload['name'],
      customerUUID: payload['customerUUID'],
      planUUID: payload['planUUID'],
      hostingDnsRegisterUUID: payload['hostingDnsRegisterUUID'],
      config: {
        notes: normalizeString(payload['notes']),
      },
      isActive: truthyNumber(payload['status']) === 1,
    };
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    if (isObservedHost(row))
      return [
        { key: 'observation', label: 'webhostImport.observation', icon: 'visibility' },
        ...(this.canImport()
          ? [{ key: 'unlink', label: 'webhostImport.unlink', icon: 'link_off' }]
          : []),
      ];
    const provisionStatus = String(row['HwhProvisionStatus'] ?? '');
    const provisioned = provisionStatus === 'provisioned';
    const pendingOrProvisioning =
      provisionStatus === 'pending' || provisionStatus === 'provisioning';
    const suspended = String(row['HwhStatus'] ?? '') === 'suspended';
    const actions: ConfigurableCrudRowAction[] = [];
    if (!provisioned && !pendingOrProvisioning) {
      actions.push(PROVISION_ACTION);
    }
    if (provisioned) {
      actions.push(SYNC_ACTION);
      actions.push(suspended ? UNSUSPEND_ACTION : SUSPEND_ACTION);
    }
    return [CONFIGURE_ACTION, DNS_ACTION, ...actions, ...webhostResaleActions(row)];
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    const uuid = String(row['HwhUUID'] ?? '');
    if (!uuid) return;
    if (isObservedHost(row)) {
      const session = this.importAuth.sessionGeneration();
      if (action.key === 'observation') {
        openDataViewerDialog(this.dialog, {
          title: 'webhostImport.observation',
          description: 'webhostImport.observationNotice',
          details: [
            { label: 'Name', value: row['HwhName'] },
            { label: 'Username', value: row['HwhUsername'] },
            { label: 'Domain', value: row['DomainLabel'] },
            { label: 'webhostImport.origin', value: 'webhostImport.adopted', translate: true },
          ],
        });
      }
      if (action.key === 'unlink' && this.canImport()) {
        const tenant = readStoredEnvironmentUUID();
        const revision = row['HwhRevision'];
        if (
          revision == null ||
          !(await this.confirmAction(
            'webhostImport.unlink',
            'webhostImport.unlinkNotice',
            'webhostImport.unlink',
          ))
        )
          return;
        if (
          tenant !== readStoredEnvironmentUUID() ||
          session !== this.importAuth.sessionGeneration() ||
          !this.canImport()
        )
          return;
        this.mutating.set(true);
        try {
          await unlinkObservedHost(this.api, row);
          if (
            tenant !== readStoredEnvironmentUUID() ||
            session !== this.importAuth.sessionGeneration()
          )
            return;
          this.refreshList();
        } catch {
          if (
            tenant !== readStoredEnvironmentUUID() ||
            session !== this.importAuth.sessionGeneration()
          )
            return;
          this.snack.error(this.t('webhostImport.failed'));
        } finally {
          this.mutating.set(false);
        }
      }
      return;
    }
    if (action.key === 'configure') {
      this.dialog.open(WebhostConnectionProfileDialog, {
        data: { hostUuid: uuid },
        width: 'min(900px, 96vw)',
        maxWidth: '96vw',
        maxHeight: '94vh',
      });
      return;
    }
    if (action.key === 'dns') {
      this.dialog.open(WebhostDnsSetupDialog, {
        data: { hostUuid: uuid },
        width: 'min(1000px, 96vw)',
        maxWidth: '96vw',
        maxHeight: '94vh',
      });
      return;
    }
    if (!['provision', 'sync', 'suspend', 'unsuspend'].includes(action.key)) {
      return;
    }
    this.mutating.set(true);
    try {
      const response = await this.api.post(`${this.endpoint()}/${uuid}/${action.key}`, {});
      this.trackOperation(response);
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || this.t(`Failed to ${action.key} webhost host.`));
    } finally {
      this.mutating.set(false);
    }
  }

  private canImport(): boolean {
    const permissions = this.importAuth.user()?.permissions ?? [];
    return (
      this.importEnabled() &&
      !!this.importTenant &&
      this.importTenant === readStoredEnvironmentUUID() &&
      this.importGeneration === this.importAuth.sessionGeneration() &&
      hasEffectivePermission(permissions, 'platform.master.access') &&
      hasEffectivePermission(permissions, 'platform.hosting.webhost.manage')
    );
  }

  private async loadImportAvailability(): Promise<void> {
    this.importEnabled.set(false);
    const tenant = readStoredEnvironmentUUID();
    const permissions = this.importAuth.user()?.permissions ?? [];
    if (
      !tenant ||
      !hasEffectivePermission(permissions, 'platform.master.access') ||
      !hasEffectivePermission(permissions, 'platform.hosting.webhost.manage')
    )
      return;
    const generation = this.importAuth.sessionGeneration();
    const enabled = await importAvailable(this.api);
    if (
      tenant !== readStoredEnvironmentUUID() ||
      generation !== this.importAuth.sessionGeneration()
    )
      return;
    this.importGeneration = generation;
    this.importTenant = tenant;
    this.importEnabled.set(enabled);
  }

  override filterActions(): readonly ConfigurableCrudFilterAction[] {
    return this.canImport()
      ? [{ key: 'import', label: 'webhostImport.open', icon: 'download' }]
      : [];
  }

  override async handleFilterAction(action: ConfigurableCrudFilterAction): Promise<void> {
    if (action.key !== 'import' || !this.canImport()) return;
    await this.loadImportAvailability();
    if (!this.canImport()) return;
    await this.openFormOnlyDialog(
      defineCrud({
        endpoint: 'hosting/webhost/imports/preview',
        uuidField: 'HwhUUID',
        pageTitle: 'webhostImport.preview',
        pageDescription: 'webhostImport.notice',
        createTitle: 'webhostImport.preview',
        dialogDescription: 'webhostImport.previewHelp',
        initialValues: {
          name: '',
          customerUUID: '',
          planUUID: '',
          hostingDnsRegisterUUID: '',
          username: '',
        },
        fieldChange: (key, _value, values) =>
          key === 'customerUUID' ? { ...values, hostingDnsRegisterUUID: '' } : values,
        fields: [
          { key: 'name', label: 'Name', required: true, span: 1 },
          {
            key: 'customerUUID',
            source: 'RegCustomerRcuUUID',
            label: 'Customer',
            type: 'search-select',
            required: true,
            span: 1,
            remoteLookup: {
              endpoint: 'registry/customers?status=1',
              uuidField: 'CustomerUUID',
              labelField: 'Name',
            },
          },
          {
            key: 'planUUID',
            source: 'HostingWebhostPlanHwlUUID',
            label: 'Plan',
            type: 'search-select',
            required: true,
            span: 1,
            remoteLookup: {
              endpoint: 'hosting/webhost/plans?status=1',
              uuidField: 'HwlUUID',
              labelField: 'HwlName',
            },
          },
          {
            key: 'hostingDnsRegisterUUID',
            source: 'HostingDnsRegisterHrgUUID',
            label: 'Register',
            type: 'search-select',
            required: true,
            span: 1,
            remoteLookup: {
              endpoint: 'hosting/dns/registers?availableFor=host&status=1',
              uuidField: 'HrgUUID',
              labelField: 'HrgName',
              parameters: { customerUUID: 'customerUUID' },
            },
          },
          {
            key: 'username',
            label: 'Username',
            help: 'webhostImport.usernameHelp',
            required: true,
            span: 1,
          },
        ],
        columns: [],
      }),
      WebhostImportDialog,
    );
  }

  private async fetchPlans(): Promise<void> {
    try {
      const pickerRoot = 'hosting/webhost';
      const response = await this.api.get<{ data?: { items?: PlanCatalogOption[] } }>(
        `${pickerRoot}/plans?limit=500&offset=0&status=1`,
      );
      this.plans.set(response?.data?.items ?? []);
    } catch (error) {
      this.plans.set([]);
      this.snack.error(this.errorMessage(error) || this.t('Failed to load webhost plans.'));
    }
  }

  private async fetchCustomers(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: CustomerOption[] } }>(
        'registry/customers?status=1&limit=500&offset=0',
      );
      this.customers.set(response?.data?.items ?? []);
    } catch (error) {
      this.customers.set([]);
      this.snack.error(this.errorMessage(error) || this.t('Failed to load customers.'));
    }
  }

  private async fetchRegisters(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: HostingDnsRegisterOption[] } }>(
        'hosting/dns/registers?availableFor=host&status=1&limit=500&offset=0',
      );
      this.registers.set(response?.data?.items ?? []);
    } catch (error) {
      this.registers.set([]);
      this.snack.error(this.errorMessage(error) || this.t('Failed to load domain registers.'));
    }
  }

  private ensureRegisterOption(row: ConfigurableCrudRecord) {
    const registerUUID = String(row['HostingDnsRegisterHrgUUID'] ?? '');
    if (!registerUUID) return;
    if (this.registers().some((item) => item.HrgUUID === registerUUID)) return;
    const name = normalizeString(row['RegisterName']) || normalizeString(row['DomainName']);
    if (!name) return;
    this.registers.update((current) => [
      ...current,
      {
        HrgUUID: registerUUID,
        HrgName: name,
        RegCustomerRcuUUID: row['RegCustomerRcuUUID'] as string | null | undefined,
        CustomerName: row['CustomerName'] as string | null | undefined,
        HrgStatus: 1,
      },
    ]);
  }
}
