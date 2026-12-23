import { dnsCrudConfig } from '../dns-scope';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudFilters,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { readStoredEnvironmentUUID } from '../../../../core/environment/environment-context';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';
import { DNS_BOOLEAN_OPTIONS } from '../../../dns/dns-input';

/** DNSSEC state read right before its form opens (zones on the MNSCloud DNS provider, D7b). */
let dnssecValues: ConfigurableCrudRecord = {};
/** Zone visibility read right before its form opens (private zones, PD3). */
let visibilityValues: ConfigurableCrudRecord = {};
const DNS_VISIBILITY_OPTIONS = [
  { value: 'public', label: 'dns.visibilityPublic' },
  { value: 'private', label: 'dns.visibilityPrivate' },
];

const IN_FLIGHT_OPERATION_STATES = new Set(['queued', 'running', 'waiting_retry', 'verifying']);

const DOMAIN_SYNC_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'not_configured', label: 'Not configured' },
  { value: 'queued', label: 'Queued' },
  { value: 'pending', label: 'Pending' },
  { value: 'running', label: 'Processing' },
  { value: 'waiting_retry', label: 'Retrying' },
  { value: 'verifying', label: 'Verifying' },
  { value: 'active', label: 'Provisioned' },
  { value: 'failed', label: 'Failed' },
  { value: 'blocked', label: 'Needs attention' },
  { value: 'unsupported', label: 'Unsupported' },
];

const PROVISION_DOMAIN_ACTION: ConfigurableCrudRowAction = {
  key: 'provision',
  label: 'Provision',
  icon: 'cloud_sync',
  tooltip: 'Provision DNS domain',
};

const ADOPTED_ZONE_DELETE_MESSAGE =
  'This DNS zone was adopted from the provider and is never deleted by MNSCloud. Archive the domain registration instead; the zone stays on the provider.';
const ADOPTED_DOMAIN_DELETE_CONFIRMATION =
  'Delete this adopted domain registration? The zone stays on the provider and is never deleted by MNSCloud.';

type VoipDnsService = 'pabx' | 'softswitch' | 'realtime';

/** Services with an independent DNS publication policy per zone. Realtime edge domains are
 * platform-only, so their policy is edited only in the master scope. */
const VOIP_DNS_SERVICES: readonly VoipDnsService[] = ['pabx', 'softswitch'];
const PLATFORM_DNS_SERVICES: readonly VoipDnsService[] = [...VOIP_DNS_SERVICES, 'realtime'];

const VOIP_DNS_HELP: Record<VoipDnsService, { enabled: string; base: string; capacity: string }> = {
  pabx: {
    enabled:
      'Automatically publish the SIP realm DNS records when a PABX account is created. Provision the DNS zone before enabling publication.',
    base: 'PABX realm names are generated under this DNS base. Use a base within this domain.',
    capacity: 'Maximum number of PABX DNS publications allowed by this policy.',
  },
  softswitch: {
    enabled:
      'Automatically publish the SIP realm DNS records when a Softswitch account is created. Provision the DNS zone before enabling publication.',
    base: 'Softswitch realm names are generated under this DNS base. Use a base within this domain, different from the PABX base.',
    capacity: 'Maximum number of Softswitch DNS publications allowed by this policy.',
  },
  realtime: {
    enabled:
      'Allow platform Realtime domains inside this base to have their A/AAAA records published automatically. Provision the DNS zone before enabling publication.',
    base: 'Managed Realtime domains (WebRTC, TURN, media) must be inside this DNS base. Use a base within this domain, different from the VoIP bases.',
    capacity: 'Maximum number of managed Realtime domains allowed by this policy.',
  },
};

