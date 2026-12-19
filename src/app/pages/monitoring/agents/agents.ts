import { firstValueFrom } from 'rxjs';
import { openAgentTelemetry } from '../telemetry/telemetry';
import { injectPlatformScope } from '../../../core/scope/route-scope';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudFilterAction,
  ConfigurableCrudFilterActionMenu,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudListSummaryItem,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
  ConfigurableCrudSaveContext,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { AuthService } from '../../../services/auth.service';
import { notificationTitle } from '../../../services/notification-display';
import {
  InboxNotification,
  NotificationInboxService,
} from '../../../services/notification-inbox.service';
import { AgentAlarm, agentAlarmKey, agentAlarmsByName } from './agent-alarms';

type MonitoringAgent = ConfigurableCrudRecord & {
  uuid: string;
  name?: string | null;
  installLabel?: string | null;
  type?: string | null;
  capabilities?: string | null;
  resourceType?: string | null;
  resourceUUID?: string | null;
  resourceLabel?: string | null;
  hostname?: string | null;
  osFamily?: 'linux' | 'windows' | 'macos' | 'other' | null;
  osVersion?: string | null;
  arch?: string | null;
  version?: string | null;
  buildRef?: string | null;
  latestVersion?: string | null;
  latestBuildRef?: string | null;
  updateStatus?: string | null;
  implementation?: 'deno' | 'rust' | null;
  protocolVersion?: string | null;
  hardening?: 'full' | 'partial' | 'none' | null;
  libc?: string | null;
  kernel?: string | null;
  draining?: boolean | null;
  shadowOfUUID?: string | null;
  remoteUpdateSupported?: boolean | null;
  runtimeUpdates?: RuntimeUpdateTarget[] | null;
  status?: number | null;
  connectionStatus?: string | null;
  lastHeartbeatAt?: string | null;
  uptimeSeconds?: number | null;
  /** Active bell alarm of this Agent (disk), set by the page from the user's notifications. */
  alarmState?: AgentAlarm['severity'] | null;
  alarmText?: string | null;
};

/** Platform page whose bell notifications point at Agent rows (`ProcMonitoringDiskAlertPublish`). */
const PLATFORM_AGENTS_ROUTE = '/system/monitoring/agents';
/** Newest notifications read to find the Agents in alarm (API maximum per page). */
const ALARM_NOTIFICATION_LIMIT = 100;

type RuntimeUpdateTarget = {
  product: string;
  label: string;
  capability: string;
  hasCapability: boolean;
  installedVersion?: string | null;
  installedBuildRef?: string | null;
  latestVersion?: string | null;
  latestBuildRef?: string | null;
  targetRef?: string | null;
  updateStatus?: string | null;
  available?: boolean | null;
};

type RuntimeProductFleet = {
  product: string;
  label: string;
  canRequest: boolean;
  latestVersion?: string | null;
  targetRef?: string | null;
  nodeCount: number;
  availableCount: number;
  pendingCount?: number | null;
  runningCount?: number | null;
  failedCount?: number | null;
  rolloutStatus?: string | null;
};

type WebappInventoryRow = {
  agentUUID: string;
  agentName?: string | null;
  app: string;
  basePath?: string | null;
  ref?: string | null;
  installedVersion?: string | null;
  resolvedRef?: string | null;
  lastSyncStatus?: string | null;
  lastSyncAt?: string | null;
  lastError?: string | null;
  updateStatus?: 'current' | 'outdated' | 'failed' | 'unknown' | null;
};

const STATUS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'online', label: 'Online' },
  { value: 'degraded', label: 'Degraded' },
  { value: 'offline', label: 'Offline' },
];

const RECORD_STATUS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

const TYPE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'linux.status', label: 'linux.status' },
  { value: 'mnscloud.agent.update', label: 'mnscloud.agent.update' },
  { value: 'mnscloud.api.update', label: 'mnscloud.api.update' },
  { value: 'mnscloud.app.update', label: 'mnscloud.app.update' },
  { value: 'security.nftables.manage', label: 'security.nftables.manage' },
  { value: 'security.crowdsec.manage', label: 'security.crowdsec.manage' },
  { value: 'security.logs.read', label: 'security.logs.read' },
  { value: 'voip.asterisk.manage', label: 'voip.asterisk.manage' },
  { value: 'voip.freeswitch.manage', label: 'voip.freeswitch.manage' },
  { value: 'realtime.turn.manage', label: 'realtime.turn.manage' },
  { value: 'docker.manage', label: 'docker.manage' },
  { value: 'windows.eventlog.read', label: 'windows.eventlog.read' },
];

const ALARM_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'warning', label: 'Disk' },
  { value: 'error', label: 'Disk' },
];

const ALARM_FILTER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'active', label: 'With alarm' },
];

const OS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'linux', label: 'agents.os.linux' },
  { value: 'windows', label: 'agents.os.windows' },
  { value: 'macos', label: 'agents.os.macos' },
  { value: 'other', label: 'agents.os.other' },
];

const IMPLEMENTATION_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'deno', label: 'agents.implementation.deno' },
  { value: 'rust', label: 'agents.implementation.rust' },
];

const INSTALL_ACTION: ConfigurableCrudRowAction = {
  key: 'install',
  label: 'Install command',
  icon: 'terminal',
  tooltip: 'Generate install command',
};

const UPDATE_AGENT_ACTION: ConfigurableCrudRowAction = {
  key: 'update-agent',
  label: 'Update Agent',
  icon: 'published_with_changes',
  tooltip: 'Queue Agent update',
};

/**
 * Agents page config. On the platform route the Agents with an active bell alarm get an Alarm
 * column, a client-side "With alarm" filter and are listed first, so the row the menu badge
 * points at is visible without searching.
 */
