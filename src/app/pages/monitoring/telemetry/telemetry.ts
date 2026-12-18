import { Component, computed, DestroyRef, effect, inject, resource, signal } from '@angular/core';
import { RouteScopeService } from '../../../core/scope/route-scope';
import { ActivatedRoute, Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';

import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { MetricsMonitorComponent } from '../../../shared/monitoring/metrics-monitor/metrics-monitor';
import {
  MetricsMonitorPoint,
  MetricsMonitorResourceOption,
} from '../../../shared/monitoring/metrics-monitor/metrics-monitor.types';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { BreadcrumbLabelsService } from '../../../shared/breadcrumb/breadcrumb-labels.service';
import { ApiService } from '../../../services/api.service';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { TranslocoPipe } from '@jsverse/transloco';

function eventLogSeverityChipClass(value: unknown): string {
  switch (String(value || '').toLowerCase()) {
    case 'critical':
      return 'badge-critical';
    case 'warning':
      return 'badge-warning';
    case 'info':
      return 'badge-info';
    default:
      return 'badge-neutral';
  }
}

const EVENT_LOG_SEVERITY_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'info', label: 'monitoring.eventLog.severities.info' },
  { value: 'warning', label: 'monitoring.eventLog.severities.warning' },
  { value: 'critical', label: 'monitoring.eventLog.severities.critical' },
];

type AgentOsFamily = 'linux' | 'windows' | 'macos' | 'other' | null;

type Resource = { uuid: string; kind: string; name: string; observedAt: string | null };
type RoleRow = Resource & {
  rowKey: string;
  metricKey: string;
  metricLabel: string;
  value: number | null;
  unit: string;
  sampleObservedAt: string | null;
};
type Envelope<T> = { data: { items: T[] } };
type HostService = {
  name: string;
  displayName: string;
  startType: 'automatic' | 'automatic-delayed';
  state: 'stopped' | 'stop-pending' | 'start-pending' | 'paused';
};
type TopProcess = { pid: number; name: string; cpuPercent: number | null; memoryBytes: number };
type HostSnapshot = {
  observedAt: string;
  bootTime: string | null;
  uptimeSeconds: number | null;
  services: HostService[];
  topProcesses: TopProcess[];
};
type Snapshot = {
  resources: Resource[];
  points: MetricsMonitorPoint[];
  selected: Resource | undefined;
  hostSnapshot: HostSnapshot | null;
  roleRows: RoleRow[];
  osFamily: AgentOsFamily;
};

const WINDOWS_ROLE_KINDS = new Set([
  'host.iis_site',
  'host.iis_app_pool',
  'host.sql_instance',
  'host.sql_database',
  'host.dhcp_scope',
  'host.hyperv_vm',
  'host.certificate',
  'host.scheduled_task',
  'host.ad_ds',
]);