function voipPolicyFields(
  service: VoipDnsService,
  tab: 'network' | 'routing' | 'storage',
): ConfigurableCrudField[] {
  // One row per service: publication, base, TTL and capacity. The policy audience is derived from
  // the scope (master = platform, tenant = own zone), so it is not an editable field.
  return [
    {
      key: `${service}PolicyEnabled`,
      help: VOIP_DNS_HELP[service].enabled,
      label: 'Automatic publication',
      type: 'select',
      options: [
        { value: false, label: 'Disabled' },
        { value: true, label: 'Enabled' },
      ],
      tab,
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
    },
    {
      key: `${service}PolicyBase`,
      help: VOIP_DNS_HELP[service].base,
      label: 'Domain base',
      tab,
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
    },
    {
      key: `${service}PolicyTtl`,
      help: 'Time in seconds that DNS resolvers may cache the published records.',
      label: 'DNS TTL (seconds)',
      type: 'number',
      tab,
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
    },
    {
      key: `${service}PolicyCapacity`,
      help: VOIP_DNS_HELP[service].capacity,
      label: 'Publication capacity',
      type: 'number',
      tab,
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
    },
  ];
}

const HOSTING_DNS_DOMAIN_CONFIG: ConfigurableCrudConfig = {
  endpoint: 'hosting/dns/domains',
  uuidField: 'HddUUID',
  pageTitle: 'Domains',
  pageDescription: 'Manage DNS zones, provider linkage, and provisioning sync.',
  createTitle: 'New domain',
  editTitle: 'Edit domain',
  dialogDescription: 'Link a registered domain to a DNS provider and zone defaults.',
  searchPlaceholder: 'Search by domain or register',
  emptyLabel: 'No domains found.',
  deleteTitle: 'Delete domain',
  deleteMessage:
    'Delete this domain and ALL its DNS records from the provider? The application keeps its soft-deleted registration.',
  deleteSelectedTitle: 'Delete selected domains',
  deleteSelectedMessage: 'Delete {count} selected domains?',
  savedMessage: 'Domain saved successfully.',
  deletedMessage: 'Domain deleted successfully.',
  deleteFailedMessage: 'Failed to delete domain.',
  statusMode: 'number',
  activeValue: 1,
  inactiveValue: 0,
  bulkDelete: true,
  statusFilter: true,
  showAsyncOperationStatus: false,
  rowActions: [PROVISION_DOMAIN_ACTION],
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
      key: 'providerUUID',
      label: 'Provider',
      paramKey: 'providerUUID',
      type: 'search-select',
      placeholder: 'Search providers',
      emptyLabel: 'No records found.',
    },
  ],
  // Tab slots render in the shared template order: record, network, routing, storage, monitoring,
  // notes -> Record, PABX DNS, Softswitch DNS, RTP DNS, DNS settings, Notes.
  tabLabels: {
    record: 'Record',
    network: 'PABX DNS',
    routing: 'Softswitch DNS',
    storage: 'RTP DNS',
    monitoring: 'DNS settings',
    notes: 'Notes',
  },
  initialValues: {
    registerUUID: '',
    customerUUID: '',
    providerUUID: '',
    status: 1,
    zoneIP: '',
    defaultTtl: null,
    notes: '',
    providerPlatform: '',
    adoptExistingZone: false,
  },
  columns: [
    {
      id: 'name',
      label: 'Domain',
      kind: 'identity',
      field: 'DomainIdentityLabel',
      uuidField: 'HddUUID',
    },
    {
      id: 'customer',
      label: 'Customer',
      kind: 'related',
      field: 'CustomerName',
      uuidField: 'RegCustomerRcuUUID',
    },
    {
      id: 'provider',
      label: 'Provider',
      kind: 'related',
      field: 'ProviderName',
      uuidField: 'HostingDnsProviderHdpUUID',
    },
    {
      id: 'origin',
      label: 'Zone origin',
      kind: 'status',
      field: 'HddZoneOrigin',
      options: [
        { value: 'created', label: 'Created' },
        { value: 'adopted', label: 'Adopted' },
      ],
      className: 'status-col',
    },
    {
      id: 'sync',
      label: 'Sync',
      field: 'DomainSyncStatus',
      kind: 'status',
      options: DOMAIN_SYNC_OPTIONS,
      className: 'status-col',
      chipClass: (value) => domainSyncChipClass(value),
    },
    { id: 'status', label: 'Status', kind: 'status', field: 'HddStatus', className: 'status-col' },
  ],
  fields: [
    ...voipPolicyFields('pabx', 'network'),
    ...voipPolicyFields('softswitch', 'routing'),
    ...voipPolicyFields('realtime', 'storage'),

    {
      key: 'status',
      source: 'HddStatus',
      payloadKey: 'status',
      label: 'Status',
      type: 'status',
      span: 1,
    },
    {
      key: 'zoneOrigin',
      source: 'HddZoneOrigin',
      label: 'Zone origin',
      type: 'select',
      options: [
        { value: 'created', label: 'Created' },
        { value: 'adopted', label: 'Adopted' },
      ],
      span: 1,
      hiddenWhen: ({ editing }) => !editing,
      disabledWhen: () => true,
    },
    {
      key: 'providerUUID',
      source: 'HostingDnsProviderHdpUUID',
      payloadKey: 'providerUUID',
      label: 'Provider',
      type: 'search-select',
      span: 1,
    },
    {
      key: 'customerUUID',
      source: 'RegCustomerRcuUUID',
      payloadKey: 'customerUUID',
      label: 'Customer',
      type: 'search-select',
      required: true,
      span: 1,
    },
    {
      key: 'registerUUID',
      source: 'HostingDnsRegisterHrgUUID',
      payloadKey: 'registerUUID',
      label: 'Register',
      type: 'search-select',
      required: true,
      span: 1,
    },
    {
      key: 'adoptExistingZone',
      label: 'Adopt existing zone',
      help: 'Uses the hosted zone that already exists on the provider with this exact name. Nothing is created or deleted on the provider.',
      type: 'select',
      options: [
        { value: false, label: 'No' },
        { value: true, label: 'Yes' },
      ],
      span: 1,
      hiddenWhen: ({ editing, values }) =>
        editing || String(values['providerPlatform'] ?? '').toLowerCase() !== 'route53',
      disabledWhen: ({ editing, values }) =>
        editing || String(values['providerPlatform'] ?? '').toLowerCase() !== 'route53',
    },
    {
      key: 'zoneIP',
      source: 'HddZoneIP',
      payloadKey: 'zoneIP',
      label: 'Zone IP',
      placeholder: '203.0.113.10',
      tab: 'monitoring',
      span: 1,
    },
    {
      key: 'defaultTtl',
      source: 'HddDefaultTtl',
      payloadKey: 'defaultTtl',
      label: 'Default TTL',
      type: 'number',
      tab: 'monitoring',
      span: 1,
    },
    {
      key: 'notes',
      source: 'HddNotes',
      payloadKey: 'notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
      placeholder: 'Optional notes',
    },
  ],
};