export const agentsConfig = (platform: boolean): ConfigurableCrudConfig => ({
  endpoint: 'monitoring/agents',
  createEndpoint: 'monitoring/agents/enrollments',
  uuidField: 'uuid',
  pageTitle: 'Agents',
  pageDescription: 'Register agents, assign resources, and monitor heartbeat health.',
  createTitle: 'New agent',
  editTitle: 'Edit agent',
  dialogDescription: 'Update the agent identity, capabilities, and assigned resource.',
  searchPlaceholder: 'Name, UUID, host, resource',
  emptyLabel: 'No agents found.',
  deleteTitle: 'Confirm delete',
  deleteMessage: 'Delete this agent?',
  deleteSelectedTitle: 'Confirm delete',
  deleteSelectedMessage: 'Delete {count} selected agent(s)?',
  savedMessage: 'Agent saved.',
  deletedMessage: 'Agent deleted.',
  deleteFailedMessage: 'Failed to delete agent.',
  initialValues: {
    agentUUID: '',
    name: '',
    hostname: '',
    status: 1,
    capabilitiesText: 'linux.status',
    resourceType: '',
    resourceUUID: '',
  },
  statusMode: 'string',
  activeValue: 'online',
  inactiveValue: 'offline',
  activeStatusValues: ['online'],
  statusOptions: STATUS_OPTIONS,
  statusFilter: true,
  bulkDelete: true,
  rowActions: [INSTALL_ACTION],
  filterActionMenu: {
    label: 'Runtime updates',
    icon: 'published_with_changes',
    tooltip: 'Queue runtime product updates',
    actions: [],
  },
  listFilters: [
    {
      key: 'type',
      label: 'Type',
      type: 'select',
      options: TYPE_OPTIONS,
    },
    {
      key: 'os',
      label: 'Operating system',
      type: 'select',
      options: OS_OPTIONS,
    },
    {
      key: 'implementation',
      label: 'Implementation',
      type: 'select',
      options: IMPLEMENTATION_OPTIONS,
      translateOptions: true,
    },
    ...(platform
      ? [
          {
            key: 'alarm',
            label: 'Alarm',
            type: 'select' as const,
            options: ALARM_FILTER_OPTIONS,
            match: (row: ConfigurableCrudRecord) => !!row['alarmState'],
          },
        ]
      : []),
  ],
  fields: [
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: RECORD_STATUS_OPTIONS,
      tab: 'record',
      span: 1,
      required: true,
    },
    { key: 'name', label: 'Name', type: 'text', tab: 'record', span: 1, required: true },
    { key: 'hostname', label: 'Hostname', type: 'text', tab: 'record', span: 1 },
    {
      key: 'agentUUID',
      label: 'Agent UUID',
      type: 'text',
      tab: 'record',
      span: 1,
      placeholder: 'Optional for new enrollments; the installer creates the UUID.',
    },
    {
      key: 'resourceType',
      label: 'Resource Type',
      type: 'text',
      tab: 'routing',
      span: 1,
      placeholder: 'e.g. voip.pabx.server',
    },
    { key: 'resourceUUID', label: 'Resource UUID', type: 'text', tab: 'routing', span: 1 },
    {
      key: 'capabilitiesText',
      label: 'Capabilities',
      type: 'textarea',
      tab: 'routing',
      span: 4,
      rows: 4,
      placeholder: 'linux.status\nsecurity.nftables.manage\nsecurity.crowdsec.manage',
    },
  ],
  tabLabels: {
    routing: 'Assignment',
  },
  columns: [
    {
      id: 'connectionStatus',
      label: 'Status',
      field: 'connectionStatus',
      kind: 'status',
      options: STATUS_OPTIONS,
      chipClass: (value) => agentStatusClass(value),
    },
    ...(platform
      ? [
          {
            id: 'alarm',
            label: 'Alarm',
            field: 'alarmState',
            kind: 'status' as const,
            options: ALARM_OPTIONS,
            icon: () => 'storage',
            chipClass: (value: unknown) => (value === 'error' ? 'chip-failed' : 'chip-warning'),
            visibleWhen: (row: ConfigurableCrudRecord) => !!row['alarmState'],
          },
        ]
      : []),
    {
      id: 'name',
      label: 'Name',
      field: 'name',
      uuidField: 'uuid',
      kind: 'identity',
      copyable: true,
    },
    { id: 'type', label: 'Type', field: 'type' },
    {
      id: 'implementation',
      label: 'Implementation',
      field: 'implementation',
      kind: 'status',
      options: IMPLEMENTATION_OPTIONS,
      chipClass: (value) => (value === 'rust' ? 'chip-info' : 'chip-success'),
    },
    {
      id: 'resource',
      label: 'Resource',
      field: 'resourceLabel',
      uuidField: 'resourceType',
      kind: 'related',
    },
    { id: 'hostname', label: 'Host', field: 'hostname' },
    {
      id: 'os',
      label: 'Operating system',
      field: 'osText',
      translateValue: true,
      detail: (row, translate) => {
        const details = [row['osVersion'], row['arch']].filter(Boolean).join(' · ');
        return details ? translate('agents.os.details') + `: ${details}` : '';
      },
    },
    { id: 'agentVersion', label: 'Agent', field: 'agentVersionText' },
    { id: 'uptime', label: 'Uptime', field: 'uptimeText' },
    { id: 'heartbeat', label: 'Heartbeat', field: 'lastHeartbeatAt', kind: 'datetime' },
  ],
  pageSizeOptions: [5, 10, 25, 100],
});

