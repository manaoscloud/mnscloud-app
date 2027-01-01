import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  type ConfigurableCrudField,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
  ConfigurableCrudSaveContext,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { openDataViewerWhileLoading } from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import {
  LOGS_BOOLEAN_OPTIONS,
  LOGS_TIER_OPTIONS,
  logsPayload,
  logsSourceColumns,
  logsTenantColumns,
  parseJournalUnits,
} from '../logs-input';

export function isAgentJournalSource(values: ConfigurableCrudRecord): boolean {
  return String(values['kind'] ?? values['LsrKind'] ?? 'syslog') === 'agent_journal';
}

export function isLogsDeviceIpLiteral(value: string): boolean {
  const ipv4 = value.split('.');
  if (ipv4.length === 4 && ipv4.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255))
    return true;
  if (!value.includes(':') || !/^[0-9a-f:]+$/i.test(value) || value.includes(':::')) return false;
  const compressed = value.includes('::');
  if ((value.match(/::/g) ?? []).length > 1) return false;
  const groups = value.split(':').filter(Boolean);
  if (groups.some((group) => group.length > 4)) return false;
  return compressed ? groups.length < 8 : groups.length === 8;
}

export function logsSourceDeviceFollowUp(
  uuid: string,
  revision: number,
  networkDeviceUUID: string | null,
): { endpoint: string; body: ConfigurableCrudRecord } {
  return {
    endpoint: `logs/sources/${encodeURIComponent(uuid)}/device`,
    body: { revision, networkDeviceUUID },
  };
}

export function logsSourceDeviceConfigErrorKey(error: unknown): string | null {
  const raw = (error as { error?: { code?: unknown } } | null)?.error?.code;
  const code = typeof raw === 'string' ? raw : '';
  if (code === 'LOGS_TLS_NOT_READY') return 'logs.deviceConfigTlsNotReady';
  if (code === 'LOGS_TLS_UNSUPPORTED_DEVICE') return 'logs.deviceConfigTlsUnsupportedDevice';
  return null;
}

/** One syslog transport switch (UDP, TCP or TLS) of the source. */
function transportField(
  key: string,
  source: string,
  label: string,
  help: string,
): ConfigurableCrudField {
  return {
    key,
    source,
    label,
    span: 1,
    type: 'select',
    translateOptions: true,
    options: LOGS_BOOLEAN_OPTIONS,
    tab: 'network',
    help,
  };
}

