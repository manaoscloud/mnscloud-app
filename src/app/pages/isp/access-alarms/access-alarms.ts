import { Component, inject, resource } from '@angular/core';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudListSummaryItem,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const ACCESS_ALARM_KINDS = [
  { value: 'los', label: 'isp.accessAlarm.kind.los' },
  { value: 'dying_gasp', label: 'isp.accessAlarm.kind.dying_gasp' },
  { value: 'offline', label: 'isp.accessAlarm.kind.offline' },
  { value: 'low_signal', label: 'isp.accessAlarm.kind.low_signal' },
  { value: 'missing_onu', label: 'isp.accessAlarm.kind.missing_onu' },
  { value: 'orphan_onu', label: 'isp.accessAlarm.kind.orphan_onu' },
] as const;

export const ACCESS_ALARM_SEVERITIES = [
  { value: 'critical', label: 'isp.accessAlarm.severity.critical' },
  { value: 'warning', label: 'isp.accessAlarm.severity.warning' },
] as const;

export const ACCESS_ALARM_STATES = [
  { value: 'open', label: 'isp.accessAlarm.state.open' },
  { value: 'acknowledged', label: 'isp.accessAlarm.state.acknowledged' },
  { value: 'cleared', label: 'isp.accessAlarm.state.cleared' },
] as const;

export interface AccessAlarmSummary {
  critical: number;
  warning: number;
}

/** Chip palette for alarm severities. */
export function alarmSeverityChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'critical':
      return 'chip-failed';
    case 'warning':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

/** Chip palette for alarm lifecycle states. */
export function alarmStateChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'open':
      return 'chip-failed';
    case 'acknowledged':
      return 'chip-warning';
    case 'cleared':
      return 'chip-success';
    default:
      return 'chip-skipped';
  }
}

function asNonNegativeInt(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

/**
 * Extracts open critical and warning counts from `GET isp/access-alarms/summary`, accepting flat
 * fields, `bySeverity` maps or grouped row arrays.
 */
export function parseAlarmSummary(response: unknown): AccessAlarmSummary {
  const root = (response ?? {}) as Record<string, unknown>;
  const data = (root['data'] ?? root) as Record<string, unknown>;
  const payload = (data['summary'] ?? data['item'] ?? data) as Record<string, unknown>;

  const bySeverity = payload['bySeverity'] as Record<string, unknown> | undefined;
  if (bySeverity && typeof bySeverity === 'object' && !Array.isArray(bySeverity)) {
    return {
      critical: asNonNegativeInt(bySeverity['critical'] ?? bySeverity['Critical']),
      warning: asNonNegativeInt(bySeverity['warning'] ?? bySeverity['Warning']),
    };
  }

  const rows = (payload['items'] ?? data['items']) as unknown;
  if (Array.isArray(rows)) {
    let critical = 0;
    let warning = 0;
    for (const entry of rows) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const severity = String(record['severity'] ?? record['NalSeverity'] ?? '').toLowerCase();
      const count = asNonNegativeInt(record['count'] ?? record['total'] ?? record['openCount'] ?? 0);
      if (severity === 'critical') critical += count;
      if (severity === 'warning') warning += count;
    }
    return { critical, warning };
  }

  return {
    critical: asNonNegativeInt(
      payload['openCritical'] ?? payload['critical'] ?? payload['OpenCritical'] ?? payload['Critical'],
    ),
    warning: asNonNegativeInt(
      payload['openWarning'] ?? payload['warning'] ?? payload['OpenWarning'] ?? payload['Warning'],
    ),
  };
}

function formatAlarmKind(row: ConfigurableCrudRecord, translate: (key: string) => string): string {
  const rawKind = String(row['NalKind'] ?? '');
  const option = ACCESS_ALARM_KINDS.find((item) => item.value === rawKind);
  const label = option ? translate(option.label) : rawKind || '-';
  const lastValue = row['NalLastValue'];
  if (rawKind === 'low_signal' && lastValue !== null && lastValue !== undefined && lastValue !== '') {
    const dbm = Number(lastValue);
    if (Number.isFinite(dbm)) return `${label} (${dbm.toFixed(2)} dBm)`;
  }
  return label;
}

function textOrDash(row: ConfigurableCrudRecord, keys: readonly string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return '-';
}

export interface AccessAlarmsConfigOptions {
  canDiagnose: () => boolean;
  serviceUUID?: string;
}

/**
 * Canonical configuration of ISP access alarms, shared between the standalone `ISP › Alarmes`
 * page and the `Alarmes` tab of an access service.
 */
