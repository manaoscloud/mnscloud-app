import {
  ACCOUNT_PUBLICATION_STATES,
  accountRowActions,
  handleAccountRowAction,
} from '../../shared/account-row-actions';
import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { ApiService } from '../../../../services/api.service';
import { AuthService } from '../../../../services/auth.service';
import { hasEffectivePermission } from '../../../../core/guards/permission.guard';
import {
  ConfigurableCrudConfig,
  ConfigurableCrudRowAction,
  ConfigurableCrudField,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudQuickCreateResult,
  ConfigurableCrudRecord,
  CONFIGURABLE_CRUD_IMPORTS,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { quickCreateFor } from '../../../../shared/crud/configurable-crud/quick-create';
import { resaleAccountRowActions } from '../../../../shared/crud/configurable-crud/account-resale-actions';
import { buildTimezoneOptions } from '../../../../shared/i18n/timezones';
import { openAccountAnomaliesDialog } from './account-anomalies';
import { portalAccessConfig } from './account-portal';

const statuses: ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

const storageModes: ConfigurableCrudOption[] = [
  { value: 'default', label: 'Default' },
  { value: 'filesystem', label: 'Filesystem' },
  { value: 'storage', label: 'Storage' },
];

const deliveryModes: ConfigurableCrudOption[] = [
  { value: 'default', label: 'Default' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

const yesNoOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Yes' },
  { value: 0, label: 'No' },
];

const timezones: ConfigurableCrudOption[] = buildTimezoneOptions({
  fallbackLabel: 'Tenant/System default',
});

function config(): ConfigurableCrudConfig {
  return {
    endpoint: 'voip/pabx/accounts',
    uuidField: 'VpaUUID',
    pageTitle: 'PABX',
    pageDescription: 'Manage tenant PABX accounts and their runtime bindings.',
    createTitle: 'New PABX',
    editTitle: 'Edit PABX',
    dialogDescription: 'Maintain the PABX identity, routing and storage.',
    searchPlaceholder: 'Search',
    emptyLabel: 'No PABX accounts found.',
    deleteTitle: 'Delete PABX',
    deleteMessage: 'Delete this PABX?',
    deleteSelectedTitle: 'Delete selected PABX',
    deleteSelectedMessage: 'Delete {count} selected PABX records?',
    savedMessage: 'PABX saved successfully.',
    deletedMessage: 'PABX deleted successfully.',
    deleteFailedMessage: 'Failed to delete PABX.',
    statusMode: 'number',
    activeValue: 1,
    inactiveValue: 0,
    statusOptions: statuses,
    bulkDelete: true,
    tabLabels: {
      record: 'Registration',
      routing: 'Routing',
      storage: 'Storage',
      retention: 'Retention',
      notes: 'Notes',
    },
    initialValues: {
      isActive: 1,
      name: '',
      notes: '',
      serverUUID: '',
      clusterUUID: '',
      reservedCalls: null,
      reservedCps: null,
      customerUUID: null,
      dialPlanUUID: '',
      blacklistUUID: '',
      techPrefix: '',
      allowExternalForward: 0,
      timezone: '',
      planName: '',
      extensionsLimit: null,
      recordingStorageMode: 'default',
      storageBucketUUID: '',
      mediaStorageMode: 'default',
      mediaStorageBucketUUID: '',
      mediaDeliveryMode: 'default',
      cdrRetentionDays: null,
      recordingRetentionDays: null,
    },
    columns: [
      {
        id: 'dns',
        label: 'DNS publication',
        kind: 'status',
        field: 'DnsPublicationState',
        options: ACCOUNT_PUBLICATION_STATES,
      },
      {
        id: 'publication',
        label: 'voipPabx.publication',
        kind: 'status',
        field: 'VpaPortalEnabled',
      },
      { id: 'name', label: 'Name', kind: 'identity', field: 'VpaName', uuidField: 'VpaUUID' },
      {
        id: 'customer',
        label: 'Customer',
        kind: 'related',
        field: 'CustomerName',
        uuidField: 'RegCustomerRcuUUID',
      },
      { id: 'domain', label: 'Domain', field: 'DomainName', kind: 'text', copyable: true },
      {
        id: 'server',
        label: 'Server',
        kind: 'related',
        uuidField: 'VoipPabxServerVpsUUID',
        lookupKey: 'serverUUID',
      },
      {
        id: 'dialPlan',
        label: 'Dial Plan',
        kind: 'related',
        uuidField: 'VoipPabxDialPlanVdpUUID',
        lookupKey: 'dialPlanUUID',
      },
      { id: 'status', label: 'Status', kind: 'status', field: 'VpaIsActive' },
    ],
    fields: [
      {
        key: 'isActive',
        source: 'VpaIsActive',
        payloadKey: 'isActive',
        label: 'Status',
        type: 'search-select',
        options: statuses,
        span: 1,
      },
      {
        key: 'serverUUID',
        source: 'VoipPabxServerVpsUUID',
        payloadKey: 'serverUUID',
        label: 'Server',
        type: 'search-select',
        requiredWhen: ({ values }) => !values['clusterUUID'],
        disabledWhen: ({ values }) => Boolean(values['clusterUUID']),
        span: 1,
      },
      {
        key: 'clusterUUID',
        source: 'VoipClusterVclUUID',
        payloadKey: 'clusterUUID',
        label: 'voipCluster.title',
        type: 'search-select',
        span: 1,
        remoteLookup: {
          endpoint: 'voip/pabx/accounts/cluster-options',
          uuidField: 'VclUUID',
          labelField: 'VclName',
          descriptionField: 'VclEngine',
        },
        quickCreate: false,
        quickCreateExemptReason:
          'Clusters are platform infrastructure; tenant accounts select existing clusters and cannot create infrastructure.',
        disabledWhen: ({ editing }) => editing,
        help: 'voipCluster.placementHelp',
      },
      {
        key: 'reservedCalls',
        source: 'VcpReservedCalls',
        label: 'voipCluster.reservedCalls',
        type: 'number',
        span: 1,
        hiddenWhen: ({ values }) => !values['clusterUUID'],
        requiredWhen: ({ values }) => Boolean(values['clusterUUID']),
        disabledWhen: ({ editing }) => editing,
      },
      {
        key: 'reservedCps',
        source: 'VcpReservedCps',
        label: 'voipCluster.reservedCps',
        type: 'number',
        span: 1,
        hiddenWhen: ({ values }) => !values['clusterUUID'],
        requiredWhen: ({ values }) => Boolean(values['clusterUUID']),
        disabledWhen: ({ editing }) => editing,
      },
      {
        key: 'customerUUID',
        source: 'RegCustomerRcuUUID',
        remoteLookup: {
          endpoint: 'registry/customers?status=1',
          uuidField: 'CustomerUUID',
          labelField: 'Name',
          selectedLabelField: 'CustomerName',
        },
        payloadKey: 'customerUUID',
        label: 'Customer',
        type: 'search-select',
        help: 'voipPabx.accountCustomerHelp',
        disabledWhen: ({ editing }) => editing,
        span: 1,
      },
      {
        key: 'name',
        source: 'VpaName',
        payloadKey: 'name',
        label: 'Name',
        required: true,
        span: 1,
      },
      {
        key: 'timezone',
        source: 'VpaTimezone',
        payloadKey: 'timezone',
        label: 'Timezone',
        type: 'search-select',
        options: timezones,
        span: 1,
      },
      {
        key: 'planName',
        source: 'PlanName',
        label: 'voipPabx.plan',
        fromRecord: (value, row) => text(value) ?? text(row['planName']) ?? '',
        disabledWhen: () => true,
        hiddenWhen: ({ editing, values }) => !editing || !text(values['planName']),
        span: 1,
      },
      {
        key: 'extensionsLimit',
        source: 'ExtensionsLimit',
        payloadKey: 'extensionsLimit',
        label: 'voipPabx.extensionsLimit',
        type: 'number',
        fromRecord: (value, row) => {
          const raw = value ?? row['extensionsLimit'] ?? row['VpaExtensionsLimit'];
          return raw === null || raw === undefined || raw === '' ? null : Number(raw);
        },
        help: 'voipPabx.extensionsLimitHelp',
        hiddenWhen: ({ editing }) => !editing,
        span: 1,
      },
      {
        key: 'dialPlanUUID',
        source: 'VoipPabxDialPlanVdpUUID',
        payloadKey: 'dialPlanUUID',
        label: 'Dial Plan',
        type: 'search-select',
        required: true,
        tab: 'routing',
        span: 1,
      },
      {
        key: 'blacklistUUID',
        source: 'VoipBlacklistVbkUUID',
        payloadKey: 'blacklistUUID',
        label: 'Inbound blacklist',
        type: 'search-select',
        tab: 'routing',
        span: 1,
      },
      {
        key: 'techPrefix',
        source: 'VpaTechPrefix',
        payloadKey: 'techPrefix',
        label: 'Tech prefix',
        type: 'text',
        tab: 'routing',
        span: 1,
        autocomplete: 'off',
        help: 'Outbound tech prefix used when neither the extension nor the trunk defines one. Digits, # or *.',
      },
      {
        key: 'allowExternalForward',
        source: 'VpaAllowExternalForward',
        payloadKey: 'allowExternalForward',
        label: 'voipPabx.allowExternalForward',
        type: 'select',
        options: yesNoOptions,
        tab: 'routing',
        span: 1,
        help: 'voipPabx.allowExternalForwardHelp',
      },
      {
        key: 'recordingStorageMode',
        source: 'VpaRecordingStorageMode',
        payloadKey: 'recordingStorageMode',
        label: 'Recording storage',
        type: 'search-select',
        options: storageModes,
        tab: 'storage',
        span: 1,
      },
      {
        key: 'storageBucketUUID',
        source: 'HostingStorageBucketHsbUUID',
        payloadKey: 'storageBucketUUID',
        label: 'Recording storage account',
        type: 'search-select',
        tab: 'storage',
        span: 1,
        hiddenWhen: ({ values }) => values['recordingStorageMode'] !== 'storage',
        requiredWhen: ({ values }) => values['recordingStorageMode'] === 'storage',
      },
      {
        key: 'mediaStorageMode',
        source: 'VpaMediaStorageMode',
        payloadKey: 'mediaStorageMode',
        label: 'Media file storage',
        type: 'search-select',
        options: storageModes,
        tab: 'storage',
        span: 1,
      },
      {
        key: 'mediaStorageBucketUUID',
        source: 'MediaHostingStorageBucketHsbUUID',
        payloadKey: 'mediaStorageBucketUUID',
        label: 'Media file storage account',
        type: 'search-select',
        tab: 'storage',
        span: 1,
        hiddenWhen: ({ values }) => values['mediaStorageMode'] !== 'storage',
        requiredWhen: ({ values }) => values['mediaStorageMode'] === 'storage',
        quickCreate: quickCreateFor('HostingStorageBucketHsbUUID'),
      },
      {
        key: 'mediaDeliveryMode',
        source: 'VpaMediaDeliveryMode',
        payloadKey: 'mediaDeliveryMode',
        label: 'Media delivery',
        type: 'search-select',
        options: deliveryModes,
        tab: 'storage',
        span: 1,
        breakBefore: true,
      },
      {
        key: 'cdrRetentionDays',
        source: 'VpaCdrRetentionDays',
        payloadKey: 'cdrRetentionDays',
        label: 'CDR history retention (days)',
        type: 'number',
        tab: 'retention',
        span: 1,
        help: 'Days to keep this PABX call history. Empty inherits the Tenant, then the Global default; 0 keeps it forever. A CDR is kept while its recording is still stored.',
      },
      {
        key: 'recordingRetentionDays',
        source: 'VpaRecordingRetentionDays',
        payloadKey: 'recordingRetentionDays',
        label: 'Call recordings retention (days)',
        type: 'number',
        tab: 'retention',
        span: 1,
        help: 'Days to keep this PABX call recordings. Empty inherits the Tenant, then the Global default; 0 keeps them forever.',
      },
      {
        key: 'notes',
        source: 'VpaNotes',
        payloadKey: 'notes',
        label: 'Notes',
        type: 'textarea',
        tab: 'notes',
        span: 4,
      },
      { key: 'revision', source: 'VpaRevision', label: 'documents.revision', hiddenWhen: () => true },
    ],
    relatedCollections: [
      {
        key: 'anomalySettings',
        label: 'voipPabx.alertsTab',
        emptyLabel: 'voipPabx.anomaliesEmpty',
        endpoint: (parentUUID) =>
          `voip/pabx/accounts/${encodeURIComponent(parentUUID)}/anomaly-settings`,
        deleteEndpoint: (parentUUID) =>
          `voip/pabx/accounts/${encodeURIComponent(parentUUID)}/anomaly-settings`,
        uuidField: 'VpaUUID',
        initialValues: {},
        fields: [],
        columns: [],
        component: () =>
          import('./account-anomaly-settings-tab').then(
            (m) => m.VoipPabxAccountAnomalySettingsTab,
          ),
      },
    ],
  };
}

@Component({
  selector: 'app-voip-pabx-account',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class VoipPabxAccountPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly auth = inject(AuthService);

  protected override async quickCreateOption(
    response: unknown,
    payload: ConfigurableCrudRecord,
  ): Promise<ConfigurableCrudOption | null> {
    return (
      pabxAccountOptionFromResponse(response, payload) ?? super.quickCreateOption(response, payload)
    );
  }

  protected override afterSave(): void {
    this.realmRequestKey = crypto.randomUUID();
  }
  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    const canManage = () =>
      hasEffectivePermission(this.auth.user()?.permissions ?? [], 'tenant.voip.pabx.accounts.all');
    return [
      ...accountRowActions(row, this.canEdit()),
      ...resaleAccountRowActions({
        module: 'voip/pabx',
        uuidField: 'VpaUUID',
        revisionField: 'VpaRevision',
        portalField: 'VpaPortalEnabled',
        kindField: 'VpaKind',
        memberUuidField: 'PamUUID',
        memberStatusField: 'PamStatus',
        publicationLabel: 'voipPabx.publication',
        publicationTitle: 'voipPabx.publication',
        publicationDescription: 'voipPabx.publicationDescription',
        portalEnabledLabel: 'voipPabx.portalEnabled',
        assignLabel: 'voipPabx.assignOperator',
        assignTitle: 'voipPabx.assignOperator',
        operatorsLabel: 'voipPabx.operators',
        operatorsTitle: 'voipPabx.operators',
        operatorsDescription: 'voipPabx.operatorsDescription',
        canManage,
        publication: true,
      }),
      {
        key: 'portalAccess',
        label: 'voipPabx.portalAccess',
        icon: 'badge',
        visible: (item) => canManage() && item['VpaKind'] === 'customer',
        collection: (item) => portalAccessConfig(item),
      },
      {
        key: 'anomalies',
        label: 'voipPabx.anomaliesAction',
        icon: 'warning',
      },
    ];
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    if (action.key === 'anomalies') {
      return openAccountAnomaliesDialog(
        this.dialog,
        this.api,
        this.recordUUID(row),
        String(row['VpaName'] ?? '').trim() || undefined,
      );
    }
    const track = (response: unknown) => this.trackOperation(response);
    return handleAccountRowAction(this, this.dialog, track, 'pabx', action, this.recordUUID(row));
  }
  private realmRequestKey = crypto.randomUUID();
  override startCreate(): void {
    this.realmRequestKey = crypto.randomUUID();
    super.startCreate();
  }
  private readonly rawApi = inject(ApiService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly queryParams = this.route ? toSignal(this.route.queryParamMap) : null;
  private openedAnomalyAccountUUID: string | null = null;
  readonly serverOptions = signal<ConfigurableCrudOption[]>([]);
  readonly customerOptions = signal<ConfigurableCrudOption[]>([]);
  readonly dialPlanOptions = signal<ConfigurableCrudOption[]>([]);
  readonly blacklistOptions = signal<ConfigurableCrudOption[]>([]);
  readonly storageBucketOptions = signal<ConfigurableCrudOption[]>([]);
  readonly lookupsLoading = signal(false);

  constructor() {
    super(config());
    void this.loadLookups();
    effect(() => {
      const accountUUID = (this.queryParams?.()?.get('anomalies') ?? '').trim();
      if (!accountUUID || accountUUID === this.openedAnomalyAccountUUID) return;
      this.openedAnomalyAccountUUID = accountUUID;
      queueMicrotask(() => {
        void openAccountAnomaliesDialog(this.dialog, this.api, accountUUID);
      });
    });
  }

  override fieldLoading(field: ConfigurableCrudField): boolean {
    if (field.remoteLookup) return super.fieldLoading(field);
    return (
      [
        'serverUUID',
        'customerUUID',
        'dialPlanUUID',
        'blacklistUUID',
        'storageBucketUUID',
        'mediaStorageBucketUUID',
      ].includes(field.key) && this.lookupsLoading()
    );
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    if (key === 'serverUUID') return this.serverOptions();
    if (key === 'customerUUID') return this.customerOptions();
    if (key === 'dialPlanUUID') return this.dialPlanOptions();
    if (key === 'blacklistUUID') return this.blacklistOptions();
    if (key === 'storageBucketUUID' || key === 'mediaStorageBucketUUID')
      return this.storageBucketOptions();
    return [];
  }

  protected override afterQuickCreate(
    field: ConfigurableCrudField,
    option: ConfigurableCrudOption,
    _result: ConfigurableCrudQuickCreateResult,
  ): void {
    switch (field.key) {
      case 'customerUUID':
        this.customerOptions.update((items) => mergeOption(items, option));
        break;
      case 'dialPlanUUID':
        this.dialPlanOptions.update((items) => mergeOption(items, option));
        break;
      case 'blacklistUUID':
        this.blacklistOptions.update((items) => mergeOption(items, option));
        break;
      case 'storageBucketUUID':
      case 'mediaStorageBucketUUID':
        this.storageBucketOptions.update((items) => mergeOption(items, option));
        break;
    }
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const outgoing = { ...payload };
    delete outgoing['planName'];
    const rawLimit = payload['extensionsLimit'];
    const extensionsLimit =
      rawLimit === null || rawLimit === undefined || String(rawLimit).trim() === ''
        ? null
        : Number(rawLimit);
    if (!this.editingRecord()) delete outgoing['extensionsLimit'];
    if (!this.editingRecord() && outgoing['clusterUUID']) {
      delete outgoing['serverUUID'];
      outgoing['reservedCalls'] = Number(outgoing['reservedCalls']);
      outgoing['reservedCps'] = Number(outgoing['reservedCps']);
    } else {
      delete outgoing['clusterUUID'];
      delete outgoing['reservedCalls'];
      delete outgoing['reservedCps'];
    }
    return {
      ...outgoing,
      ...(!this.editingRecord() ? { idempotencyKey: this.realmRequestKey } : {}),
      isActive: Number(payload['isActive']) === 1,
      allowExternalForward:
        payload['allowExternalForward'] === true || Number(payload['allowExternalForward']) === 1,
      customerUUID: payload['customerUUID'] || null,
      ...(this.editingRecord() ? { extensionsLimit } : {}),
      notes: payload['notes'] || null,
      blacklistUUID: payload['blacklistUUID'] || null,
      storageBucketUUID:
        payload['recordingStorageMode'] === 'storage' ? payload['storageBucketUUID'] || null : null,
      mediaStorageBucketUUID:
        payload['mediaStorageMode'] === 'storage'
          ? payload['mediaStorageBucketUUID'] || null
          : null,
    };
  }

  private async loadLookups(): Promise<void> {
    this.lookupsLoading.set(true);
    try {
      const [servers, dialPlans, blacklists, storageAccounts] = await Promise.all([
        this.fetchPaged('voip/pabx/servers?status=1', (row) =>
          option(row.VpsUUID, row.VpsName, [row.VpsEngine, row.VpsHostname, row.VpsPublicIPv4]),
        ),
        this.fetchPaged('voip/pabx/dial-plans?status=1', (row) =>
          option(row.uuid ?? row.VdpUUID, row.name ?? row.VdpName),
        ),
        this.fetchPaged('voip/pabx/blacklists?status=1', (row) =>
          option(row.VbkUUID ?? row.uuid, row.VbkName ?? row.name),
        ),
        this.fetchPaged('hosting/storage/buckets?status=1', (row) =>
          option(row.HsbUUID ?? row.uuid, row.HsbName ?? row.name, [row.HspName, row.HspProvider]),
        ),
      ]);
      this.serverOptions.set(servers);
      this.dialPlanOptions.set(dialPlans);
      this.blacklistOptions.set(blacklists);
      this.storageBucketOptions.set(storageAccounts);
    } finally {
      this.lookupsLoading.set(false);
    }
  }

  private async fetchPaged(
    endpoint: string,
    mapItem: (row: any) => ConfigurableCrudOption | null,
  ): Promise<ConfigurableCrudOption[]> {
    const options: ConfigurableCrudOption[] = [];
    for (let offset = 0; offset < 5000; offset += 500) {
      const separator = endpoint.includes('?') ? '&' : '?';
      const response = await this.rawApi.get<any>(
        `${endpoint}${separator}limit=500&offset=${offset}`,
      );
      const rows = extractItems(response);
      options.push(...(rows.map(mapItem).filter(Boolean) as ConfigurableCrudOption[]));
      if (rows.length < 500) break;
    }
    return options.sort((left, right) => left.label.localeCompare(right.label));
  }
}

function extractItems(response: any): any[] {
  if (Array.isArray(response?.data?.items)) return response.data.items;
  return [];
}

function option(
  value: unknown,
  label: unknown,
  descriptionParts: unknown[] = [],
): ConfigurableCrudOption | null {
  const normalizedValue = String(value ?? '').trim();
  const normalizedLabel = String(label ?? '').trim();
  if (!normalizedValue || !normalizedLabel) return null;
  const description = descriptionParts
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .join(' - ');
  return {
    value: normalizedValue,
    label: normalizedLabel,
    description,
    searchText: `${normalizedLabel} ${description} ${normalizedValue}`,
  };
}

function mergeOption(
  items: readonly ConfigurableCrudOption[],
  option: ConfigurableCrudOption,
): ConfigurableCrudOption[] {
  if (items.some((item) => item.value === option.value)) return [...items];
  return [...items, option].sort((left, right) => left.label.localeCompare(right.label));
}

function pabxAccountOptionFromResponse(
  response: unknown,
  payload: ConfigurableCrudRecord,
): ConfigurableCrudOption | null {
  const record = extractRecord(response) ?? payload;
  const uuid = text(record['VpaUUID']) ?? text(record['uuid']);
  const label = text(record['VpaName']) ?? text(record['name']) ?? text(payload['name']) ?? uuid;
  if (!uuid || !label) return null;
  const server = text(record['VpsName']) ?? text(record['serverName']);
  const customer = text(record['CustomerName']) ?? text(record['customerName']);
  const description = [server, customer].filter(Boolean).join(' - ');
  return {
    value: uuid,
    label,
    description,
    searchText: `${label} ${description} ${uuid}`,
  };
}

function extractRecord(response: unknown): ConfigurableCrudRecord | null {
  const value = response as { data?: unknown; item?: unknown; record?: unknown } | null | undefined;
  const data = value?.data as { item?: unknown; record?: unknown; data?: unknown } | undefined;
  const candidates = [
    data?.item,
    data?.record,
    data?.data,
    value?.data,
    value?.item,
    value?.record,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'object') return candidate as ConfigurableCrudRecord;
  }
  return null;
}

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized || null;
}