@Component({
  selector: 'mns-agent-telemetry',
  standalone: true,
  imports: [
    ReportProblemButtonComponent,
    MetricsMonitorComponent,
    GlobalTableComponent,
    TranslocoPipe,
  ],
  template: `
    <mns-metrics-monitor
      title="Agent monitoring"
      description="monitoring.description.agentTelemetry"
      [identity]="name()"
      [recordId]="uuid"
      [dialogMode]="!!dialog"
      [showResourceFilter]="true"
      [resourceOptions]="options()"
      [(hours)]="hours"
      [(selectedResource)]="selectedUUID"
      [points]="view().points"
      [loading]="snapshot.isLoading()"
      [error]="!!snapshot.error()"
      (refresh)="refresh()"
      (fullPage)="fullPage()"
      (closeRequest)="dialog?.close()"
    >
      @if (view().hostSnapshot; as host) {
        <section class="host-snapshot dashboard-panel">
          <h2>{{ 'monitoring.hostSnapshot.title' | transloco }}</h2>
          <div class="host-snapshot-meta">
            @if (formatBootTime(host.bootTime); as bootTime) {
              <span
                ><strong>{{ 'monitoring.hostSnapshot.bootTime' | transloco }}:</strong>
                {{ bootTime }}</span
              >
            }
            @if (host.uptimeSeconds !== null) {
              <span
                ><strong>{{ 'monitoring.hostSnapshot.uptime' | transloco }}:</strong>
                {{ formatUptime(host.uptimeSeconds) }}</span
              >
            }
          </div>
          <h3>{{ 'monitoring.hostSnapshot.services' | transloco }}</h3>
          <mns-global-table [config]="servicesTable" [rows]="serviceRows(host)" />
          <h3>{{ 'monitoring.hostSnapshot.processes' | transloco }}</h3>
          <mns-global-table [config]="processesTable" [rows]="processRows(host)" />
          @if (isWindows()) {
            <h3>{{ 'monitoring.roles.title' | transloco }}</h3>
            <mns-global-table [config]="rolesTable" [rows]="view().roleRows" />
          }
          @if (isWindows()) {
            <h3>{{ 'monitoring.eventLog.title' | transloco }}</h3>
            <mns-global-table [config]="eventLogTable()" [remote]="true" />
          }
        </section>
      }
    </mns-metrics-monitor>
  `,
})
export class AgentTelemetryPage {
  private readonly api = inject(ApiService);
  private readonly breadcrumbLabels = inject(BreadcrumbLabelsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly dialog = inject(MatDialogRef<AgentTelemetryPage>, { optional: true });
  readonly data = inject<{ uuid: string; name: string; osFamily?: AgentOsFamily }>(
    MAT_DIALOG_DATA,
    {
      optional: true,
    },
  );
  readonly uuid = this.data?.uuid ?? this.route.snapshot.paramMap.get('uuid') ?? '';
  readonly name = computed(
    () => this.data?.name || this.view().resources.find((r) => r.kind === 'host')?.name || '',
  );
  private readonly i18n = inject(AppI18nService);
  private readonly dateTime = inject(DateTimeFormatService);
  private readonly translate = inject(TranslocoService);
  readonly hours = signal(
    [1, 24, 168, 720, 8760].includes(Number(this.route.snapshot.queryParamMap.get('hours')))
      ? Number(this.route.snapshot.queryParamMap.get('hours'))
      : 1,
  );
  readonly selectedUUID = signal(this.route.snapshot.queryParamMap.get('resource') ?? '');
  private readonly eventLogGeneration = signal(0);
  readonly snapshot = resource<Snapshot, { uuid: string; selected: string; hours: number }>({
    defaultValue: {
      resources: [],
      points: [],
      selected: undefined,
      hostSnapshot: null,
      roleRows: [],
      osFamily: this.data?.osFamily ?? null,
    },
    params: () => ({ uuid: this.uuid, selected: this.selectedUUID(), hours: this.hours() }),
    loader: async ({ params }) => {
      const response = await this.api.get<Envelope<Resource>>(
        `monitoring/agents/${params.uuid}/resources`,
      );
      let osFamily: AgentOsFamily = this.data?.osFamily ?? null;
      if (this.data?.osFamily === undefined) {
        try {
          const agentResponse = await this.api.get<{ data?: { osFamily?: AgentOsFamily } }>(
            `monitoring/agents/${params.uuid}`,
            { silent: true },
          );
          osFamily = agentResponse.data?.osFamily ?? null;
        } catch {
          osFamily = null;
        }
      }
      let hostSnapshot: HostSnapshot | null = null;
      try {
        const snapshotResponse = await this.api.get<{ data: HostSnapshot | null }>(
          `monitoring/agents/${params.uuid}/host-snapshot`,
          { silent: true },
        );
        hostSnapshot = snapshotResponse.data;
      } catch {
        // Older APIs do not expose host snapshots; resource telemetry remains usable.
      }
      const resources = response.data.items;
      const selected =
        resources.find((r) => r.uuid === params.selected) ??
        resources.find((r) => r.kind === 'host') ??
        resources[0];
      const history = selected ? await this.loadHistory(params.uuid, selected.uuid, params.hours) : undefined;
      const roleResources = osFamily === 'windows' ? resources.filter((r) => WINDOWS_ROLE_KINDS.has(r.kind)) : [];
      const roleHistories = await Promise.all(
        roleResources.map(async (resource) => ({
          resource,
          history: await this.loadHistory(params.uuid, resource.uuid, 1).catch(() => undefined),
        })),
      );
      const points = (history?.data.items ?? []).map((p) => ({
        ...p,
        label: this.metricLabel(p.metricKey, p.label),
        bucketEpoch: Number(p.bucketEpoch),
        average: Number(p.average),
        minimum: Number(p.minimum),
        maximum: Number(p.maximum),
        samples: Number(p.samples),
      }));
      const roleRows = roleHistories.flatMap(({ resource, history: roleHistory }): RoleRow[] => {
        const latestByMetric = new Map<string, MetricsMonitorPoint>();
        for (const point of roleHistory?.data.items ?? []) {
          const current = latestByMetric.get(point.metricKey);
          if (!current || Number(point.bucketEpoch) > Number(current.bucketEpoch)) {
            latestByMetric.set(point.metricKey, point);
          }
        }
        if (latestByMetric.size === 0) {
          return [
            {
              ...resource,
              rowKey: `${resource.uuid}:no-sample`,
              metricKey: '',
              metricLabel: 'monitoring.roles.noSample',
              value: null,
              unit: '',
              sampleObservedAt: resource.observedAt,
            },
          ];
        }
        return [...latestByMetric.values()].map((latest) => ({
          ...resource,
          rowKey: `${resource.uuid}:${latest.metricKey}`,
          metricKey: latest.metricKey,
          metricLabel: this.metricLabel(latest.metricKey, latest.label),
          value: Number(latest.average),
          unit: latest.unit,
          sampleObservedAt: latest.observedAt ?? resource.observedAt,
        }));
      });
      return { resources, selected, points, hostSnapshot, roleRows, osFamily };
    },
  });
  readonly view = computed<Snapshot>(() =>
    this.snapshot.hasValue()
      ? this.snapshot.value()
      : {
          resources: [],
          points: [],
          selected: undefined,
          hostSnapshot: null,
          roleRows: [],
          osFamily: this.data?.osFamily ?? null,
        },
  );
  readonly isWindows = computed(() => this.view().osFamily === 'windows');
  readonly options = computed<MetricsMonitorResourceOption[]>(() =>
    [...this.view().resources]
      .sort((a, b) => this.resourceGroup(a.kind).localeCompare(this.resourceGroup(b.kind)))
      .flatMap((r, index, resources) => {
        const previous = resources[index - 1];
        const group = this.resourceGroup(r.kind);
        const header =
          !previous || this.resourceGroup(previous.kind) !== group
            ? [
                {
                  value: `__group_kind_${group}`,
                  label: this.translate.translate(this.kindLabel(group)),
                  disabled: true,
                  optionClass: 'select-group-option',
                },
              ]
            : [];
        return [
          ...header,
          {
            value: r.uuid,
            label: r.name,
            description: (this.i18n.language(), this.translate.translate(this.kindLabel(group))),
            searchText: r.kind + ' ' + r.name,
          },
        ];
      }),
  );

  readonly servicesTable = defineGlobalTable({
    key: 'monitoring/agent-host-services',
    uuidField: 'key',
    emptyLabel: 'monitoring.hostSnapshot.noServices',
    columns: [
      { id: 'name', label: 'monitoring.hostSnapshot.name', field: 'name' },
      { id: 'displayName', label: 'monitoring.hostSnapshot.displayName', field: 'displayName' },
      {
        id: 'startType',
        label: 'monitoring.hostSnapshot.startType',
        field: 'startType',
        translateValue: true,
      },
      { id: 'state', label: 'monitoring.hostSnapshot.state', field: 'state', translateValue: true },
    ],
  });

  readonly processesTable = defineGlobalTable({
    key: 'monitoring/agent-host-processes',
    uuidField: 'key',
    emptyLabel: 'monitoring.hostSnapshot.noProcesses',
    columns: [
      { id: 'name', label: 'monitoring.hostSnapshot.name', field: 'name' },
      { id: 'pid', label: 'monitoring.hostSnapshot.pid', field: 'pid', kind: 'number' },
      {
        id: 'cpuPercent',
        label: 'monitoring.hostSnapshot.cpuPercent',
        field: 'cpuPercent',
        kind: 'number',
      },
      {
        id: 'memoryBytes',
        label: 'monitoring.hostSnapshot.memory',
        field: 'memoryBytes',
      },
    ],
  });

  readonly rolesTable = defineGlobalTable({
    key: 'monitoring/agent-windows-roles',
    uuidField: 'rowKey',
    emptyLabel: 'monitoring.roles.empty',
    columns: [
      {
        id: 'kind',
        label: 'monitoring.roles.kind',
        field: 'kind',
        value: (row, translate) => translate(this.kindLabel(String(row['kind'] ?? ''))),
      },
      { id: 'name', label: 'monitoring.roles.name', field: 'name' },
      {
        id: 'metricLabel',
        label: 'monitoring.roles.metric',
        field: 'metricLabel',
        translateValue: true,
      },
      {
        id: 'value',
        label: 'monitoring.roles.value',
        field: 'value',
        kind: 'number',
        maximumFractionDigits: 2,
      },
      { id: 'unit', label: 'monitoring.roles.unit', field: 'unit' },
      {
        id: 'sampleObservedAt',
        label: 'monitoring.roles.lastSample',
        field: 'sampleObservedAt',
        kind: 'datetime',
      },
    ],
  });

  readonly eventLogTable = computed(() => {
    this.eventLogGeneration();
    return defineGlobalTable({
      key: 'monitoring/agent-event-log',
      ...(this.isWindows() ? { endpoint: `monitoring/agents/${this.uuid}/eventlog` } : {}),
      uuidField: 'uuid',
      serverSidePagination: true,
      emptyLabel: 'monitoring.eventLog.empty',
      columns: [
        {
          id: 'observedAt',
          label: 'monitoring.eventLog.date',
          field: 'observedAt',
          kind: 'datetime',
        },
        {
          id: 'severity',
          label: 'monitoring.eventLog.severity',
          field: 'severity',
          kind: 'status',
          options: EVENT_LOG_SEVERITY_OPTIONS,
          chipClass: (value) => eventLogSeverityChipClass(value),
        },
        { id: 'channel', label: 'monitoring.eventLog.channel', field: 'channel' },
        { id: 'eventId', label: 'monitoring.eventLog.eventId', field: 'eventId', kind: 'number' },
        { id: 'provider', label: 'monitoring.eventLog.provider', field: 'provider' },
        { id: 'message', label: 'monitoring.eventLog.message', field: 'message' },
      ],
    });
  });

  serviceRows(host: HostSnapshot): ConfigurableCrudRecord[] {
    return host.services.map((service) => ({
      ...service,
      key: service.name,
      startType: `monitoring.service.${service.startType}`,
      state: `monitoring.service.${service.state}`,
    }));
  }

  processRows(host: HostSnapshot): ConfigurableCrudRecord[] {
    return [...host.topProcesses]
      .sort((a, b) => (b.cpuPercent ?? -1) - (a.cpuPercent ?? -1))
      .map((process) => ({
        ...process,
        key: String(process.pid),
        cpuPercent: process.cpuPercent === null ? null : Math.round(process.cpuPercent * 10) / 10,
        memoryBytes: this.formatMemory(process.memoryBytes),
      }));
  }

  formatBootTime(value: string | null): string {
    return this.dateTime.formatDateTime(value, 'short', 'medium');
  }

  private formatMemory(bytes: number): string {
    const units = ['B', 'KiB', 'MiB', 'GiB'];
    let value = Math.max(0, bytes);
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }
    return `${new Intl.NumberFormat(this.i18n.language(), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value)} ${units[unitIndex]}`;
  }