/** Realtime DNS policies are platform-only: the tenant scope never shows their fields. */
function hostingDnsDomainConfig(master: boolean): ConfigurableCrudConfig {
  const config = dnsCrudConfig(HOSTING_DNS_DOMAIN_CONFIG, master);
  const withProviderPlatform = {
    ...config,
    fields: config.fields.map((field) =>
      field.key === 'providerUUID' && field.remoteLookup
        ? { ...field, remoteLookup: { ...field.remoteLookup, fill: { providerPlatform: 'HdpProvider' } } }
        : field,
    ),
  };
  return master
    ? withProviderPlatform
    : {
        ...withProviderPlatform,
        fields: withProviderPlatform.fields.filter((field) => !field.key.startsWith('realtime')),
      };
}

@Component({
  selector: 'app-hosting-dns-domains',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class HostingDnsDomainsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly provisioningDomainUUIDs = signal<Set<string>>(new Set());
  private readonly scope = signal<string>(this.route.snapshot.data?.['scope'] ?? 'tenant');
  private readonly platformScope = computed(() => this.scope() === 'master');
  constructor() {
    super(hostingDnsDomainConfig(inject(ActivatedRoute).snapshot.data?.['scope'] === 'master'));
  }

  private dnsServices(): readonly VoipDnsService[] {
    return this.platformScope() ? PLATFORM_DNS_SERVICES : VOIP_DNS_SERVICES;
  }

  private domainsPath(): string {
    return this.router.url.split(/[?#]/)[0].replace(/\/domains(?:\/.*)?$/, '/domains');
  }

  protected override async fetchItems(filters: ConfigurableCrudFilters) {
    const rows = await super.fetchItems(filters);
    const environment = readStoredEnvironmentUUID();
    return rows.map((row) => {
      const enriched = {
        ...row,
        DomainSyncStatus: domainSyncStatus(row),
        DomainIdentityLabel:
          String(row['RegisterName'] ?? '').trim() || String(row['HddName'] ?? '').trim() || '—',
      };
      const operationUUID = String(row['MessagingOperationMopUUID'] ?? '');
      const mopState = String(row['MopState'] ?? '');
      if (
        operationUUID &&
        IN_FLIGHT_OPERATION_STATES.has(mopState) &&
        (this.platformScope() || environment)
      ) {
        this.operations.watch(
          {
            operationUUID,
            scope: this.platformScope() ? 'platform' : 'tenant',
            state: mopState,
            errorCode: (row['MopErrorCode'] as string | null | undefined) ?? null,
            environmentUUID: environment,
          },
          this.destroyRef,
          () => this.refreshList(),
        );
      }
      return enriched;
    });
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const providerPlatform = String(payload['providerPlatform'] ?? '').toLowerCase();
    return {
      registerUUID: payload['registerUUID'],
      customerUUID: payload['customerUUID'] || null,
      providerUUID: payload['providerUUID'],
      zoneIP: payload['zoneIP'],
      defaultTtl: payload['defaultTtl'],
      status: payload['status'],
      notes: payload['notes'],
      ...(!this.editingRecord() && providerPlatform === 'route53'
        ? { adoptExistingZone: payload['adoptExistingZone'] === true }
        : {}),
      ...(this.editingRecord() ? this.changedVoipDnsPolicies() : {}),
    };
  }

  private loadedPolicySignatures: Partial<Record<VoipDnsService, string>> = {};

  private loadedPolicyPlatform: Partial<Record<VoipDnsService, boolean>> = {};

  private voipDnsPolicy(service: VoipDnsService) {
    const values = this.formValues();
    return {
      purpose: service,
      base: values[`${service}PolicyBase`],
      ttl: Number(values[`${service}PolicyTtl`]),
      capacity: Number(values[`${service}PolicyCapacity`]),
      // Master policies are platform policies; a tenant keeps the stored audience.
      platform: this.platformScope() || this.loadedPolicyPlatform[service] === true,
      status: values[`${service}PolicyEnabled`] === true,
    };
  }

  /** Sends only the service policies the operator changed, each keeping its own base. */
  private changedVoipDnsPolicies(): ConfigurableCrudRecord {
    const changed = this.dnsServices()
      .map((service) => this.voipDnsPolicy(service))
      .filter((policy) => JSON.stringify(policy) !== this.loadedPolicySignatures[policy.purpose]);
    return changed.length ? { voipDnsPolicies: changed } : {};
  }

  override startEdit(row: ConfigurableCrudRecord) {
    void this.startEditWithVoipPolicies(row);
  }

  /** Loads the VoIP DNS policies before opening the edit dialog (the base startEdit is synchronous). */
  private async startEditWithVoipPolicies(row: ConfigurableCrudRecord) {
    try {
      const result = await this.api.get<any>(
        `${this.config.endpoint}/${this.recordUUID(row)}/voip-policies`,
      );
      const items: any[] = result?.data?.items ?? [];
      const values: ConfigurableCrudRecord = {};
      for (const service of this.dnsServices()) {
        const p = items.find((item) => item?.purpose === service);
        Object.assign(values, {
          [`${service}PolicyEnabled`]: p?.status === true || p?.status === 1,
          [`${service}PolicyBase`]: p?.base ?? `${service}.${row['HddName']}`,
          [`${service}PolicyTtl`]: p?.ttl ?? 300,
          [`${service}PolicyCapacity`]: p?.capacity ?? 1000,
        });
        this.loadedPolicyPlatform[service] = p?.platform === true || p?.platform === 1;
      }
      super.startEdit({ ...row, ...values });
      this.loadedPolicySignatures = Object.fromEntries(
        this.dnsServices().map((service) => [service, JSON.stringify(this.voipDnsPolicy(service))]),
      );
    } catch (e) {
      this.snack.error(this.errorMessage(e));
    }
  }
  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    const status = String(row['DomainSyncStatus'] ?? row['HddProvisionStatus'] ?? '');
    return [
      ...(['cpanel_dnsonly', 'route53', 'mnscloud_dns'].includes(
        String(row['ProviderPlatform'] ?? row['HddProvider']).toLowerCase(),
      ) && row['HddLastProvisionedAt']
        ? [{ key: 'records', label: 'DNS records', icon: 'dns', tooltip: 'Manage DNS records' }]
        : []),
      ...(String(row['ProviderPlatform'] ?? row['HddProvider']).toLowerCase() === 'mnscloud_dns' &&
      row['HddLastProvisionedAt']
        ? [this.dnssecAction(row), this.visibilityAction(row)]
        : []),
      {
        ...PROVISION_DOMAIN_ACTION,
        icon:
          this.provisioningDomainUUIDs().has(this.recordUUID(row)) ||
          IN_FLIGHT_OPERATION_STATES.has(status) ||
          status === 'pending' ||
          status === 'running'
            ? 'hourglass_top'
            : 'cloud_sync',
      },
    ];
  }

  private isAdoptedDomain(row: ConfigurableCrudRecord): boolean {
    return String(row['HddZoneOrigin'] ?? '').toLowerCase() === 'adopted';
  }

  override async deleteItem(row: ConfigurableCrudRecord): Promise<void> {
    if (!this.canDeleteRow(row)) return;
    const message = this.isAdoptedDomain(row)
      ? ADOPTED_DOMAIN_DELETE_CONFIRMATION
      : this.config.deleteMessage;
    if (!(await this.confirmAction(this.config.deleteTitle, message))) return;

    this.mutating.set(true);
    try {
      const response = await this.deleteRowRequest(row);
      if (!this.trackOperation(response)) this.snack.success(this.t(this.config.deletedMessage));
      this.itemsResource.reload();
      this.afterDelete(row);
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || this.config.deleteFailedMessage));
    } finally {
      this.mutating.set(false);
    }
  }

  protected override errorMessage(error: unknown): string {
    const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
    return code === 'DNS_ZONE_ADOPTED_DELETE_FORBIDDEN'
      ? ADOPTED_ZONE_DELETE_MESSAGE
      : super.errorMessage(error);
  }

  private dnssecEndpoint(row: ConfigurableCrudRecord): string {
    const prefix = this.platformScope() ? 'system/hosting/dns' : 'hosting/dns';
    return `${prefix}/domains/${this.recordUUID(row)}/dnssec`;
  }

  /** On: one signing key shared by the cluster nodes and the DS to publish at the registrar. */
  private dnssecAction(row: ConfigurableCrudRecord): ConfigurableCrudRowAction {
    return {
      key: 'dnssec',
      label: 'dns.dnssec',
      icon: 'verified_user',
      form: () =>
        defineCrud({
          endpoint: this.dnssecEndpoint(row),
          uuidField: 'zone',
          pageTitle: 'dns.dnssec',
          pageDescription: 'dns.dnssecDescription',
          createTitle: 'dns.dnssec',
          dialogDescription: 'dns.dnssecDescription',
          canEdit: false,
          canDelete: false,
          columns: [],
          initialValues: {
            enabled: dnssecValues['enabled'] ? 1 : 0,
            ds: String(dnssecValues['ds'] ?? ''),
          },
          payload: (values) => ({ enabled: Number(values['enabled']) === 1 }),
          fields: [
            {
              key: 'enabled',
              label: 'dns.dnssecEnabled',
              type: 'select',
              required: true,
              translateOptions: true,
              options: DNS_BOOLEAN_OPTIONS,
              help: 'dns.dnssecEnabledHelp',
            },
            {
              key: 'ds',
              label: 'dns.dnssecDs',
              disabledWhen: () => true,
              help: 'dns.dnssecDsHelp',
            },
          ],
        }),
    };
  }

  private visibilityEndpoint(row: ConfigurableCrudRecord): string {
    const prefix = this.platformScope() ? 'system/hosting/dns' : 'hosting/dns';
    return `${prefix}/domains/${this.recordUUID(row)}/visibility`;
  }

  /** Public: answered to everyone. Private: only the cluster client networks, never transferred. */
  private visibilityAction(row: ConfigurableCrudRecord): ConfigurableCrudRowAction {
    return {
      key: 'visibility',
      label: 'dns.visibility',
      icon: 'visibility',
      form: () =>
        defineCrud({
          endpoint: this.visibilityEndpoint(row),
          uuidField: 'zone',
          pageTitle: 'dns.visibility',
          pageDescription: 'dns.visibilityDescription',
          createTitle: 'dns.visibility',
          dialogDescription: 'dns.visibilityDescription',
          canEdit: false,
          canDelete: false,
          columns: [],
          initialValues: { visibility: String(visibilityValues['visibility'] ?? 'public') },
          payload: (values) => ({ visibility: String(values['visibility']) }),
          fields: [
            {
              key: 'visibility',
              label: 'dns.visibility',
              type: 'select',
              required: true,
              translateOptions: true,
              options: DNS_VISIBILITY_OPTIONS,
              help: 'dns.visibilityHelp',
            },
          ],
        }),
    };
  }

  override async runRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    if (action.key === 'visibility') {
      try {
        const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
          this.visibilityEndpoint(row),
        );
        visibilityValues = response?.data ?? {};
      } catch (error) {
        this.snack.error(this.t(this.errorMessage(error)));
        return;
      }
    }
    if (action.key === 'dnssec') {
      try {
        const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
          this.dnssecEndpoint(row),
        );
        dnssecValues = response?.data ?? {};
      } catch (error) {
        this.snack.error(this.t(this.errorMessage(error)));
        return;
      }
    }
    await super.runRowAction(action, row);
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    if (action.key === 'records')
      await this.router.navigateByUrl(`${this.domainsPath()}/${this.recordUUID(row)}/records`);
    if (action.key === 'provision') await this.provisionDomain(row);
  }

  private async provisionDomain(domain: ConfigurableCrudRecord) {
    const domainUUID = this.recordUUID(domain);
    if (!domainUUID || this.provisioningDomainUUIDs().has(domainUUID)) return;

    this.provisioningDomainUUIDs.update((current) => new Set(current).add(domainUUID));
    this.mutating.set(true);
    try {
      const response = await this.api.post(`${this.config.endpoint}/${domainUUID}/provision`, {});
      this.trackOperation(response);
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || 'Failed to provision DNS domain.');
    } finally {
      this.provisioningDomainUUIDs.update((current) => {
        const next = new Set(current);
        next.delete(domainUUID);
        return next;
      });
      this.mutating.set(false);
    }
  }
}

function domainSyncStatus(row: ConfigurableCrudRecord): string {
  const mopState = String(row['MopState'] ?? '')
    .trim()
    .toLowerCase();
  if (IN_FLIGHT_OPERATION_STATES.has(mopState) || mopState === 'failed' || mopState === 'blocked') {
    return mopState;
  }
  const provision = String(row['HddProvisionStatus'] ?? 'not_configured')
    .trim()
    .toLowerCase();
  return provision || 'not_configured';
}

function domainSyncChipClass(value: unknown): string {
  const normalized = String(value ?? '').toLowerCase();
  if (normalized === 'active') return 'chip-success';
  if (['failed', 'blocked', 'unsupported'].includes(normalized)) return 'chip-warning';
  if (
    ['queued', 'pending', 'running', 'waiting_retry', 'verifying', 'not_configured'].includes(
      normalized,
    )
  ) {
    return 'chip-skipped';
  }
  return 'chip-skipped';
}