@Component({
  selector: 'app-monitoring-agents',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class MonitoringAgentsPage extends ConfigurableCrudPageBase<MonitoringAgent> {
  private readonly auth = inject(AuthService);
  private readonly inbox = inject(NotificationInboxService);
  private readonly commandDialogDestroyRef = inject(DestroyRef);

  readonly generatedToken = signal('');
  readonly runtimeProducts = signal<RuntimeProductFleet[]>([]);
  readonly updatingIds = signal(new Set<string>());
  readonly updatingProducts = signal(new Set<string>());
  /** Per-app inventory of the mnscloud-webapps hosts (platform scope only). */
  readonly webapps = signal<WebappInventoryRow[]>([]);
  readonly updatingWebapps = signal(new Set<string>());

  /** The webapps inventory is a platform view: only the /system route asks for it. */
  private readonly platformScope = injectPlatformScope();
  /** Action rights (update platform runtimes) follow the permission; the scope follows the route. */
  private readonly isMaster = computed(() =>
    (this.auth.user()?.permissions ?? []).includes('platform.master.access'),
  );
  private readonly canUpdateTenantAgent = computed(
    () => this.isMaster() || this.hasPermission('tenant.monitoring.agents.update'),
  );

  constructor() {
    super(agentsConfig(injectPlatformScope()));
  }

  override listSummary(): readonly ConfigurableCrudListSummaryItem[] {
    const alarmed = this.rows().filter((row) => !!row.alarmState).length;
    if (!alarmed) return [];
    return [
      {
        key: 'alarm',
        label: 'with alarm',
        value: alarmed,
        chipClass: 'chip-warning',
        tooltip: 'Agents with an active alarm are listed first.',
      },
    ];
  }

  override statusChipTooltip(row: MonitoringAgent, column: ConfigurableCrudColumn): string {
    if (column.id === 'alarm') return row.alarmText ?? '';
    return super.statusChipTooltip(row, column);
  }

  private hasPermission(required: string): boolean {
    const normalizedRequired = required.toLowerCase();
    return (this.auth.user()?.permissions ?? []).some((permission) => {
      const normalizedPermission = String(permission ?? '').toLowerCase();
      if (normalizedPermission === normalizedRequired) return true;
      if (normalizedPermission === 'tenant.*' && normalizedRequired.startsWith('tenant.')) {
        return true;
      }
      if (!normalizedPermission.includes('*')) return false;
      const pattern = `^${normalizedPermission
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')}$`;
      return new RegExp(pattern).test(normalizedRequired);
    });
  }

  override filterActionMenu(): ConfigurableCrudFilterActionMenu | null {
    return {
      label: 'Runtime updates',
      icon: 'published_with_changes',
      tooltip: 'Queue runtime product updates',
      actions: [
        ...this.runtimeProducts()
          // Web clients are listed once, as webapps apps below (with their sync health).
          .filter((product) => !this.webappForProduct(product.product))
          .filter((product) => this.canUpdateRuntimeProduct(product))
          .map((product) => ({
            key: `runtime:${product.product}`,
            label: `${product.label} ${product.latestVersion ?? product.targetRef ?? ''}`.trim(),
            icon: 'published_with_changes',
            tooltip: this.runtimeProductReason(product),
          })),
        ...this.webappApps()
          .filter((app) => this.webappNeedsAction(app))
          .map((app) => ({
            key: `webapp:${app}`,
            label: this.webappLabel(app),
            icon: this.webappRows(app).some((row) => row.updateStatus === 'failed')
              ? 'error'
              : 'web',
            tooltip: this.webappTooltip(app),
          })),
      ],
    };
  }

  override rowActions(row: MonitoringAgent): readonly ConfigurableCrudRowAction[] {
    const actions = [INSTALL_ACTION, { key: 'monitor', label: 'Monitor', icon: 'show_chart' }];
    const target = this.agentUpdateTarget(row);
    return target ? [...actions, UPDATE_AGENT_ACTION] : actions;
  }

  override isFilterActionDisabled(action: ConfigurableCrudFilterAction): boolean {
    if (action.key.startsWith('webapp:')) {
      return this.updatingWebapps().has(action.key.slice('webapp:'.length));
    }
    if (!action.key.startsWith('runtime:')) return false;
    const product = this.runtimeProducts().find((item) => action.key === `runtime:${item.product}`);
    return !product || !this.canUpdateRuntimeProduct(product);
  }

  override async handleFilterAction(action: ConfigurableCrudFilterAction) {
    if (action.key.startsWith('webapp:')) {
      await this.queueWebappUpdate(action.key.slice('webapp:'.length));
      return;
    }
    if (!action.key.startsWith('runtime:')) return;
    const productName = action.key.slice('runtime:'.length);
    const product = this.runtimeProducts().find((item) => item.product === productName);
    if (product) await this.queueRuntimeProductUpdate(product);
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: MonitoringAgent) {
    if (action.key === 'monitor') {
      await openAgentTelemetry(this.dialog, {
        uuid: row.uuid,
        name: row.name ?? row.hostname ?? row.uuid,
        osFamily: row.osFamily ?? null,
      });
      return;
    }

    if (action.key === 'install') {
      await this.generateInstallCommand(row);
      return;
    }
    if (action.key === 'update-agent') {
      const target = this.agentUpdateTarget(row);
      if (target) await this.queueRuntimeUpdate(row, target);
    }
  }

  override async deleteSelectedItems(): Promise<void> {
    const ids = [...this.selectedUUIDs()];
    if (!ids.length) return;
    const confirmed = await this.confirmAction(
      'Confirm delete',
      `Delete ${ids.length} selected agent(s)?`,
      'Delete',
    );
    if (!confirmed) return;
    this.mutating.set(true);
    try {
      const response = await this.api.delete<{ data?: { failed?: { uuid?: string }[] } }>(
        'monitoring/agents/bulk',
        { ids },
      );
      const failedIds = (response.data?.failed ?? []).map((item) => item.uuid).filter(Boolean);
      this.selectedUUIDs.set(new Set(failedIds as string[]));
      if (failedIds.length) {
        this.snack.warning(
          `${ids.length - failedIds.length} ${this.transloco.translate('agent(s) deleted;')} ${failedIds.length} ${this.transloco.translate('failed.')}`,
        );
      } else {
        this.snack.success(this.transloco.translate('Selected agents deleted.'));
      }
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || 'Failed to delete selected agents.');
    } finally {
      this.mutating.set(false);
    }
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
  ): Promise<MonitoringAgent[]> {
    const [agentsResult, runtimeProductsResult, webappsResult, alarmsResult] =
      await Promise.allSettled([
        this.api.get<{ data?: { items?: MonitoringAgent[] } }>(
          `monitoring/agents${this.queryString(filters)}`,
        ),
        this.api.get<{ data?: RuntimeProductFleet[] }>('monitoring/agents/runtime-products'),
        this.platformScope
          ? this.api.get<{ data?: { items?: WebappInventoryRow[] } }>(
              'monitoring/agents/runtime-products/mnscloud-webapps/apps',
            )
          : Promise.resolve({ data: { items: [] as WebappInventoryRow[] } }),
        // Bell alarms (disk) point at this platform page only; tenants never receive them.
        this.platformScope
          ? this.inbox.page(ALARM_NOTIFICATION_LIMIT, 0, false)
          : Promise.resolve({ items: [] as InboxNotification[], total: 0 }),
      ]);

    // Optional inventory: older APIs do not expose it, so a failure only hides the webapp entries.
    this.webapps.set(
      webappsResult.status === 'fulfilled' ? (webappsResult.value.data?.items ?? []) : [],
    );

    if (runtimeProductsResult.status === 'fulfilled') {
      this.runtimeProducts.set(runtimeProductsResult.value.data ?? []);
    } else {
      this.snack.error(
        this.errorMessage(runtimeProductsResult.reason) || 'Failed to load runtime products.',
      );
    }

    if (agentsResult.status === 'rejected') throw agentsResult.reason;
    // Optional: without the notifications the list only loses the alarm marks.
    const alarms = agentAlarmsByName(
      alarmsResult.status === 'fulfilled' ? alarmsResult.value.items : [],
      PLATFORM_AGENTS_ROUTE,
      (item) => notificationTitle(item, (key, params) => this.transloco.translate(key, params)),
    );
    const rows = (agentsResult.value.data?.items ?? []).map((row) =>
      this.decorateAgent(row, alarms),
    );
    // Agents in alarm first (stable): the row the menu badge points at is on the first page.
    return [...rows.filter((row) => row.alarmState), ...rows.filter((row) => !row.alarmState)];
  }

  protected override formValuesFromRecord(row: MonitoringAgent): ConfigurableCrudRecord {
    return {
      agentUUID: row.uuid,
      name: row.name ?? '',
      hostname: row.hostname ?? '',
      status: row.status === 0 ? 0 : 1,
      capabilitiesText: this.capabilitiesText(row),
      resourceType: row.resourceType ?? '',
      resourceUUID: row.resourceUUID ?? '',
    };
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      agentUUID: String(payload['agentUUID'] ?? '').trim() || null,
      name: String(payload['name'] ?? '').trim(),
      hostname: String(payload['hostname'] ?? '').trim() || null,
      status: Number(payload['status'] ?? 1),
      capabilities: this.parseCapabilities(String(payload['capabilitiesText'] ?? '')),
      resourceType: String(payload['resourceType'] ?? '').trim() || null,
      resourceUUID: String(payload['resourceUUID'] ?? '').trim() || null,
    };
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!String(payload['name'] ?? '').trim()) return this.rejectField('name', 'Name is required.');
    return true;
  }

  protected override async afterSave(context: ConfigurableCrudSaveContext<MonitoringAgent>) {
    if (context.mode === 'create') {
      const response = context.response as { data?: { enrollmentToken?: string } };
      this.generatedToken.set(response.data?.enrollmentToken ?? '');
      this.snack.success(
        this.transloco.translate('Agent enrollment created. Copy the install command.'),
      );
      this.openTokenDialog();
    }
  }

  private async generateInstallCommand(row: MonitoringAgent) {
    const confirmed = await this.confirmAction(
      'Generate install command',
      `Generate a short-lived install command for agent ${row.name || row.uuid}? The runtime token will be issued directly to the server when the enrollment is consumed.`,
      'Generate command',
    );
    if (!confirmed) return;
    const response = await this.api.post<{ data?: { enrollmentToken?: string } }>(
      `monitoring/agents/${row.uuid}/enrollments`,
      {},
    );
    this.generatedToken.set(response.data?.enrollmentToken ?? '');
    this.openTokenDialog();
    this.snack.success(this.transloco.translate('Agent enrollment command generated.'));
  }

  private async queueRuntimeUpdate(row: MonitoringAgent, target: RuntimeUpdateTarget) {
    const targetRef =
      target.targetRef ||
      (target.latestVersion ? `v${target.latestVersion}` : 'the latest release');
    const confirmed = await this.confirmAction(
      `Update ${target.label}`,
      `Queue remote update for ${row.name || row.uuid} to ${targetRef}? The selected runtime will update by explicit release tag.`,
      'Queue update',
    );
    if (!confirmed) return;
    const key = this.updateKey(row, target);
    this.updatingIds.update((current) => new Set(current).add(key));
    try {
      await this.api.post(`monitoring/agents/${row.uuid}/update`, { product: target.product });
      this.snack.success(`${target.label} ${this.transloco.translate('update queued.')}`);
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || `Failed to queue ${target.label} update.`);
    } finally {
      this.updatingIds.update((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  private async queueRuntimeProductUpdate(product: RuntimeProductFleet) {
    const target = product.targetRef || product.latestVersion || 'the latest release';
    const confirmed = await this.confirmAction(
      `Update ${product.label}`,
      `Queue ${product.label} runtime update to ${target}? The API will update the next eligible online batch for this product.`,
      'Queue update',
    );
    if (!confirmed) return;
    this.updatingProducts.update((current) => new Set(current).add(product.product));
    try {
      const response = await this.api.post<{
        data?: {
          jobs?: unknown[];
          skipped?: unknown[];
          failed?: Array<{ message?: string } | unknown>;
          rollout?: { status?: string };
        };
      }>(`monitoring/agents/runtime-products/${product.product}/update`, {});
      const queued = response.data?.jobs?.length ?? 0;
      const skipped = response.data?.skipped?.length ?? 0;
      const failedItems = Array.isArray(response.data?.failed) ? response.data.failed : [];
      const failed = failedItems.length;
      const rolloutStatus = response.data?.rollout?.status?.trim() || null;
      const firstFailure = failedItems
        .map((item) =>
          item && typeof item === 'object' && 'message' in item
            ? String((item as { message?: unknown }).message ?? '').trim()
            : '',
        )
        .find((message) => Boolean(message));

      if (failed > 0 && queued === 0) {
        this.snack.error(
          firstFailure ||
            `${product.label} ${this.transloco.translate('rollout failed to queue.')}`,
        );
      } else if (failed > 0) {
        this.snack.error(
          firstFailure ||
            `${product.label} ${this.transloco.translate('rollout partially queued.')}`,
        );
      } else if (queued > 0) {
        this.snack.success(
          `${product.label} ${this.transloco.translate('rollout queued for')} ${queued} node(s).`,
        );
      } else if (skipped > 0) {
        this.snack.success(
          `${product.label} ${this.transloco.translate('rollout already has pending or current node(s).')}`,
        );
      } else if (rolloutStatus === 'failed' || rolloutStatus === 'partial') {
        this.snack.error(
          `${product.label} ${this.transloco.translate('rollout failed to queue.')}`,
        );
      } else {
        this.snack.success(
          `${product.label} ${this.transloco.translate('is already up to date.')}`,
        );
      }
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || `Failed to queue ${product.label} rollout.`);
    } finally {
      this.updatingProducts.update((current) => {
        const next = new Set(current);
        next.delete(product.product);
        return next;
      });
    }
  }

  private openTokenDialog() {
    const token = this.generatedToken();
    if (!token) return;
    const binding = openCrudComponentDialog(
      this.dialog,
      AgentInstallInstructionsDialogComponent,
      'crud-form-dialog',
      {
        data: {
          token,
          apiBase: window.location.origin,
          fallbackCommand: (implementation) => this.tokenCommand(token, implementation),
        } satisfies AgentInstallDialogData,
      },
    );
    const unregisterDestroy = this.commandDialogDestroyRef.onDestroy(() => binding.ref.close());
    void firstValueFrom(binding.ref.afterClosed()).finally(() => {
      unregisterDestroy();
      binding.stop();
      this.generatedToken.set('');
    });
  }

  private decorateAgent(row: MonitoringAgent, alarms: Map<string, AgentAlarm>): MonitoringAgent {
    const alarm = alarms.get(agentAlarmKey(row.name)) ?? alarms.get(agentAlarmKey(row.hostname));
    return {
      ...row,
      alarmState: alarm?.severity ?? null,
      alarmText: alarm?.text ?? null,
      connectionStatus: row.connectionStatus || 'offline',
      resourceLabel: row.resourceLabel || row.resourceUUID || '-',
      osText: this.osText(row),
      agentVersionText: this.agentVersionText(row),
      uptimeText: this.formatUptime(row.uptimeSeconds),
    };
  }

  private queryString(filters: ConfigurableCrudFilters | ConfigurableCrudListParams) {
    const params = new URLSearchParams();
    params.set('limit', '1000');
    if (filters.search) params.set('search', filters.search);
    if (filters.status) params.set('status', String(filters.status));
    const type = filters.extra?.['type'];
    if (type) params.set('type', String(type));
    const os = filters.extra?.['os'];
    if (os) params.set('os', String(os));
    const implementation = filters.extra?.['implementation'];
    if (implementation) params.set('implementation', String(implementation));
    const query = params.toString();
    return query ? `?${query}` : '';
  }

  private agentUpdateTarget(row: MonitoringAgent) {
    const target = (row.runtimeUpdates ?? []).find((item) => item.product === 'mnscloud-agent');
    return target && this.canUpdateTarget(row, target) ? target : null;
  }

  private canUpdateTarget(row: MonitoringAgent, target: RuntimeUpdateTarget) {
    const hasRole =
      target.product === 'mnscloud-agent' ? this.canUpdateTenantAgent() : this.isMaster();
    return (
      hasRole &&
      row.connectionStatus === 'online' &&
      row.remoteUpdateSupported === true &&
      target.available === true &&
      target.hasCapability === true &&
      this.isRuntimeTargetNewer(target)
    );
  }

  private webappApps(): string[] {
    return [...new Set(this.webapps().map((row) => row.app))].sort((a, b) => a.localeCompare(b));
  }

  /** Like runtime products, an app is offered only while a host is not current (or it is updating). */
  private webappNeedsAction(app: string): boolean {
    return (
      this.updatingWebapps().has(app) ||
      this.webappRows(app).some((row) => row.updateStatus !== 'current')
    );
  }

  private webappRows(app: string): WebappInventoryRow[] {
    return this.webapps().filter((row) => row.app === app);
  }

  private webappLabel(app: string): string {
    const rows = this.webappRows(app);
    const versions = [...new Set(rows.map((row) => row.installedVersion || '-'))].join(', ');
    const status = rows.some((row) => row.updateStatus === 'failed')
      ? 'failed'
      : rows.some((row) => row.updateStatus === 'outdated')
        ? 'outdated'
        : rows.every((row) => row.updateStatus === 'current')
          ? 'current'
          : 'unknown';
    return `Webapp ${app} ${versions} (${this.transloco.translate(status)})`;
  }

  private webappTooltip(app: string): string {
    return this.webappRows(app)
      .map((row) => {
        const host = row.agentName || row.agentUUID;
        const resolved = row.resolvedRef ? ` → ${row.resolvedRef}` : '';
        const error = row.lastError ? `: ${row.lastError}` : '';
        return `${host}: ${row.installedVersion || '-'}${resolved} [${row.lastSyncStatus || 'unknown'}]${error}`;
      })
      .join(' · ');
  }

  /** Web client products (PhoneWeb, Pulse, customer portal, website) are webapps apps. */
  private webappForProduct(product: string): string | null {
    const app = product.startsWith('mnscloud-') ? product.slice('mnscloud-'.length) : '';
    return app && this.webapps().some((row) => row.app === app) ? app : null;
  }

  /** Registry (DEV-validated or promoted) release of the app's product, when it has one. */
  private webappReleaseRef(app: string): string | null {
    const version = this.runtimeProducts().find(
      (item) => item.product === `mnscloud-${app}`,
    )?.latestVersion;
    return version ? `v${version}` : null;
  }

  private async queueWebappUpdate(app: string) {
    const appRef = this.webappReleaseRef(app);
    const confirmed = await this.confirmAction(
      `Update webapp ${app}`,
      `Queue an update of ${app} on every webapps host${appRef ? ` to ${appRef}` : ''}? Only this app is reinstalled; the webapps runtime keeps its version.`,
      'Queue update',
    );
    if (!confirmed) return;
    this.updatingWebapps.update((current) => new Set(current).add(app));
    try {
      const response = await this.api.post<{
        data?: { jobs?: unknown[]; failed?: Array<{ message?: string }> };
      }>(
        `monitoring/agents/runtime-products/mnscloud-webapps/apps/${app}/update`,
        appRef ? { appRef } : {},
      );
      const failed = response.data?.failed ?? [];
      if (failed.length && !(response.data?.jobs ?? []).length) {
        this.snack.error(failed[0]?.message || `Failed to queue ${app} update.`);
      } else {
        this.snack.success(`${app} ${this.transloco.translate('update queued.')}`);
      }
      this.refreshList();
    } catch (error) {
      this.snack.error(this.errorMessage(error) || `Failed to queue ${app} update.`);
    } finally {
      this.updatingWebapps.update((current) => {
        const next = new Set(current);
        next.delete(app);
        return next;
      });
    }
  }

  private canUpdateRuntimeProduct(product: RuntimeProductFleet) {
    return (
      product.canRequest === true &&
      product.availableCount > 0 &&
      !this.runtimeProductBusy(product) &&
      Boolean(product.latestVersion || product.targetRef) &&
      !this.updatingProducts().has(product.product)
    );
  }

  private runtimeProductBusy(product: RuntimeProductFleet) {
    return (
      (product.pendingCount ?? 0) > 0 ||
      (product.runningCount ?? 0) > 0 ||
      product.rolloutStatus === 'updating'
    );
  }

  private runtimeProductReason(product: RuntimeProductFleet) {
    if (this.runtimeProductBusy(product)) return 'Rollout job is already pending or running.';
    if ((product.failedCount ?? 0) > 0 || product.rolloutStatus === 'failed') {
      return 'Review the failed runtime update job before retrying.';
    }
    if (product.nodeCount <= 0) return 'No Agent has reported this runtime product as installed.';
    if (product.availableCount > 0)
      return 'Update available for nodes with the required capability.';
    return 'All reporting nodes are on the latest release.';
  }

  private isRuntimeTargetNewer(target: RuntimeUpdateTarget) {
    const installedVersion = target.installedVersion?.trim();
    const latestVersion = target.latestVersion?.trim();
    if (!installedVersion || !latestVersion) return true;
    const versionDiff = this.compareSemver(latestVersion, installedVersion);
    if (versionDiff !== 0) return versionDiff > 0;
    const latestBuildRef = target.latestBuildRef?.trim();
    const installedBuildRef = target.installedBuildRef?.trim();
    return Boolean(latestBuildRef && latestBuildRef !== installedBuildRef);
  }

  private compareSemver(left: string, right: string) {
    const leftParts = left.replace(/^v/i, '').split(/[+-]/)[0].split('.').map(Number);
    const rightParts = right.replace(/^v/i, '').split(/[+-]/)[0].split('.').map(Number);
    for (let index = 0; index < 3; index += 1) {
      const diff = (leftParts[index] || 0) - (rightParts[index] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }

  private updateKey(row: MonitoringAgent, target: RuntimeUpdateTarget) {
    return `${row.uuid}:${target.product}`;
  }

  private agentVersionText(row: MonitoringAgent) {
    const version = row.version || '-';
    const build = row.buildRef ? `Build ${row.buildRef.slice(0, 12)}` : 'Build -';
    const latest = row.latestVersion ? `Latest ${row.latestVersion}` : 'Latest -';
    const details =
      row.implementation === 'rust'
        ? [
            row.hardening ? this.transloco.translate(`agents.hardening.${row.hardening}`) : '',
            row.libc,
            row.kernel,
            row.draining ? this.transloco.translate('agents.draining') : '',
            row.shadowOfUUID ? this.transloco.translate('agents.shadow') : '',
          ].filter(Boolean)
        : [];
    return [version, build, latest, ...details].join(' · ');
  }

  private formatUptime(value: unknown) {
    const seconds = Number(value ?? 0);
    if (!Number.isFinite(seconds) || seconds <= 0) return '-';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  }

  private capabilitiesText(row: MonitoringAgent) {
    return String(row.capabilities ?? row.type ?? 'linux.status')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .join('\n');
  }

  private osText(row: MonitoringAgent) {
    return row.osFamily === 'linux'
      ? 'agents.os.linux'
      : row.osFamily === 'windows'
        ? 'agents.os.windows'
        : row.osFamily === 'macos'
          ? 'agents.os.macos'
          : row.osFamily === 'other'
            ? 'agents.os.other'
            : 'agents.os.unknown';
  }

  private parseCapabilities(value: string) {
    return [
      ...new Set(
        value
          .split(/[,\n]/)
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
  }

  /** One command for Linux and macOS (V10a): the installer is chosen by `uname -s`. */
  private tokenCommand(token: string, implementation: InstallImplementation = 'deno') {
    if (implementation === 'rust') {
      return `curl -fsSL ${this.shellQuote(`${window.location.origin}/api/v1/agent/rust/install.sh`)} | sudo MNSCLOUD_API_BASE=${this.shellQuote(window.location.origin)} MNSCLOUD_ENROLLMENT_TOKEN=${this.shellQuote(token)} sh`;
    }
    const options = `--api-base ${this.shellQuote(window.location.origin)} --enrollment-token ${this.shellQuote(token)}`;
    const scripts = '/opt/mnscloud/mnscloud-agent/scripts';
    // The clone below runs before install-agent.sh, so a host without git gets it here (Linux
    // only: on macOS git comes with the Command Line Tools, which the macOS installer checks).
    const ensureGit =
      '{ command -v git >/dev/null 2>&1 || [ "$(uname -s)" = Darwin ] || ' +
      '{ if command -v apt-get >/dev/null 2>&1; then sudo apt-get update -y && ' +
      'sudo apt-get -o DPkg::Lock::Timeout=600 install -y --no-install-recommends git ca-certificates; ' +
      'elif command -v dnf >/dev/null 2>&1; then sudo dnf -y install git ca-certificates; ' +
      'elif command -v yum >/dev/null 2>&1; then sudo yum -y install git ca-certificates; ' +
      'else echo "git not found and no apt-get/dnf/yum to install it" >&2; false; fi; }; }';
    return [
      ensureGit,
      'sudo install -d -m 0755 /opt/mnscloud',
      'cd /opt/mnscloud',
      // An existing checkout may be detached at a release tag (update-agent.sh), where `git pull`
      // fails; fetch and detach at origin/main instead. `cd` keeps it working with git < 1.8.5.
      'if [ -d mnscloud-agent/.git ]; then ( cd mnscloud-agent && sudo git fetch --tags --prune origin && sudo git checkout -q -f --detach origin/main ); else sudo git clone https://github.com/manaoscloud/mnscloud-agent.git; fi',
      `if [ "$(uname -s)" = Darwin ]; then sudo bash ${scripts}/install-agent-macos.sh ${options}; ` +
        `else sudo bash ${scripts}/install-agent.sh ${options} && sudo systemctl status mnscloud-agent --no-pager -l; fi`,
    ].join(' && ');
  }

  private shellQuote(value: string) {
    return `'${value.replace(/'/g, `'\\''`)}'`;
  }
}

type InstallOs = 'linux' | 'macos' | 'windows';
type InstallImplementation = 'deno' | 'rust';
type InstallCommand = { id: string; label: string; shell: string; command: string };
type MassDeployment = {
  msiUrl: string;
  sha256SumsUrl: string;
  signerThumbprints: string[];
  msiexecCommand: string;
  properties: Array<{ name: string; required: boolean; description: string }>;
  notes: string[];
};
type InstallInstructions = {
  os: InstallOs;
  version: string;
  tokenPlaceholder: string;
  commands: InstallCommand[];
  massDeployment?: MassDeployment;
};
type AgentInstallDialogData = {
  token: string;
  apiBase: string;
  fallbackCommand: (implementation: InstallImplementation) => string;
};

@Component({
  selector: 'mns-agent-install-instructions-dialog',
  standalone: true,
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog agent-install-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'Agent install command' | transloco }}</h2>
          <p>
            {{ 'Run this command on the server that should be enrolled as an Agent.' | transloco }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>
      <mat-dialog-content class="dialog-content">
        <section class="install-command-section">
          <h3>{{ 'Operating system' | transloco }}</h3>
          <mat-button-toggle-group [value]="selectedOs()" (change)="selectOs($event.value)">
            <mat-button-toggle value="linux">{{ 'agents.os.linux' | transloco }}</mat-button-toggle>
            <mat-button-toggle value="macos">{{ 'agents.os.macos' | transloco }}</mat-button-toggle>
            <mat-button-toggle value="windows">{{
              'agents.os.windows' | transloco
            }}</mat-button-toggle>
          </mat-button-toggle-group>
        </section>
        @if (selectedOs() === 'linux') {
          <section class="install-command-section">
            <h3>{{ 'Agent' | transloco }}</h3>
            <mat-button-toggle-group
              [value]="selectedImplementation()"
              (change)="selectImplementation($event.value)"
            >
              <mat-button-toggle value="deno">{{
                'agents.implementation.deno' | transloco
              }}</mat-button-toggle>
              <mat-button-toggle value="rust">{{
                'agents.implementation.rust' | transloco
              }}</mat-button-toggle>
            </mat-button-toggle-group>
            @if (selectedImplementation() === 'rust') {
              <p>{{ 'agents.install.rustHelper' | transloco }}</p>
            }
          </section>
        }
        <section class="install-command-section">
          <h3>{{ 'Security' | transloco }}</h3>
          <p class="token-warning">
            {{
              'This enrollment token is short-lived and shown only once. The runtime Agent token is issued directly to the server and is never displayed in the browser.'
                | transloco
            }}
          </p>
          <div class="agent-token-row">
            <code data-report-mask>{{ data.token }}</code>
            <button
              mat-stroked-button
              type="button"
              [cdkCopyToClipboard]="data.token"
              (cdkCopyToClipboardCopied)="notifyCopied($event)"
            >
              <mat-icon>content_copy</mat-icon>{{ 'Copy token' | transloco }}
            </button>
          </div>
        </section>
        @if (loading()) {
          <p>{{ 'Loading install instructions…' | transloco }}</p>
        } @else if (error()) {
          <p class="token-warning">{{ error() | transloco }}</p>
        }
        @if (selectedOs() === 'windows') {
          <p class="token-warning">
            {{ 'Run in Windows PowerShell as Administrator' | transloco }}
          </p>
        }
        @for (command of commands(); track command.id) {
          <section class="install-command-section">
            <div class="install-command-part-header">
              <h3>{{ commandLabel(command) | transloco }}</h3>
              <button
                mat-stroked-button
                type="button"
                [cdkCopyToClipboard]="commandText(command.command)"
                (cdkCopyToClipboardCopied)="notifyCopied($event)"
              >
                <mat-icon>content_copy</mat-icon>{{ 'Copy' | transloco }}
              </button>
            </div>
            <pre
              class="agent-command"
              data-report-mask
            ><code>{{ commandText(command.command) }}</code></pre>
          </section>
        }
        @if (massDeployment(); as mass) {
          <details class="agent-mass-deployment">
            <summary>{{ 'Mass deployment (GPO / Intune)' | transloco }}</summary>
            <dl class="install-command-details">
              <div class="install-command-detail">
                <dt>{{ 'MSI URL' | transloco }}</dt>
                <dd class="monospace">{{ mass.msiUrl }}</dd>
              </div>
              <div class="install-command-detail">
                <dt>{{ 'SHA256SUMS URL' | transloco }}</dt>
                <dd class="monospace">{{ mass.sha256SumsUrl }}</dd>
              </div>
              <div class="install-command-detail">
                <dt>{{ 'Pinned signer thumbprints' | transloco }}</dt>
                <dd class="monospace">{{ mass.signerThumbprints.join(', ') }}</dd>
              </div>
            </dl>
            <div class="install-command-part-header">
              <h3>{{ 'msiexec command' | transloco }}</h3>
              <button
                mat-stroked-button
                type="button"
                [cdkCopyToClipboard]="commandText(mass.msiexecCommand)"
                (cdkCopyToClipboardCopied)="notifyCopied($event)"
              >
                <mat-icon>content_copy</mat-icon>{{ 'Copy' | transloco }}
              </button>
            </div>
            <pre
              class="agent-command"
              data-report-mask
            ><code>{{ commandText(mass.msiexecCommand) }}</code></pre>
            <h3>{{ 'MSI properties' | transloco }}</h3>
            <dl class="install-command-details">
              @for (property of mass.properties; track property.name) {
                <div class="install-command-detail">
                  <dt>{{ property.name }}{{ property.required ? ' *' : '' }}</dt>
                  <dd>{{ propertyDescription(property) | transloco }}</dd>
                </div>
              }
            </dl>
            <h3>{{ 'Notes' | transloco }}</h3>
            @for (note of mass.notes; track note; let index = $index) {
              <p>{{ noteText(note, index) | transloco }}</p>
            }
          </details>
        }
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions"
        ><div class="secondary-actions">
          <button mat-stroked-button type="button" mat-dialog-close>
            {{ 'Close' | transloco }}
          </button>
        </div></mat-dialog-actions
      >
    </div>
  `,
})
export class AgentInstallInstructionsDialogComponent {
  readonly data = inject<AgentInstallDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  readonly selectedOs = signal<InstallOs>('linux');
  readonly selectedImplementation = signal<InstallImplementation>('deno');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly instructions = signal<InstallInstructions | null>(null);
  private readonly cache = new Map<string, InstallInstructions>();
  private requestNumber = 0;
  private readonly transloco = inject(TranslocoService);

  constructor() {
    void this.load('linux', 'deno');
  }

  readonly commands = computed(() => {
    const instructions = this.instructions();
    if (instructions) return instructions.commands;
    if (this.loading() || !this.error() || this.selectedOs() === 'windows') return [];
    return [
      {
        id: 'fallback',
        label: 'agents.install.command.fallback',
        shell: 'bash',
        command: this.data.fallbackCommand(this.selectedImplementation()),
      },
    ];
  });

  readonly massDeployment = computed(() => this.instructions()?.massDeployment ?? null);

  selectOs(value: InstallOs): void {
    if (value !== 'linux') this.selectedImplementation.set('deno');
    if (value === this.selectedOs() && this.instructions()) return;
    this.selectedOs.set(value);
    this.instructions.set(null);
    this.error.set('');
    void this.load(value, this.selectedImplementation());
  }

  selectImplementation(value: InstallImplementation): void {
    if (value === this.selectedImplementation() && this.instructions()) return;
    this.selectedImplementation.set(value);
    this.instructions.set(null);
    this.error.set('');
    void this.load(this.selectedOs(), value);
  }

  commandText(command: string): string {
    return command.replaceAll(
      this.instructions()?.tokenPlaceholder ?? '__ENROLLMENT_TOKEN__',
      this.data.token,
    );
  }

  notifyCopied(copied: boolean): void {
    copied
      ? this.snack.success(this.transloco.translate('agents.install.copySuccess'))
      : this.snack.error(this.transloco.translate('agents.install.copyFailure'));
  }

  commandLabel(command: InstallCommand): string {
    const key = `agents.install.command.${command.id}`;
    return ['posix-installer', 'windows-msi', 'fallback'].includes(command.id)
      ? key
      : command.label;
  }

  propertyDescription(property: MassDeployment['properties'][number]): string {
    const key = `agents.install.property.${property.name}`;
    return ['APIBASE', 'ENROLLMENTTOKEN', 'INSTALLLABEL', 'PROXY', 'NOPROXY'].includes(
      property.name,
    )
      ? key
      : property.description;
  }

  noteText(note: string, index: number): string {
    return index < 3 ? `agents.install.note.${index + 1}` : note;
  }

  private async load(os: InstallOs, implementation: InstallImplementation): Promise<void> {
    const request = ++this.requestNumber;
    const cacheKey = `${os}:${implementation}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      if (request !== this.requestNumber) return;
      this.instructions.set(cached);
      this.error.set('');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await this.api.get<{ data?: InstallInstructions }>(
        `monitoring/agents/install-instructions?os=${encodeURIComponent(os)}&implementation=${encodeURIComponent(implementation)}&apiBase=${encodeURIComponent(this.data.apiBase)}`,
      );
      const instructions = response.data;
      if (!instructions) throw new Error('Install instructions were not returned.');
      if (request !== this.requestNumber) return;
      this.cache.set(cacheKey, instructions);
      this.instructions.set(instructions);
    } catch {
      if (request !== this.requestNumber) return;
      this.instructions.set(null);
      this.error.set('agents.install.loadFailure');
    } finally {
      if (request === this.requestNumber) this.loading.set(false);
    }
  }
}

function agentStatusClass(value: unknown): string {
  const normalized = String(value ?? '').toLowerCase();
  if (normalized === 'online') return 'chip-success';
  if (normalized === 'degraded') return 'chip-warning';
  return 'chip-skipped';
}
