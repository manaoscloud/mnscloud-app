import { Component, inject } from '@angular/core';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudFilterAction,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const KIND_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'metric', label: 'monitoring.alertRules.kinds.metric' },
  { value: 'agent_offline', label: 'monitoring.alertRules.kinds.agent_offline' },
  { value: 'service_stopped', label: 'monitoring.alertRules.kinds.service_stopped' },
];

const OPERATOR_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'gt', label: 'monitoring.alertRules.operators.gt' },
  { value: 'gte', label: 'monitoring.alertRules.operators.gte' },
  { value: 'lt', label: 'monitoring.alertRules.operators.lt' },
  { value: 'lte', label: 'monitoring.alertRules.operators.lte' },
];

const SEVERITY_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'info', label: 'monitoring.alertRules.severities.info' },
  { value: 'warning', label: 'monitoring.alertRules.severities.warning' },
  { value: 'critical', label: 'monitoring.alertRules.severities.critical' },
];

const OS_FAMILY_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'windows', label: 'agents.os.windows' },
  { value: 'linux', label: 'agents.os.linux' },
];

const ENABLED_FILTER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

function severityChipClass(value: unknown): string {
  switch (String(value ?? '').toLowerCase()) {
    case 'critical':
      return 'chip-failed';
    case 'warning':
      return 'chip-warning';
    case 'info':
      return 'chip-skipped';
    default:
      return 'chip-skipped';
  }
}

const isMetricKind = (values: ConfigurableCrudRecord): boolean => values['kind'] === 'metric';
const isServiceStoppedKind = (values: ConfigurableCrudRecord): boolean =>
  values['kind'] === 'service_stopped';

function cleanOptionalText(value: unknown): string | null {
  const normalized = String(value ?? '').trim();
  return normalized ? normalized : null;
}

const SEEDED_DEFAULT_NAMES: Readonly<Record<string, string>> = {
  'disk.usage.warning': 'Disk usage warning',
  'disk.usage.critical': 'Disk usage critical',
  'cpu.sustained': 'Sustained CPU',
  'memory.high': 'High memory',
  'service.stopped': 'Stopped service',
  'agent.offline': 'Agent offline',
};