export function accessAlarmsConfig(options: AccessAlarmsConfigOptions): ConfigurableCrudConfig {
  const embeddedForService = Boolean(options.serviceUUID);
  const columns: ConfigurableCrudColumn[] = [
    {
      id: 'kind',
      label: 'isp.accessAlarm.kind',
      field: 'NalKind',
      options: ACCESS_ALARM_KINDS,
      value: (row, translate) => formatAlarmKind(row, translate),
    },
    {
      id: 'severity',
      label: 'isp.accessAlarm.severity',
      field: 'NalSeverity',
      kind: 'status',
      options: ACCESS_ALARM_SEVERITIES,
      chipClass: alarmSeverityChipClass,
    },
    {
      id: 'state',
      label: 'State',
      field: 'NalState',
      kind: 'status',
      options: ACCESS_ALARM_STATES,
      chipClass: alarmStateChipClass,
    },
    ...(!embeddedForService
      ? ([
          {
            id: 'serial',
            label: 'Serial',
            field: 'NalSerial',
            uuidField: 'NalUUID',
            kind: 'identity',
            value: (row: ConfigurableCrudRecord) => textOrDash(row, ['NalSerial', 'NxsSerial']),
          },
          {
            id: 'subscription',
            label: 'Subscription',
            field: 'IsbID',
            kind: 'related',
            value: (row: ConfigurableCrudRecord) =>
              textOrDash(row, ['IsbID', 'SubscriptionID']),
            detail: (row: ConfigurableCrudRecord) => {
              const customer = textOrDash(row, ['CustomerName', 'RcuName']);
              return customer === '-' ? '' : customer;
            },
          },
          {
            id: 'device',
            label: 'Device',
            field: 'NwdName',
            translateValue: false,
            value: (row: ConfigurableCrudRecord) => {
              const device = textOrDash(row, ['NwdName', 'DeviceName']);
              const iface = textOrDash(row, ['NalInterface', 'NdiName']);
              if (device === '-') return iface;
              return iface === '-' ? device : `${device} · ${iface}`;
            },
          },
        ] satisfies ConfigurableCrudColumn[])
      : []),
    {
      id: 'firstSeenAt',
      label: 'isp.accessAlarm.firstSeen',
      field: 'NalFirstSeenAt',
      kind: 'datetime',
    },
    {
      id: 'lastSeenAt',
      label: 'isp.accessAlarm.lastSeen',
      field: 'NalLastSeenAt',
      kind: 'datetime',
    },
    {
      id: 'count',
      label: 'isp.accessAlarm.count',
      field: 'NalCount',
      kind: 'number',
    },
  ];

  return defineCrud({
    endpoint: 'isp/access-alarms',
    uuidField: 'NalUUID',
    serverSidePagination: true,
    ...(options.serviceUUID ? { listQuery: { serviceUUID: options.serviceUUID } } : {}),
    pageTitle: 'isp.accessAlarm.pageTitle',
    pageDescription: 'isp.accessAlarm.pageDescription',
    createTitle: 'isp.accessAlarm.pageTitle',
    editTitle: 'isp.accessAlarm.pageTitle',
    emptyLabel: 'isp.accessAlarm.empty',
    statusFilter: false,
    searchEnabled: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    // crud-bulk-delete-exempt: Optical access alarms clear automatically on healthy readings and are never deleted.
    bulkDelete: false,
    listFilters: [
      {
        key: 'state',
        label: 'State',
        paramKey: 'state',
        type: 'select',
        span: 1,
        options: ACCESS_ALARM_STATES,
        emptyLabel: 'All',
      },
      {
        key: 'kind',
        label: 'isp.accessAlarm.kind',
        paramKey: 'kind',
        type: 'select',
        span: 1,
        options: ACCESS_ALARM_KINDS,
        emptyLabel: 'All',
      },
    ],
    initialValues: {},
    fields: [],
    columns,
    rowActions: [
      {
        key: 'ack',
        label: 'isp.accessAlarm.ack',
        icon: 'check_circle',
        inline: true,
        visible: (row) => options.canDiagnose() && String(row['NalState'] ?? '') === 'open',
        request: {
          method: 'post',
          endpoint: (row) =>
            `isp/access-alarms/${encodeURIComponent(String(row['NalUUID'] ?? ''))}/ack`,
          body: (row) => ({ revision: Number(row['NalRevision']) }),
          successMessage: 'isp.accessAlarm.ackSaved',
        },
      },
    ],
  });
}

@Component({
  selector: 'app-isp-access-alarms',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspAccessAlarmsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly summaryResource = resource<AccessAlarmSummary | null, number>({
    params: () => 0,
    loader: async () => {
      const response = await this.api.get<unknown>('isp/access-alarms/summary', { silent: true });
      return parseAlarmSummary(response);
    },
  });

  constructor() {
    const auth = inject(AuthService);
    super(
      accessAlarmsConfig({
        canDiagnose: () =>
          hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.isp.access.diagnose'),
      }),
    );
  }

  override refreshList(): void {
    super.refreshList();
    this.summaryResource.reload();
  }

  protected override afterRowActionRequest(row: ConfigurableCrudRecord): void {
    super.afterRowActionRequest(row);
    this.summaryResource.reload();
  }

  override listSummary(): readonly ConfigurableCrudListSummaryItem[] {
    if (!this.summaryResource.hasValue()) return [];
    const summary = this.summaryResource.value();
    if (!summary) return [];
    return [
      {
        key: 'openCritical',
        label: 'isp.accessAlarm.openCritical',
        value: summary.critical,
        chipClass: 'chip-failed',
        tooltip: 'isp.accessAlarm.openCriticalTooltip',
      },
      {
        key: 'openWarning',
        label: 'isp.accessAlarm.openWarning',
        value: summary.warning,
        chipClass: 'chip-warning',
        tooltip: 'isp.accessAlarm.openWarningTooltip',
      },
    ];
  }
}