const config = defineCrud({
  endpoint: 'logs/sources',
  uuidField: 'LsrUUID',
  pageTitle: 'logs.sources',
  pageDescription: 'logs.sourcesDescription',
  serverSidePagination: true,
  bulkDelete: 'per-row',
  deletePayload: (row) => ({ revision: Number(row['LsrRevision']) }),
  initialValues: {
    name: '',
    notes: '',
    status: 1,
    revision: 1,
    LogAccountLgaUUID: '',
    address: '',
    tier: '30d',
    syslogUdp: 1,
    syslogTcp: 1,
    syslogTls: 0,
    networkDeviceUUID: '',
    kind: 'syslog',
    monitoringAgentUUID: '',
    journalMinPriority: 6,
    journalUnitsAllow: [],
    journalUnitsDeny: [],
    journalRateLimit: 200,
  },
  payload: (values, editing) => logsPayload(values, editing),
  fields: [
    { key: 'status', source: 'LsrStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'revision', source: 'LsrRevision', label: 'Revision', type: 'number', hidden: true },
    {
      key: 'LogAccountLgaUUID',
      source: 'LogAccountLgaUUID',
      label: 'logs.account',
      span: 1,
      required: true,
      type: 'search-select',
      remoteLookup: { endpoint: 'logs/accounts', uuidField: 'LgaUUID', labelField: 'LgaName' },
      disabledWhen: ({ editing }) => editing,
      help: 'logs.scopeHelp',
    },
    { key: 'name', source: 'LsrName', label: 'Name', required: true, span: 1 },
    {
      key: 'kind',
      source: 'LsrKind',
      label: 'logs.sourceKind',
      span: 1,
      required: true,
      type: 'select',
      translateOptions: true,
      options: [
        { value: 'syslog', label: 'logs.sourceKinds.syslog' },
        { value: 'agent_journal', label: 'logs.sourceKinds.agentJournal' },
      ],
      disabledWhen: ({ editing }) => editing,
      help: 'logs.sourceKindHelp',
    },
    {
      key: 'monitoringAgentUUID',
      source: 'MonitoringAgentMagUUID',
      label: 'logs.monitoringAgent',
      span: 1,
      type: 'search-select',
      requiredWhen: ({ values }) => isAgentJournalSource(values),
      hiddenWhen: ({ values }) => !isAgentJournalSource(values),
      remoteLookup: {
        endpoint: 'logs/sources/journal-agent-options',
        uuidField: 'MonitoringAgentMagUUID',
        labelField: 'MagName',
        selectedLabelField: 'MagName',
        parameters: { accountUUID: 'LogAccountLgaUUID' },
        descriptionField: 'MagHostname',
      },
      quickCreate: false,
      quickCreateExemptReason: 'Agents are enrolled on their hosts, never created from a form.',
      help: 'logs.monitoringAgentHelp',
    },
    {
      key: 'address',
      source: 'LsrAddress',
      label: 'logs.sourceAddress',
      span: 1,
      required: true,
      type: 'text',
      tab: 'network',
      help: 'logs.sourceAddressHelp',
    },
    {
      key: 'networkDeviceUUID',
      source: 'NetworkDeviceNwdUUID',
      label: 'logs.networkDevice',
      span: 1,
      type: 'search-select',
      tab: 'network',
      help: 'logs.networkDeviceHelp',
      remoteLookup: {
        endpoint: 'logs/sources/device-options',
        uuidField: 'NwdUUID',
        labelField: 'NwdName',
        selectedLabelField: 'NwdName',
        parameters: { accountUUID: 'LogAccountLgaUUID' },
        descriptionField: 'NwdManagementHost',
      },
      hiddenWhen: ({ values }) => isAgentJournalSource(values),
    },
    {
      key: 'tier',
      source: 'LsrTier',
      label: 'logs.tier',
      span: 1,
      required: true,
      type: 'select',
      translateOptions: true,
      options: LOGS_TIER_OPTIONS,
      tab: 'network',
      help: 'logs.tierHelp',
    },
    {
      ...transportField('syslogUdp', 'LsrSyslogUdp', 'logs.syslogUdp', 'logs.transportHelp'),
      hiddenWhen: ({ values }) => isAgentJournalSource(values),
    },
    {
      ...transportField('syslogTcp', 'LsrSyslogTcp', 'logs.syslogTcp', 'logs.transportHelp'),
      hiddenWhen: ({ values }) => isAgentJournalSource(values),
    },
    transportField('syslogTls', 'LsrSyslogTls', 'logs.transportTls', 'logs.transportTlsHelp'),
    {
      key: 'journalMinPriority',
      source: 'LsrJournalMinPriority',
      label: 'logs.journalMinPriority',
      type: 'number',
      span: 1,
      requiredWhen: ({ values }) => isAgentJournalSource(values),
      hiddenWhen: ({ values }) => !isAgentJournalSource(values),
      help: 'logs.journalMinPriorityHelp',
    },
    {
      key: 'journalUnitsAllow',
      source: 'LsrJournalUnitsAllow',
      label: 'logs.journalUnitsAllow',
      type: 'textarea',
      format: 'json',
      tab: 'advanced',
      span: 4,
      rows: 4,
      hiddenWhen: ({ values }) => !isAgentJournalSource(values),
      help: 'logs.journalUnitsHelp',
    },
    {
      key: 'journalUnitsDeny',
      source: 'LsrJournalUnitsDeny',
      label: 'logs.journalUnitsDeny',
      type: 'textarea',
      format: 'json',
      tab: 'advanced',
      span: 4,
      rows: 4,
      hiddenWhen: ({ values }) => !isAgentJournalSource(values),
      help: 'logs.journalUnitsHelp',
    },
    {
      key: 'journalRateLimit',
      source: 'LsrJournalRateLimit',
      label: 'logs.journalRateLimit',
      type: 'number',
      span: 1,
      positive: true,
      requiredWhen: ({ values }) => isAgentJournalSource(values),
      hiddenWhen: ({ values }) => !isAgentJournalSource(values),
      help: 'logs.journalRateLimitHelp',
    },
    {
      key: 'notes',
      source: 'LsrNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  tabLabels: { network: 'logs.ingestTab' },
  columns: logsTenantColumns(
    'Lsr',
    { id: 'account', field: 'AccountName', label: 'logs.account', uuidField: 'LogAccountLgaUUID' },
    [
      {
        id: 'kind',
        field: 'LsrKind',
        label: 'logs.sourceKind',
        kind: 'text',
        value: (row, translate) =>
          translate(
            `logs.sourceKinds.${row['LsrKind'] === 'agent_journal' ? 'agentJournal' : 'syslog'}`,
          ),
      },
      { id: 'address', field: 'LsrAddress', label: 'logs.sourceAddress', kind: 'text' },
      {
        id: 'tier',
        field: 'LsrTier',
        label: 'logs.tier',
        kind: 'text',
        value: (row, translate) => translate('logs.tiers.' + String(row['LsrTier'] ?? '30d')),
      },
      { id: 'device', field: 'DeviceName', label: 'logs.networkDevice', kind: 'text' },
      ...logsSourceColumns(),
    ],
  ),
  rowActions: [
    {
      key: 'device-config',
      label: 'logs.networkDeviceConfig',
      icon: 'content_copy',
      tooltip: 'logs.networkDeviceConfigHelp',
    },
  ],
});

@Component({
  selector: 'app-logs-sources',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class LogsSourcePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private pendingDeviceUUID: string | null = null;

  constructor() {
    super(config);
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    if (!isAgentJournalSource(payload)) return true;

    const priority = Number(payload['journalMinPriority']);
    if (!Number.isInteger(priority) || priority < 0 || priority > 7)
      return this.rejectField('journalMinPriority', 'logs.journalMinPriorityRange');

    const rateLimit = Number(payload['journalRateLimit']);
    if (!Number.isInteger(rateLimit) || rateLimit < 1 || rateLimit > 5000)
      return this.rejectField('journalRateLimit', 'logs.journalRateLimitRange');

    for (const field of ['journalUnitsAllow', 'journalUnitsDeny']) {
      const units = parseJournalUnits(payload[field]);
      if (!units.every((unit) => typeof unit === 'string'))
        return this.rejectField(field, 'logs.journalUnitsArray');
    }
    return true;
  }

  /** The device is a dedicated revisioned association, not part of the source CRUD payload. */
  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    this.pendingDeviceUUID = this.normalizedUUID(this.formValues()['networkDeviceUUID']);
    const sourcePayload = { ...payload };
    delete sourcePayload['networkDeviceUUID'];
    return sourcePayload;
  }

  protected override async afterSave(
    context: ConfigurableCrudSaveContext<ConfigurableCrudRecord>,
  ): Promise<void> {
    const currentDevice = this.normalizedUUID(context.record?.['NetworkDeviceNwdUUID']);
    if (currentDevice === this.pendingDeviceUUID) return;

    const responseRecord = (context.response as { data?: ConfigurableCrudRecord })?.data;
    const uuid = String(
      responseRecord?.['LsrUUID'] ??
        context.record?.['LsrUUID'] ??
        this.editingRecord()?.['LsrUUID'] ??
        '',
    );
    const revision = Number(
      responseRecord?.['LsrRevision'] ??
        context.record?.['LsrRevision'] ??
        this.formValues()['revision'],
    );
    if (!uuid || !Number.isFinite(revision)) return;

    const followUp = logsSourceDeviceFollowUp(uuid, revision, this.pendingDeviceUUID);
    await this.api.put(followUp.endpoint, followUp.body);
    this.refreshList();
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    if (action.key !== 'device-config') return super.handleRowAction(action, row);
    const uuid = String(row['LsrUUID'] ?? '');
    if (!uuid) return;
    try {
      await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'logs.networkDeviceConfig',
          description: 'logs.networkDeviceConfigHelp',
          loading: 'logs.networkDeviceConfigLoading',
        },
        async () => {
          const response = await this.api.get<{
            data?: {
              format?: string;
              target?: { address?: string; port?: number; protocol?: string };
              snippet?: string;
              caFingerprintSHA256?: string;
              tls?: { caFingerprintSHA256?: string; caCertificatePEM?: string };
              notes?: string[];
            };
          }>(`logs/sources/${encodeURIComponent(uuid)}/device-config`);
          const data = response.data;
          if (!data) return null;
          const caFingerprint = data.caFingerprintSHA256 ?? data.tls?.caFingerprintSHA256 ?? '';
          return {
            title: 'logs.networkDeviceConfig',
            description: 'logs.networkDeviceConfigHelp',
            details: [
              {
                label: 'logs.networkDeviceConfigFormat',
                value: data.format ?? '-',
                monospace: true,
              },
              {
                label: 'logs.networkDeviceConfigTarget',
                value: `${data.target?.address ?? '-'}:${data.target?.port ?? '-'}`,
                monospace: true,
              },
              {
                label: 'logs.networkDeviceConfigProtocol',
                value: data.target?.protocol ?? '-',
                monospace: true,
              },
              ...(caFingerprint
                ? [
                    {
                      label: 'logs.tlsCaFingerprint',
                      value: caFingerprint,
                      monospace: true,
                    },
                  ]
                : []),
            ],
            sections: [
              {
                title: 'logs.networkDeviceConfigSnippet',
                code: { format: 'text', value: data.snippet ?? '', copy: true },
              },
              ...(data.notes?.length
                ? [
                    {
                      title: 'logs.networkDeviceConfigNotes',
                      message: data.notes.map((note) => this.transloco.translate(note)),
                    },
                  ]
                : []),
            ],
          };
        },
      );
    } catch (error) {
      this.snack.error(this.t(logsSourceDeviceConfigErrorKey(error) ?? this.errorMessage(error)));
    }
  }

  override setFieldValue(key: string, value: unknown): void {
    super.setFieldValue(key, value);
    if (key !== 'networkDeviceUUID' || !value || String(this.formValues()['address'] ?? '').trim())
      return;
    const item = (this.remoteLookups.value()['networkDeviceUUID']?.items ?? []).find(
      (candidate: ConfigurableCrudRecord) => String(candidate['NwdUUID'] ?? '') === String(value),
    );
    const host = String(item?.['NwdManagementHost'] ?? '').trim();
    if (isLogsDeviceIpLiteral(host)) super.setFieldValue('address', host);
  }

  private normalizedUUID(value: unknown): string | null {
    const uuid = String(value ?? '').trim();
    return uuid || null;
  }
}