function formatAlertDuration(rawSeconds: unknown, translate: (key: string) => string): string {
  const total = Math.max(0, Math.round(Number(rawSeconds ?? 0)));
  const sUnit = translate('monitoring.alertRules.units.seconds');
  const minUnit = translate('monitoring.alertRules.units.minutes');
  const hUnit = translate('monitoring.alertRules.units.hours');
  if (total < 60) {
    return `${total} ${sUnit}`;
  }
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hUnit}`);
  if (minutes > 0) parts.push(`${minutes} ${minUnit}`);
  if (seconds > 0) parts.push(`${seconds} ${sUnit}`);
  return parts.join(' ');
}

function alertRulesConfig(canUpdate: boolean): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'monitoring/alert-rules',
    uuidField: 'uuid',
    pageTitle: 'monitoring.alertRules.pageTitle',
    pageDescription: 'monitoring.alertRules.pageDescription',
    createTitle: 'monitoring.alertRules.createTitle',
    editTitle: 'monitoring.alertRules.editTitle',
    dialogDescription: 'monitoring.alertRules.dialogDescription',
    searchPlaceholder: 'monitoring.alertRules.searchPlaceholder',
    emptyLabel: 'monitoring.alertRules.emptyLabel',
    deleteTitle: 'monitoring.alertRules.deleteTitle',
    deleteMessage: 'monitoring.alertRules.deleteMessage',
    deleteSelectedTitle: 'monitoring.alertRules.deleteSelectedTitle',
    deleteSelectedMessage: 'monitoring.alertRules.deleteSelectedMessage',
    savedMessage: 'monitoring.alertRules.savedMessage',
    deletedMessage: 'monitoring.alertRules.deletedMessage',
    deleteFailedMessage: 'monitoring.alertRules.deleteFailedMessage',
    serverSidePagination: true,
    serverSideFiltering: true,
    bulkDelete: canUpdate,
    canCreate: canUpdate,
    canEdit: canUpdate,
    canDelete: canUpdate,
    statusMode: 'string',
    activeValue: 'true',
    inactiveValue: 'false',
    statusFilter: false,
    filterActions: canUpdate
      ? [
          {
            key: 'defaults',
            label: 'monitoring.alertRules.applyDefaults',
            icon: 'playlist_add',
            tooltip: 'monitoring.alertRules.applyDefaultsTooltip',
          },
        ]
      : [],
    initialValues: {
      enabled: 'true',
      name: '',
      kind: 'metric',
      metricKey: '',
      operator: 'gt',
      threshold: '',
      durationSeconds: 600,
      severity: 'warning',
      scopeAgentUUID: '',
      scopeOsFamily: '',
      scopeTag: '',
      serviceName: '',
      dependsOnRuleUUID: '',
    },
    payload: (values) => {
      const kind = String(values['kind'] ?? 'metric');
      const metric = kind === 'metric';
      const serviceStopped = kind === 'service_stopped';
      const rawThreshold = values['threshold'];
      const threshold =
        metric && rawThreshold !== '' && rawThreshold !== null && rawThreshold !== undefined
          ? Number(rawThreshold)
          : null;
      return {
        name: String(values['name'] ?? '').trim(),
        kind,
        metricKey: metric ? cleanOptionalText(values['metricKey']) : null,
        operator: metric ? cleanOptionalText(values['operator']) : null,
        threshold,
        durationSeconds: Number(values['durationSeconds'] ?? 600),
        severity: String(values['severity'] ?? 'warning'),
        scopeAgentUUID: cleanOptionalText(values['scopeAgentUUID']),
        scopeOsFamily: cleanOptionalText(values['scopeOsFamily']),
        scopeTag: cleanOptionalText(values['scopeTag']),
        serviceName: serviceStopped ? cleanOptionalText(values['serviceName']) : null,
        dependsOnRuleUUID: cleanOptionalText(values['dependsOnRuleUUID']),
        enabled:
          values['enabled'] === true ||
          values['enabled'] === 1 ||
          values['enabled'] === 'true' ||
          values['enabled'] === '1',
      };
    },
    listFilters: [
      {
        key: 'kind',
        paramKey: 'kind',
        label: 'monitoring.alertRules.columns.kind',
        type: 'select',
        options: KIND_OPTIONS,
        translateOptions: true,
      },
      {
        key: 'enabled',
        paramKey: 'enabled',
        label: 'Status',
        type: 'select',
        options: ENABLED_FILTER_OPTIONS,
        translateOptions: true,
      },
    ],
    columns: [
      {
        id: 'name',
        label: 'Name',
        kind: 'identity',
        field: 'name',
        uuidField: 'uuid',
        value: (row, translate) => {
          const name = String(row['name'] ?? '');
          const defaultKey = String(row['defaultKey'] ?? '').trim();
          if (defaultKey && SEEDED_DEFAULT_NAMES[defaultKey] === name) {
            return translate(`monitoring.alertRules.defaults.${defaultKey}`);
          }
          return name;
        },
      },
      {
        id: 'kind',
        label: 'monitoring.alertRules.columns.kind',
        kind: 'text',
        field: 'kind',
        value: (row, translate) =>
          translate(`monitoring.alertRules.kinds.${String(row['kind'] ?? 'metric')}`),
      },
      {
        id: 'condition',
        label: 'monitoring.alertRules.columns.condition',
        kind: 'text',
        field: 'metricKey',
        value: (row, translate) => {
          const kind = String(row['kind'] ?? '');
          if (kind === 'metric') {
            const metric = String(row['metricKey'] ?? '');
            const op = translate(
              `monitoring.alertRules.operatorsShort.${String(row['operator'] ?? 'gt')}`,
            );
            const threshold = row['threshold'] ?? '';
            return `${metric} ${op} ${threshold}`.trim();
          }
          if (kind === 'service_stopped') {
            return row['serviceName']
              ? String(row['serviceName'])
              : translate('monitoring.alertRules.anyAutomaticService');
          }
          return translate('monitoring.alertRules.kinds.agent_offline');
        },
      },
      {
        id: 'durationSeconds',
        label: 'monitoring.alertRules.columns.duration',
        kind: 'text',
        field: 'durationSeconds',
        value: (row, translate) => formatAlertDuration(row['durationSeconds'], translate),
      },
      {
        id: 'severity',
        label: 'monitoring.alertRules.columns.severity',
        kind: 'status',
        field: 'severity',
        options: SEVERITY_OPTIONS,
        chipClass: (value) => severityChipClass(value),
      },
      {
        id: 'scope',
        label: 'monitoring.alertRules.columns.scope',
        kind: 'text',
        field: 'scopeAgentName',
        value: (row, translate) => {
          const parts = [
            row['scopeAgentName'] ? String(row['scopeAgentName']) : '',
            row['scopeOsFamily'] ? String(row['scopeOsFamily']) : '',
            row['scopeTag'] ? `#${String(row['scopeTag'])}` : '',
          ].filter(Boolean);
          return parts.length ? parts.join(' · ') : translate('monitoring.alertRules.allAgents');
        },
      },
      {
        id: 'firingCount',
        label: 'monitoring.alertRules.columns.firing',
        kind: 'status',
        field: 'firingCount',
        value: (row) => String(Number(row['firingCount'] ?? 0)),
        chipClass: (value) => (Number(value ?? 0) > 0 ? 'chip-warning' : 'chip-skipped'),
      },
      {
        id: 'origin',
        label: 'monitoring.alertRules.columns.origin',
        kind: 'status',
        field: 'defaultKey',
        value: (_row, translate) => translate('monitoring.alertRules.defaultBadge'),
        chipClass: () => 'chip-running',
        visibleWhen: (row) => !!row['defaultKey'],
      },
      { id: 'enabled', label: 'Status', kind: 'status', field: 'enabled', className: 'status-col' },
    ],
    fields: [
      {
        key: 'enabled',
        source: 'enabled',
        payloadKey: 'enabled',
        label: 'Status',
        type: 'status',
        span: 1,
        fromRecord: (value) =>
          value === false || value === 0 || value === 'false' || value === '0' ? 'false' : 'true',
      },
      {
        key: 'name',
        source: 'name',
        payloadKey: 'name',
        label: 'Name',
        required: true,
        maxLength: 150,
        span: 1,
      },
      {
        key: 'kind',
        source: 'kind',
        payloadKey: 'kind',
        label: 'monitoring.alertRules.fields.kind',
        type: 'select',
        options: KIND_OPTIONS,
        translateOptions: true,
        required: true,
        span: 1,
      },
      {
        key: 'severity',
        source: 'severity',
        payloadKey: 'severity',
        label: 'monitoring.alertRules.fields.severity',
        type: 'select',
        options: SEVERITY_OPTIONS,
        translateOptions: true,
        required: true,
        span: 1,
      },
      {
        key: 'durationSeconds',
        source: 'durationSeconds',
        payloadKey: 'durationSeconds',
        label: 'monitoring.alertRules.fields.durationSeconds',
        help: 'monitoring.alertRules.help.durationSeconds',
        type: 'number',
        required: true,
        positive: true,
        span: 1,
      },
      {
        key: 'metricKey',
        source: 'metricKey',
        payloadKey: 'metricKey',
        label: 'monitoring.alertRules.fields.metricKey',
        type: 'search-select',
        span: 1,
        requiredWhen: ({ values }) => isMetricKind(values),
        hiddenWhen: ({ values }) => !isMetricKind(values),
        remoteLookup: {
          endpoint: 'monitoring/alert-rules/metrics',
          uuidField: 'key',
          labelField: 'label',
          descriptionField: 'unit',
          searchEnabled: false,
        },
        quickCreate: false,
        quickCreateExemptReason: 'Metric definitions are a system catalog, not a tenant resource.',
      },
      {
        key: 'operator',
        source: 'operator',
        payloadKey: 'operator',
        label: 'monitoring.alertRules.fields.operator',
        type: 'select',
        options: OPERATOR_OPTIONS,
        translateOptions: true,
        span: 1,
        requiredWhen: ({ values }) => isMetricKind(values),
        hiddenWhen: ({ values }) => !isMetricKind(values),
      },
      {
        key: 'threshold',
        source: 'threshold',
        payloadKey: 'threshold',
        label: 'monitoring.alertRules.fields.threshold',
        type: 'number',
        span: 1,
        requiredWhen: ({ values }) => isMetricKind(values),
        hiddenWhen: ({ values }) => !isMetricKind(values),
      },
      {
        key: 'serviceName',
        source: 'serviceName',
        payloadKey: 'serviceName',
        label: 'monitoring.alertRules.fields.serviceName',
        help: 'monitoring.alertRules.help.serviceName',
        maxLength: 190,
        span: 1,
        hiddenWhen: ({ values }) => !isServiceStoppedKind(values),
      },
      {
        key: 'scopeAgentUUID',
        source: 'scopeAgentUUID',
        payloadKey: 'scopeAgentUUID',
        label: 'monitoring.alertRules.fields.scopeAgent',
        type: 'search-select',
        span: 1,
        remoteLookup: {
          endpoint: 'monitoring/agents',
          uuidField: 'uuid',
          labelField: 'name',
          selectedLabelField: 'scopeAgentName',
        },
        quickCreate: false,
        quickCreateExemptReason: 'Agents are enrolled via host installation.',
      },
      {
        key: 'scopeOsFamily',
        source: 'scopeOsFamily',
        payloadKey: 'scopeOsFamily',
        label: 'monitoring.alertRules.fields.scopeOsFamily',
        type: 'select',
        options: OS_FAMILY_OPTIONS,
        translateOptions: false,
        span: 1,
      },
      {
        key: 'scopeTag',
        source: 'scopeTag',
        payloadKey: 'scopeTag',
        label: 'monitoring.alertRules.fields.scopeTag',
        help: 'monitoring.alertRules.help.scopeTag',
        maxLength: 80,
        span: 1,
      },
      {
        key: 'dependsOnRuleUUID',
        source: 'dependsOnRuleUUID',
        payloadKey: 'dependsOnRuleUUID',
        label: 'monitoring.alertRules.fields.dependsOnRule',
        help: 'monitoring.alertRules.help.dependsOnRule',
        type: 'search-select',
        span: 1,
        remoteLookup: {
          endpoint: 'monitoring/alert-rules',
          uuidField: 'uuid',
          labelField: 'name',
          selectedLabelField: 'dependsOnRuleName',
        },
        quickCreate: false,
        quickCreateExemptReason: 'Parent alert rule is selected from existing rules.',
      },
    ],
  });
}