  formatUptime(seconds: number): string {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days} ${this.translate.translate('monitoring.hostSnapshot.days')} ${hours} ${this.translate.translate('monitoring.hostSnapshot.hours')} ${minutes} ${this.translate.translate('monitoring.hostSnapshot.minutes')}`;
  }

  /** Page or dialog: the active route's scope picks the /system or tenant link. */
  private readonly routeScope = inject(RouteScopeService);

  constructor() {
    effect((onCleanup) => {
      if (this.dialog) return;
      const name = this.name().trim();
      if (!name) return;
      const prefix = this.routeScope.isPlatform() ? '/system' : '';
      onCleanup(this.breadcrumbLabels.register(`${prefix}/monitoring/agents/${this.uuid}`, name));
    });
    effect(() => {
      const selected = this.view().selected?.uuid;
      if (selected && this.selectedUUID() !== selected && !this.selectedUUID()) {
        this.selectedUUID.set(selected);
      }
    });
    inject(DestroyRef);
  }

  resourceGroup(kind: string): string {
    const normalized = kind.replace(/^host\./, '');
    return normalized === 'core' ? 'cpu.core' : normalized;
  }

  kindLabel(kind: string) {
    kind = kind.replace(/^host\./, '');
    return kind === 'iis_site'
      ? 'monitoring.resourceKind.iisSite'
      : kind === 'iis_app_pool'
        ? 'monitoring.resourceKind.iisAppPool'
        : kind === 'sql_instance'
          ? 'monitoring.resourceKind.sqlInstance'
          : kind === 'sql_database'
            ? 'monitoring.resourceKind.sqlDatabase'
            : kind === 'dhcp_scope'
              ? 'monitoring.resourceKind.dhcpScope'
              : kind === 'hyperv_vm'
                ? 'monitoring.resourceKind.hypervVm'
                : kind === 'certificate'
                  ? 'monitoring.resourceKind.certificate'
                  : kind === 'scheduled_task'
                    ? 'monitoring.resourceKind.scheduledTask'
                    : kind === 'ad_ds'
                      ? 'monitoring.resourceKind.adDs'
                      : kind === 'network'
      ? 'monitoring.resourceKind.network'
      : kind === 'filesystem' || kind === 'volume'
        ? 'monitoring.resourceKind.filesystem'
        : kind === 'physical_disk'
          ? 'monitoring.resourceKind.physicalDisk'
          : kind === 'pagefile'
            ? 'monitoring.resourceKind.pagefile'
            : kind === 'system'
              ? 'monitoring.resourceKind.system'
              : kind === 'cpu.core'
                ? 'monitoring.resourceKind.cpuCore'
                : 'monitoring.resourceKind.cpu';
  }

  metricLabel(metricKey: string, fallback: string): string {
    const roleMetric = metricKey.split('.').at(-1);
    if (roleMetric) {
      switch (roleMetric) {
        case 'up':
          return 'monitoring.metric.up';
        case 'online':
          return 'monitoring.metric.online';
        case 'running':
          return 'monitoring.metric.running';
        case 'requests_per_sec':
          return 'monitoring.metric.requestsPerSecond';
        case 'connections':
          return 'monitoring.metric.connections';
        case 'user_connections':
          return 'monitoring.metric.userConnections';
        case 'lock_waits_per_sec':
          return 'monitoring.metric.lockWaitsPerSecond';
        case 'usage_percent':
          return 'monitoring.metric.usagePercent';
        case 'days_to_expiry':
          return 'monitoring.metric.daysToExpiry';
        case 'last_run_failed':
          return 'monitoring.metric.lastRunFailed';
        case 'replication_failures':
          return 'monitoring.metric.replicationFailures';
      }
    }
    if (metricKey.startsWith('host.cpu.') && metricKey.endsWith('usage_percent')) {
      return 'monitoring.metric.cpuUsage';
    }
    if (metricKey.startsWith('host.memory.')) {
      if (metricKey.endsWith('usage_percent')) return 'monitoring.metric.memoryUsage';
      if (metricKey.endsWith('available_bytes')) return 'monitoring.metric.memoryAvailable';
      if (metricKey.endsWith('total_bytes')) return 'monitoring.metric.memoryTotal';
      if (metricKey.endsWith('used_bytes')) return 'monitoring.metric.memoryUsed';
    }
    if (metricKey.startsWith('host.disk.')) {
      if (metricKey.endsWith('usage_percent')) return 'monitoring.metric.systemDiskUsage';
      if (metricKey.endsWith('available_bytes')) {
        return 'monitoring.metric.systemDiskAvailable';
      }
      if (metricKey.endsWith('total_bytes')) return 'monitoring.metric.systemDiskTotal';
      if (metricKey.endsWith('used_bytes')) return 'monitoring.metric.systemDiskUsed';
    }
    if (metricKey.startsWith('host.swap.')) {
      if (metricKey.endsWith('usage_percent')) return 'monitoring.metric.swapUsage';
      if (metricKey.endsWith('available_bytes')) return 'monitoring.metric.swapAvailable';
      if (metricKey.endsWith('total_bytes')) return 'monitoring.metric.swapTotal';
      if (metricKey.endsWith('used_bytes')) return 'monitoring.metric.swapUsed';
    }
    if (metricKey.includes('usage_percent')) return 'monitoring.metric.usagePercent';
    if (metricKey.includes('queue_length')) return 'monitoring.metric.queueLength';
    if (metricKey.includes('total_bytes')) return 'monitoring.metric.totalBytes';
    if (metricKey.includes('available_bytes')) return 'monitoring.metric.availableBytes';
    if (metricKey.includes('used_bytes')) return 'monitoring.metric.usedBytes';
    if (metricKey.includes('uptime_seconds')) return 'monitoring.metric.uptime';
    if (metricKey.includes('read_iops')) return 'monitoring.metric.readIops';
    if (metricKey.includes('write_iops')) return 'monitoring.metric.writeIops';
    if (metricKey.includes('read_latency_ms')) return 'monitoring.metric.readLatency';
    if (metricKey.includes('write_latency_ms')) return 'monitoring.metric.writeLatency';
    return fallback;
  }

  private loadHistory(uuid: string, resource: string, hours: number) {
    return this.api.get<Envelope<MetricsMonitorPoint>>(
      `monitoring/agents/${uuid}/resources?resource=${resource}&hours=${hours}`,
    );
  }

  refresh() {
    this.snapshot.reload();
    this.eventLogGeneration.update((n) => n + 1);
  }

  fullPage() {
    const prefix = this.routeScope.isPlatform() ? '/system' : '';
    this.dialog?.close();
    void this.router.navigate([`${prefix}/monitoring/agents/${this.uuid}/telemetry`], {
      queryParams: { resource: this.view().selected?.uuid, hours: this.hours() },
    });
  }
}

/** Read-only charts use the generic operation-dialog viewport, surface and cleanup. */
export async function openAgentTelemetry(
  dialog: MatDialog,
  data: { uuid: string; name?: string; osFamily?: AgentOsFamily },
) {
  const binding = openCrudComponentDialog(dialog, AgentTelemetryPage, 'crud-form-dialog', { data });
  try {
    await firstValueFrom(binding.ref.afterClosed());
  } finally {
    binding.stop();
  }
}