@Component({
  selector: 'mns-monitoring-alert-rules',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class MonitoringAlertRulesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const canUpdate = hasEffectivePermission(
      auth.user()?.permissions ?? [],
      'tenant.monitoring.alert-rules.update',
    );
    super(alertRulesConfig(canUpdate));
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const duration = Number(payload['durationSeconds']);
    if (!Number.isInteger(duration) || duration < 60 || duration > 86400) {
      return this.rejectField('durationSeconds', 'monitoring.alertRules.validation.durationRange');
    }
    return true;
  }

  override async handleFilterAction(action: ConfigurableCrudFilterAction): Promise<void> {
    if (action.key !== 'defaults') return;
    try {
      const response = await this.api.post<{ data?: { created?: number } }>(
        'monitoring/alert-rules/defaults',
        {},
      );
      this.snack.success(
        this.t('monitoring.alertRules.defaultsApplied', {
          count: Number(response?.data?.created ?? 0),
        }),
      );
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'monitoring.alertRules.defaultsFailed'));
    }
  }

  override async deleteSelectedItems(): Promise<void> {
    if (!this.bulkDeleteEnabled()) return;
    const uuids = [...this.selectedUUIDs()];
    if (!uuids.length) return;
    const message = this.config.deleteSelectedMessage.replace('{count}', String(uuids.length));
    const confirmed = await this.confirmAction(this.config.deleteSelectedTitle, message, 'Delete');
    if (!confirmed) return;

    this.mutating.set(true);
    try {
      await this.api.delete<{ data?: { deleted?: number } }>('monitoring/alert-rules/bulk', {
        uuids,
      });
      this.selectedUUIDs.set(new Set());
      this.snack.success(this.t(this.config.deletedMessage));
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || this.config.deleteFailedMessage));
    } finally {
      this.mutating.set(false);
    }
  }
}
