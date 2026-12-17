import { Component, afterNextRender, inject } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudBulkAction,
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudFilterAction,
  ConfigurableCrudListFilter,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { openCrudComponentDialog } from '../../shared/dialog/crud-dialog.util';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import {
  openDataViewerDialog,
  openDataViewerWhileLoading,
} from '../../shared/data-viewer-dialog/data-viewer-dialog';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  aiFailureKey,
  apiErrorText,
  aiLanguage,
  digestView,
  explanationView,
  exposureView,
  suggestionsView,
  triageView,
} from './cyber-ai';
import {
  findingPatchAction,
  patchRunsCollection,
  patchServerActions,
  patchSettingsEndpoint,
  patchSettingsFilterAction,
  patchSettingsForm,
  rebootOptions,
  runStateOptions,
  runStateTone,
  runView,
  windowLabel,
} from './cyber-patch';
import {
  CampaignTarget,
  campaignForm,
  campaignPreviewBody,
  campaignPreviewEndpoint,
  campaignSimulateEndpoint,
  campaignSimulationEndpoint,
  shouldPollSimulation,
  SIMULATION_POLL_INTERVAL_MS,
  simulationSummary,
  type SimulationResult,
  campaignView,
  campaignsCollection,
  fixEverywhereAction,
  fixSelectedAction,
  emergencyMenu,
  targetFromEmergencyKey,
  previewSummary,
} from './cyber-patch-campaign';
import { priorities, priorityTone } from './cyber-priority';
import {
  exposureFindingsCollection,
  exposureFindingView,
  exposureTargetActions,
  frequencyOptions,
  scanStatusOptions,
  scanStatusTone,
  targetFields,
  targetPayload,
  targetsEndpoint,
} from './cyber-exposure';
import {
  hardeningCheckView,
  postureColumns,
  postureEndpoint,
  postureServerActions,
} from './cyber-posture';
import {
  DEVICE_INITIAL_VALUES,
  deviceActions,
  deviceColumns,
  loadVendorOptions,
  deviceFields,
  deviceFindingsCollection,
  deviceFindingView,
  devicePayload,
  devicesEndpoint,
  platformDeviceFields,
} from './cyber-network';
import { cyberAlertDetails, cyberDecisionDetails } from './cyber-record-details';
import {
  localDateOnly,
  riskRuleForm,
  riskRuleReasonCodes,
  riskRulesConfig,
  riskRulePreviewBody,
  setRiskRulePreviewHandler,
  distroStateColumn,
  distroStateFilterOptions,
} from './risk-rules';
import {
  notAffectedSourceOptions,
  setVexStatementPreviewHandler,
  vexErrorKey,
  vexJustificationOptions,
  vexStatementForm,
  vexStatementPreviewBody,
  setVexStatementAuthContext,
  setVexStatementDetailHandler,
  vexScopeValue,
  vexStatementMutationsAllowed,
  vexStatementsConfig,
} from './vex-statements';
import {
  CyberVexBatchApproveResultDialogComponent,
  CyberVexImportDialogComponent,
  type VexBatchApproveResultItem,
} from './vex-import-dialog';

/** The page words AI failures itself (aiError), so the global raw HTTP toast stays off. */
const AI_CALL = { silent: true } as const;

type CyberSection =
  | 'servers'
  | 'decisions'
  | 'alerts'
  | 'lists'
  | 'security-events'
  | 'vulnerabilities'
  | 'inventory'
  | 'patches'
  | 'exposure'
  | 'hardening'
  | 'network'
  | 'risk-rules'
  | 'vex-statements';

const options = (values: string[]): ConfigurableCrudOption[] =>
  values.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }));

const alertStatuses = options(['open', 'acknowledged', 'resolved', 'ignored']);
const decisionStatuses = options(['active', 'expired', 'removed']);
const levels = options(['info', 'warning', 'error', 'critical']);
const decisionActions = options(['ban', 'allow', 'captcha', 'none']);
const origins = options(['crowdsec', 'manual', 'import', 'system']);
const listTypes = [
  { value: 'allowlist', label: 'Allowlist' },
  { value: 'blocklist', label: 'Blocklist' },
];
const listScopes = [
  { value: 'ip', label: 'IP' },
  { value: 'range', label: 'Range' },
  { value: 'country', label: 'Country' },
  { value: 'asn', label: 'ASN' },
];

const tone = (value: unknown) => {
  switch (String(value ?? '')) {
    case 'active':
    case 'protected':
    case 'healthy':
    case 'online':
    case 'completed':
    case 'done':
    case 'resolved':
      return 'chip-success';
    case 'queued':
    case 'pending':
    case 'acknowledged':
      return 'chip-queued';
    case 'running':
    case 'installing':
      return 'chip-running';
    case 'warning':
    case 'open':
      return 'chip-warning';
    case 'failed':
    case 'error':
    case 'critical':
    case 'offline':
    case 'ban':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
};

const coverageTone = (value: unknown): string => {
  switch (String(value ?? '')) {
    case 'supported':
      return 'chip-success';
    case 'partial':
      return 'chip-warning';
    case 'unsupported':
      return 'chip-failed';
    default:
      return 'chip-queued';
  }
};

const coverageLabelKey = (value: unknown): string => {
  switch (String(value ?? '')) {
    case 'supported':
      return 'cyberSecurity.inventory.coverageSupported';
    case 'partial':
      return 'cyberSecurity.inventory.coveragePartial';
    case 'unsupported':
      return 'cyberSecurity.inventory.coverageUnsupported';
    default:
      return 'cyberSecurity.inventory.coveragePending';
  }
};

export const coverageReasonKey = (reason: unknown, coverage: unknown): string => {
  switch (String(reason ?? '').trim()) {
    case 'fixes_and_states':
      return 'cyberSecurity.inventory.coverageReasonFixesAndStates';
    case 'fixes_only':
      return 'cyberSecurity.inventory.coverageReasonFixesOnly';
    case 'msrc':
      return 'cyberSecurity.inventory.coverageReasonMsrc';
    case 'no_adapter':
      return 'cyberSecurity.inventory.coverageReasonNoAdapter';
    case 'version_unsupported':
      return 'cyberSecurity.inventory.coverageReasonVersionUnsupported';
    default:
      return coverage === null || coverage === undefined || coverage === ''
        ? 'cyberSecurity.inventory.coverageReasonPending'
        : '';
  }
};

export const isWindowsOsPackage = (pkg: unknown): boolean =>
  String(pkg ?? '').trim() === 'windows-os';

export const findingPackageLabel = (pkg: unknown, t: (key: string) => string): string =>
  isWindowsOsPackage(pkg) ? t('cyberSecurity.vuln.windowsOsPackage') : String(pkg ?? '');

export const findingFixedVersionLabel = (finding: ConfigurableCrudRecord): string => {
  const fixed = String(finding['fixedVersion'] ?? '').trim();
  if (!isWindowsOsPackage(finding['package'])) return fixed;
  const remediation = (finding['remediation'] ?? null) as Record<string, unknown> | null;
  const advisory = String(remediation?.['advisory'] ?? finding['advisory'] ?? '').trim();
  if (fixed && advisory) return `${fixed} (${advisory})`;
  return fixed || advisory;
};

const readOnly = { canCreate: false, canEdit: false, canDelete: false } as const;

const jobRequest = (
  command: string,
  successMessage: string,
  extra: (row: ConfigurableCrudRecord) => Record<string, unknown> = () => ({}),
) => ({
  method: 'post' as const,
  endpoint: () => 'cyber-security/servers/jobs',
  body: (row: ConfigurableCrudRecord) => ({
    agentUUID: row['agentUUID'],
    command,
    payload: {},
    ...extra(row),
  }),
  successMessage,
});

// Assigning a profile is a one-shot form posted to the server profile endpoint.
function assignProfile(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'cyber-security/servers/profile',
    uuidField: 'agentUUID',
    pageTitle: 'Assign security profile',
    pageDescription: 'cyberSecurity.description.assignProfile',
    createTitle: 'Assign security profile',
    savedMessage: 'Security profile assigned.',
    ...readOnly,
    canCreate: true,
    initialValues: { profileUUID: row['profileUUID'] ?? '' },
    columns: [{ id: 'profile', label: 'Profile', field: 'profileUUID' }],
    fields: [
      {
        key: 'profileUUID',
        label: 'Profile',
        type: 'search-select',
        remoteLookup: {
          endpoint: 'cyber-security/profiles',
          uuidField: 'uuid',
          labelField: 'name',
        },
        quickCreate: false,
        quickCreateExemptReason:
          'Security profiles carry rules and services; create them on the Profiles page.',
      },
    ],
    payload: (values) => ({
      agentUUID: row['agentUUID'],
      profileUUID: values['profileUUID'] || null,
    }),
  });
}

// Tenant servers belong to a Cyber Security account; alerts and decisions follow their server's.
const CYBER_ACCOUNT_LOOKUP = {
  endpoint: 'cyber-security/accounts?status=1',
  uuidField: 'CyaUUID',
  labelField: 'CyaName',
};

const CYBER_ACCOUNT_FILTER: ConfigurableCrudListFilter = {
  key: 'cyberAccountUUID',
  label: 'cyberSecurity.account',
  paramKey: 'cyberAccountUUID',
  type: 'search-select',
  span: 1,
  remoteLookup: CYBER_ACCOUNT_LOOKUP,
};

const CYBER_ACCOUNT_COLUMN: ConfigurableCrudColumn = {
  id: 'cyberAccount',
  label: 'cyberSecurity.account',
  field: 'cyberAccountName',
};

/** Read-only server list keyed by Agent, shared by the inventory and patch pages. */
function agentServerList(
  endpoint: string,
  page: { pageTitle: string; pageDescription: string },
  action: ConfigurableCrudFilterAction,
) {
  return {
    ...readOnly,
    ...page,
    endpoint,
    uuidField: 'agentUUID',
    serverSidePagination: true,
    statusFilter: false,
    filterActions: [action],
  };
}

const agentServerColumns: ConfigurableCrudColumn[] = [
  { id: 'agent', label: 'Agent', field: 'agentName', uuidField: 'agentUUID', kind: 'identity' },
  { id: 'os', label: 'cyberSecurity.inventory.os', field: 'osName', translateValue: false },
];

function assignAccount(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'cyber-security/servers/account',
    uuidField: 'agentUUID',
    pageTitle: 'cyberSecurity.assignServerAccount',
    pageDescription: 'cyberSecurity.assignServerAccountDescription',
    createTitle: 'cyberSecurity.assignServerAccount',
    savedMessage: 'cyberSecurity.serverAccountAssigned',
    ...readOnly,
    canCreate: true,
    initialValues: { cyberAccountUUID: row['cyberAccountUUID'] ?? '' },
    columns: [{ id: 'account', label: 'cyberSecurity.account', field: 'cyberAccountUUID' }],
    fields: [
      {
        key: 'cyberAccountUUID',
        label: 'cyberSecurity.account',
        type: 'search-select',
        required: true,
        remoteLookup: CYBER_ACCOUNT_LOOKUP,
        quickCreate: false,
        quickCreateExemptReason:
          'Cyber Security accounts are created by account administrators in Customer accounts.',
        span: 1,
      },
    ],
    payload: (values) => ({
      agentUUID: row['agentUUID'],
      cyberAccountUUID: values['cyberAccountUUID'],
    }),
  });
}

/** Account filter, column and (for servers) assignment, only in the tenant area. */
function withCyberAccount(section: CyberSection, config: ConfigurableCrudConfig) {
  if (!['servers', 'alerts', 'decisions'].includes(section)) return config;
  const [first, ...rest] = config.columns;
  return {
    ...config,
    listFilters: [CYBER_ACCOUNT_FILTER, ...(config.listFilters ?? [])],
    columns: [first, CYBER_ACCOUNT_COLUMN, ...rest],
    rowActions:
      section === 'servers'
        ? [
            ...(config.rowActions ?? []),
            {
              key: 'assignAccount',
              label: 'cyberSecurity.assignServerAccount',
              icon: 'business',
              visible: (row: ConfigurableCrudRecord) => Boolean(row['agentUUID']),
              form: assignAccount,
            },
          ]
        : config.rowActions,
  };
}

/**
 * Platform pages (System area and delegated platform scope): the platform servers are Advanced
 * without a patch policy and their antivirus is never installed, updated or scanned from here
 * (decision D-2 of the 2026-11-17 platform scope assessment).
 */
const PLATFORM_HIDDEN_ACTIONS = new Set([
  'advancedEnable',
  'antivirusUpdate',
  'antivirusQuickScan',
  'antivirusFullScan',
  'antivirusInstall',
]);

/** Decision D-3: patching never reboots a platform server, so the policy form offers only "never". */
function neverReboot(form: ConfigurableCrudConfig): ConfigurableCrudConfig {
  return {
    ...form,
    initialValues: { ...form.initialValues, rebootPolicy: 'never' },
    fields: form.fields.map((field) =>
      field.key === 'rebootPolicy'
        ? { ...field, options: (field.options ?? []).filter((option) => option.value === 'never') }
        : field,
    ),
  };
}

function platformNetwork(config: ConfigurableCrudConfig): ConfigurableCrudConfig {
  return {
    ...config,
    fields: platformDeviceFields(config.fields),
    columns: [
      ...config.columns.slice(0, 1),
      { id: 'registry', label: 'cyberSecurity.network.registryDevice', field: 'networkDeviceName' },
      ...config.columns.slice(1),
    ],
    rowActions: (config.rowActions ?? []).map((action) => {
      const form = action.form;
      return form
        ? {
            ...action,
            form: (row: ConfigurableCrudRecord) => {
              const built = form(row);
              return { ...built, fields: platformDeviceFields(built.fields) };
            },
          }
        : action;
    }),
  };
}

const REFRESH_SOURCES_KEY = 'refreshSources';
const SOURCES_REFRESH_ENDPOINT = 'cyber-security/vulnerabilities/sources/refresh';

function platformConfig(section: CyberSection, config: ConfigurableCrudConfig) {
  if (section === 'network') return platformNetwork(config);
  if (section === 'patches') {
    return {
      ...config,
      filterActions: (config.filterActions ?? []).filter(
        (action) => action.key !== patchSettingsFilterAction.key,
      ),
      rowActions: (config.rowActions ?? [])
        .filter((action) => action.key !== 'patchGroup')
        .map((action) => {
          const form = action.form;
          return form
            ? { ...action, form: (row: ConfigurableCrudRecord) => neverReboot(form(row)) }
            : action;
        }),
    };
  }
  if (section === 'vulnerabilities') {
    return {
      ...config,
      filterActions: [
        ...(config.filterActions ?? []),
        {
          key: REFRESH_SOURCES_KEY,
          label: 'cyberSecurity.vuln.refreshSources',
          icon: 'sync',
          tooltip: 'cyberSecurity.vuln.refreshSourcesHelp',
        },
      ],
    };
  }
  if (section !== 'hardening') return config;
  return {
    ...config,
    rowActions: (config.rowActions ?? []).filter(
      (action) => !PLATFORM_HIDDEN_ACTIONS.has(action.key),
    ),
  };
}

// ----- Vulnerabilities and software inventory (vulnerability management V3) -----

const findingStatuses: ConfigurableCrudOption[] = [
  { value: 'open', label: 'cyberSecurity.vuln.status.open' },
  { value: 'not_affected', label: 'cyberSecurity.vuln.status.not_affected' },
  { value: 'fixed', label: 'cyberSecurity.vuln.status.fixed' },
  { value: 'accepted_risk', label: 'cyberSecurity.vuln.status.accepted_risk' },
  { value: 'false_positive', label: 'cyberSecurity.vuln.status.false_positive' },
];
const fixStates: ConfigurableCrudOption[] = [
  { value: 'fixed', label: 'cyberSecurity.vuln.fixState.fixed' },
  { value: 'no_fix', label: 'cyberSecurity.vuln.fixState.no_fix' },
];

const distroStateFilter: ConfigurableCrudListFilter = {
  key: 'distroState',
  label: 'cyberSecurity.vuln.distroState.label',
  type: 'select',
  options: distroStateFilterOptions,
  translateOptions: true,
};

const noFixStatusOptions: ConfigurableCrudOption[] = [
  { value: '', label: 'All' },
  { value: 'open', label: 'cyberSecurity.vuln.status.open' },
  { value: 'accepted_risk', label: 'cyberSecurity.vuln.status.accepted_risk' },
  { value: 'not_affected', label: 'cyberSecurity.vuln.status.not_affected' },
];

const findingNotAffectedTone = (value: unknown): string =>
  value === 'statement' ? 'chip-success' : value === 'distro' ? 'chip-skipped' : 'chip-neutral';

const findingApplicabilityVisible = (finding: ConfigurableCrudRecord): boolean =>
  finding['status'] === 'open' &&
  Boolean(finding['kev']) &&
  ['unimportant', 'negligible'].includes(String(finding['urgency'] ?? ''));

const findingVexAction = (): ConfigurableCrudRowAction[] => [
  {
    key: 'validateApplicability',
    label: 'cyberSecurity.vex.validateApplicability',
    icon: 'fact_check',
    tooltip: 'cyberSecurity.vex.validateApplicabilityHelp',
    visible: (finding) => vexStatementMutationsAllowed() && findingApplicabilityVisible(finding),
    form: (finding) =>
      vexStatementForm({
        code: finding['code'],
        osId: finding['osId'],
        osVersionId: finding['osVersionId'],
        package: finding['package'],
        installedVersion: finding['installedVersion'],
        cyberAccountUUID: finding['cyberAccountUUID'],
      }),
  },
  {
    key: 'declareNotAffected',
    label: 'cyberSecurity.vex.declare',
    icon: 'gavel',
    visible: (finding) => vexStatementMutationsAllowed() && finding['status'] === 'open',
    form: (finding) =>
      vexStatementForm({
        code: finding['code'],
        osId: finding['osId'],
        osVersionId: finding['osVersionId'],
        package: finding['package'],
        installedVersion: finding['installedVersion'],
        cyberAccountUUID: finding['cyberAccountUUID'],
      }),
  },
];

/** Accept / revoke risk row actions shared by the findings tables. */
function findingRiskActions(): ConfigurableCrudRowAction[] {
  return [
    {
      key: 'acceptRisk',
      label: 'cyberSecurity.vuln.acceptRisk',
      icon: 'verified_user',
      visible: (finding) => finding['status'] === 'open',
      form: (finding) => riskAcceptanceForm(finding),
    },
    {
      key: 'revokeRisk',
      label: 'cyberSecurity.vuln.revokeRisk',
      icon: 'undo',
      visible: (finding) => finding['status'] === 'accepted_risk',
      request: {
        method: 'delete',
        endpoint: (finding) => riskAcceptanceEndpoint(finding),
        successMessage: 'cyberSecurity.vuln.riskRevoked',
        confirm: {
          title: 'cyberSecurity.vuln.revokeRisk',
          message: 'cyberSecurity.vuln.revokeRiskConfirm',
          confirmLabel: 'cyberSecurity.vuln.revokeRisk',
        },
      },
    },
  ];
}

let bulkRiskDialog: ((findingUUIDs: string[]) => Promise<void>) | null = null;

export function bulkRiskAcceptanceForm(findingUUIDs: string[]): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'cyber-security/vulnerability-findings/risk-acceptance',
    uuidField: 'findingUUID',
    pageTitle: 'cyberSecurity.vuln.acceptRiskSelected',
    pageDescription: 'cyberSecurity.vuln.bulkAcceptanceDescription',
    createTitle: 'cyberSecurity.vuln.acceptRiskSelected',
    savedMessage: 'cyberSecurity.vuln.bulkAccepted',
    statusFilter: false,
    initialValues: {
      until: localDateOnly(90),
      reasonCode: 'no_vendor_fix',
      reason: '',
      compensatingControl: '',
    },
    payload: (values) => ({
      findingUUIDs,
      until: values['until'],
      reasonCode: values['reasonCode'],
      reason: values['reason'],
      compensatingControl: values['compensatingControl'] || undefined,
    }),
    fieldChange: (key, value, current) => ({ ...current, [key]: value }),
    columns: [],
    fields: [
      {
        key: 'until',
        label: 'cyberSecurity.vuln.riskUntil',
        type: 'date',
        required: true,
        minToday: true,
        maxTodayDays: 180,
        help: 'cyberSecurity.vuln.bulkUntilHelp',
      },
      {
        key: 'reasonCode',
        label: 'cyberSecurity.vuln.reasonCode',
        type: 'select',
        required: true,
        options: riskRuleReasonCodes,
      },
      {
        key: 'reason',
        label: 'cyberSecurity.vuln.riskReason',
        type: 'textarea',
        required: true,
        minLength: 5,
        maxLength: 500,
        span: 4,
        rows: 4,
        help: 'cyberSecurity.vuln.riskReasonHelp',
      },
      {
        key: 'compensatingControl',
        label: 'cyberSecurity.vuln.compensatingControl',
        type: 'textarea',
        minLength: 10,
        maxLength: 500,
        span: 4,
        rows: 4,
        requiredWhen: ({ values }) => values['reasonCode'] === 'compensating_control',
        hiddenWhen: ({ values }) => values['reasonCode'] !== 'compensating_control',
      },
    ],
  });
}

const decimal = (value: unknown, digits: number) =>
  value === null || value === undefined || value === '' ? '' : Number(value).toFixed(digits);

/** Servers affected by one vulnerability (collection dialog of the vulnerability row). */
function vulnerabilityFindings(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    ...readOnly,
    endpoint: `cyber-security/vulnerabilities/${encodeURIComponent(String(row['code']))}/findings`,
    uuidField: 'findingUUID',
    pageTitle: String(row['code']),
    pageDescription: 'cyberSecurity.vuln.findingsDescription',
    serverSidePagination: true,
    statusMode: 'string',
    activeValue: 'open',
    inactiveValue: 'fixed',
    statusOptions: findingStatuses,
    listFilters: [distroStateFilter],
    columns: [
      {
        id: 'agent',
        label: 'Agent',
        field: 'agentName',
        uuidField: 'findingUUID',
        kind: 'identity',
      },
      {
        id: 'package',
        label: 'cyberSecurity.vuln.package',
        field: 'package',
        value: (row, t) => findingPackageLabel(row['package'], t),
        translateValue: false,
      },
      {
        id: 'installed',
        label: 'cyberSecurity.vuln.installed',
        field: 'installedVersion',
        translateValue: false,
      },
      {
        id: 'fixed',
        label: 'cyberSecurity.vuln.fixedVersion',
        field: 'fixedVersion',
        value: (row) => findingFixedVersionLabel(row),
        translateValue: false,
      },
      {
        id: 'priority',
        label: 'cyberSecurity.vuln.priority',
        field: 'priority',
        kind: 'status',
        options: priorities,
        chipClass: priorityTone,
      },
      { id: 'due', label: 'cyberSecurity.vuln.due', field: 'dueAt', kind: 'datetime' },
      { id: 'status', label: 'Status', field: 'status', kind: 'status', options: findingStatuses },
      {
        id: 'notAffectedSource',
        label: 'cyberSecurity.vex.source.label',
        field: 'notAffectedSource',
        kind: 'status',
        options: notAffectedSourceOptions,
        chipClass: findingNotAffectedTone,
      },
      {
        id: 'vexJustification',
        label: 'cyberSecurity.vex.justification.label',
        field: 'vexJustification',
        options: vexJustificationOptions,
      },
      {
        id: 'vexValidUntil',
        label: 'cyberSecurity.vex.validUntil',
        field: 'vexValidUntil',
        kind: 'date',
      },
      distroStateColumn,
    ],
    fields: [],
    initialValues: {},
    rowActions: [
      {
        key: 'fix',
        label: 'cyberSecurity.vuln.howToFix',
        icon: 'build',
        inline: true,
        run: (finding) => showRemediation(finding),
      },
      {
        key: 'aiExplain',
        label: 'cyberSecurity.ai.explain',
        icon: 'auto_awesome',
        visible: (finding) => Boolean(finding['agentUUID']),
        run: (finding) => aiExplainDialog?.(finding),
      },
      findingPatchAction,
      ...findingVexAction(),
      ...findingRiskActions(),
    ],
  });
}

/** No-fix findings eligible for guarded bulk risk acceptance. */
export function noFixFindings(): ConfigurableCrudConfig {
  return defineCrud({
    ...vulnerabilityFindings({ code: '' }),
    endpoint: 'cyber-security/vulnerability-findings',
    listQuery: { fixState: 'no_fix' },
    pageTitle: 'cyberSecurity.vuln.noFix.title',
    pageDescription: 'cyberSecurity.vuln.noFix.description',
    uuidField: 'findingUUID',
    statusFilterOptions: noFixStatusOptions,
    listFilters: [
      {
        key: 'priority',
        label: 'cyberSecurity.vuln.priority',
        type: 'select',
        options: priorities,
      },
      distroStateFilter,
    ],
    filterActions: [
      { key: 'createRiskRule', label: 'cyberSecurity.riskRules.create', icon: 'policy' },
    ],
    columns: [
      {
        id: 'agent',
        label: 'Agent',
        field: 'agentName',
        uuidField: 'findingUUID',
        kind: 'identity',
      },
      { id: 'code', label: 'CVE', field: 'code', translateValue: false },
      {
        id: 'package',
        label: 'cyberSecurity.vuln.package',
        field: 'package',
        value: (row, t) => findingPackageLabel(row['package'], t),
        translateValue: false,
      },
      {
        id: 'installed',
        label: 'cyberSecurity.vuln.installed',
        field: 'installedVersion',
        translateValue: false,
      },
      {
        id: 'cvss',
        label: 'CVSS',
        field: 'cvssScore',
        value: (row) => decimal(row['cvssScore'], 1),
      },
      { id: 'exposed', label: 'cyberSecurity.vuln.exposed', field: 'exposed', kind: 'boolean' },
      {
        id: 'priority',
        label: 'cyberSecurity.vuln.priority',
        field: 'priority',
        kind: 'status',
        options: priorities,
        chipClass: priorityTone,
      },
      { id: 'status', label: 'Status', field: 'status', kind: 'status', options: findingStatuses },
      {
        id: 'notAffectedSource',
        label: 'cyberSecurity.vex.source.label',
        field: 'notAffectedSource',
        kind: 'status',
        options: notAffectedSourceOptions,
        chipClass: findingNotAffectedTone,
      },
      {
        id: 'vexJustification',
        label: 'cyberSecurity.vex.justification.label',
        field: 'vexJustification',
        options: vexJustificationOptions,
      },
      {
        id: 'vexValidUntil',
        label: 'cyberSecurity.vex.validUntil',
        field: 'vexValidUntil',
        kind: 'date',
      },
      distroStateColumn,
      {
        id: 'bulkBlock',
        label: 'cyberSecurity.vuln.bulkBlock',
        field: 'bulkBlock',
        value: (row, t) =>
          row['bulkBlock'] ? t(`cyberSecurity.vuln.bulkBlock.${row['bulkBlock']}`) : '',
      },
      {
        id: 'until',
        label: 'cyberSecurity.vuln.riskUntil',
        field: 'riskAcceptedUntil',
        kind: 'date',
      },
    ],
    bulkActions: [
      {
        key: 'acceptRiskSelected',
        label: 'cyberSecurity.vuln.acceptRiskSelected',
        icon: 'verified_user',
        max: 500,
        run: (ids) => bulkRiskDialog?.(ids),
      },
    ],
    rowActions: [
      ...findingVexAction(),
      ...findingRiskActions(),
      {
        key: 'revokeBatch',
        label: 'cyberSecurity.vuln.revokeBatch',
        icon: 'undo',
        visible: (finding) =>
          finding['status'] === 'accepted_risk' && Boolean(finding['riskBatchUUID']),
        request: {
          method: 'delete',
          endpoint: (finding) =>
            `cyber-security/vulnerability-findings/risk-acceptance/batches/${encodeURIComponent(String(finding['riskBatchUUID']))}`,
          successMessage: 'cyberSecurity.vuln.riskRevoked',
          confirm: {
            title: 'cyberSecurity.vuln.revokeBatch',
            message: 'cyberSecurity.vuln.revokeBatchConfirm',
            confirmLabel: 'cyberSecurity.vuln.revokeBatch',
          },
        },
      },
    ],
  });
}

const riskAcceptanceEndpoint = (finding: ConfigurableCrudRecord) =>
  `cyber-security/vulnerabilities/findings/${encodeURIComponent(String(finding['findingUUID']))}/risk-acceptance`;

/** Accept the risk of an open finding until a date (at most one year) with a reason (V4). */
function riskAcceptanceForm(finding: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: riskAcceptanceEndpoint(finding),
    uuidField: 'findingUUID',
    pageTitle: 'cyberSecurity.vuln.acceptRisk',
    pageDescription: 'cyberSecurity.vuln.acceptRiskDescription',
    createTitle: 'cyberSecurity.vuln.acceptRisk',
    savedMessage: 'cyberSecurity.vuln.riskAccepted',
    statusFilter: false,
    initialValues: { until: '', reason: '' },
    columns: [],
    fields: [
      {
        key: 'until',
        label: 'cyberSecurity.vuln.riskUntil',
        type: 'date',
        required: true,
        span: 1,
        help: 'cyberSecurity.vuln.riskUntilHelp',
      },
      {
        key: 'reason',
        label: 'cyberSecurity.vuln.riskReason',
        type: 'textarea',
        required: true,
        span: 4,
        rows: 4,
        help: 'cyberSecurity.vuln.riskReasonHelp',
      },
    ],
  });
}

/** Findings of one server (collection dialog of the inventory row). */
function vulnerabilityFindingsOfAgent(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  const base = vulnerabilityFindings({ code: '' });
  return {
    ...base,
    endpoint: `cyber-security/inventory/${encodeURIComponent(String(row['agentUUID']))}/findings`,
    pageTitle: String(row['agentName'] ?? row['agentUUID']),
    columns: [
      {
        id: 'code',
        label: 'CVE',
        field: 'code',
        uuidField: 'findingUUID',
        kind: 'identity',
        translateValue: false,
      },
      ...base.columns.slice(1),
    ],
  };
}

let remediationDialog: ((finding: ConfigurableCrudRecord) => void) | null = null;
let aiExplainDialog: ((finding: ConfigurableCrudRecord) => Promise<void>) | null = null;
let platformMaster: () => boolean = () => false;
let campaignDialog: ((campaign: ConfigurableCrudRecord) => Promise<void>) | null = null;
const showCampaign = (campaign: ConfigurableCrudRecord) => void campaignDialog?.(campaign);
let campaignStarter: ((target: CampaignTarget) => Promise<void>) | null = null;
const startCampaign = (target: CampaignTarget) => void campaignStarter?.(target);
let patchRunDialog: ((run: ConfigurableCrudRecord) => Promise<void>) | null = null;
let patchEditor: ((config: ConfigurableCrudConfig) => Promise<void>) | null = null;
const editPatchForm = (config: ConfigurableCrudConfig) => void patchEditor?.(config);
const showPatchRun = (run: ConfigurableCrudRecord) => void patchRunDialog?.(run);
let exposureFindingDialog: ((finding: ConfigurableCrudRecord) => void) | null = null;
const showExposureFinding = (finding: ConfigurableCrudRecord) => exposureFindingDialog?.(finding);
let hardeningCheckDialog: ((check: ConfigurableCrudRecord) => void) | null = null;
const showHardeningCheck = (check: ConfigurableCrudRecord) => hardeningCheckDialog?.(check);
let networkFindingDialog: ((finding: ConfigurableCrudRecord) => void) | null = null;
const showNetworkFinding = (finding: ConfigurableCrudRecord) => networkFindingDialog?.(finding);
/** Risk rules page of the scope that opened the no-fix list (set by the page from route.data). */
let riskRulesRoute = '/cyber-security/risk-rules';
let riskRulePreviewDialog: ((values: ConfigurableCrudRecord) => Promise<void>) | null = null;
function showRemediation(finding: ConfigurableCrudRecord) {
  remediationDialog?.(finding);
}

export const CONFIGS: Record<CyberSection, ConfigurableCrudConfig> = {
  'risk-rules': {
    ...riskRulesConfig,
    filterActions: [
      {
        key: 'vexStatements',
        label: 'cyberSecurity.vex.list',
        icon: 'fact_check',
      },
      {
        key: 'aiSuggestRiskRules',
        label: 'cyberSecurity.ai.suggestRules',
        icon: 'auto_awesome',
        tooltip: 'cyberSecurity.ai.suggestRulesHelp',
      },
    ],
  },
  'vex-statements': vexStatementsConfig,
  vulnerabilities: defineCrud({
    ...readOnly,
    endpoint: 'cyber-security/vulnerabilities',
    uuidField: 'code',
    pageTitle: 'Vulnerabilities',
    pageDescription: 'cyberSecurity.vuln.pageDescription',
    serverSidePagination: true,
    statusMode: 'string',
    activeValue: 'open',
    inactiveValue: 'fixed',
    statusOptions: findingStatuses,
    listFilters: [
      {
        key: 'priority',
        label: 'cyberSecurity.vuln.priority',
        type: 'select',
        span: 1,
        options: priorities,
      },
      {
        key: 'fixState',
        label: 'cyberSecurity.vuln.fix',
        type: 'select',
        span: 1,
        options: fixStates,
      },
    ],
    columns: [
      {
        id: 'code',
        label: 'CVE',
        field: 'code',
        uuidField: 'code',
        kind: 'identity',
        translateValue: false,
      },
      {
        id: 'summary',
        label: 'cyberSecurity.vuln.summary',
        field: 'summary',
        translateValue: false,
      },
      {
        id: 'priority',
        label: 'cyberSecurity.vuln.priority',
        field: 'priority',
        kind: 'status',
        options: priorities,
        chipClass: priorityTone,
      },
      { id: 'kev', label: 'KEV', field: 'kev', kind: 'boolean' },
      {
        id: 'cvss',
        label: 'CVSS',
        field: 'cvssScore',
        value: (row: ConfigurableCrudRecord) => decimal(row['cvssScore'], 1),
      },
      {
        id: 'epss',
        label: 'EPSS',
        field: 'epssScore',
        value: (row: ConfigurableCrudRecord) => decimal(row['epssScore'], 3),
      },
      { id: 'servers', label: 'cyberSecurity.vuln.servers', field: 'serverCount', kind: 'number' },
      {
        id: 'packages',
        label: 'cyberSecurity.vuln.packages',
        field: 'packages',
        translateValue: false,
      },
      { id: 'fixState', label: 'cyberSecurity.vuln.fix', field: 'fixState', options: fixStates },
      distroStateColumn,
      { id: 'due', label: 'cyberSecurity.vuln.due', field: 'dueAt', kind: 'datetime' },
    ],
    fields: [],
    initialValues: {},
    rowActions: [
      {
        key: 'findings',
        label: 'cyberSecurity.vuln.affectedServers',
        icon: 'dns',
        inline: true,
        collection: vulnerabilityFindings,
      },
      { key: 'vulnerability', label: 'Details', icon: 'visibility', tooltip: 'Details' },
      fixEverywhereAction(startCampaign),
      {
        key: 'platformExposure',
        label: 'cyberSecurity.ai.platformExposure',
        icon: 'public',
        visible: () => platformMaster(),
      },
    ],
    filterActions: [
      {
        key: 'noFixFindings',
        label: 'cyberSecurity.vuln.noFix.title',
        icon: 'rule',
      },
      {
        key: 'riskRules',
        label: 'cyberSecurity.riskRules.title',
        icon: 'policy',
      },
      {
        key: 'aiDigest',
        label: 'cyberSecurity.ai.digest',
        icon: 'auto_awesome',
        tooltip: 'cyberSecurity.ai.digestHelp',
      },
    ],
    filterActionMenu: emergencyMenu,
  }),
  inventory: defineCrud({
    ...agentServerList(
      'cyber-security/inventory',
      {
        pageTitle: 'cyberSecurity.inventory.title',
        pageDescription: 'cyberSecurity.inventory.pageDescription',
      },
      {
        key: 'enableAll',
        label: 'cyberSecurity.inventory.enableAll',
        icon: 'playlist_add_check',
        tooltip: 'cyberSecurity.inventory.enableAllHelp',
      },
    ),
    columns: [
      ...agentServerColumns,
      {
        id: 'enabled',
        label: 'cyberSecurity.inventory.collection',
        field: 'enabled',
        kind: 'status',
        options: [
          { value: 1, label: 'cyberSecurity.inventory.on' },
          { value: 0, label: 'cyberSecurity.inventory.off' },
        ],
        chipClass: (value: unknown) => (Number(value) === 1 ? 'chip-success' : 'chip-skipped'),
      },
      {
        id: 'coverage',
        label: 'cyberSecurity.inventory.coverage',
        field: 'vulnCoverage',
        kind: 'status',
        options: [
          { value: 'supported', label: 'cyberSecurity.inventory.coverageSupported' },
          { value: 'partial', label: 'cyberSecurity.inventory.coveragePartial' },
          { value: 'unsupported', label: 'cyberSecurity.inventory.coverageUnsupported' },
          { value: null, label: 'cyberSecurity.inventory.coveragePending' },
        ],
        value: (row) => coverageLabelKey(row['vulnCoverage']),
        chipClass: (value: unknown) => coverageTone(value),
      },
      {
        id: 'packages',
        label: 'cyberSecurity.vuln.packages',
        field: 'packageCount',
        kind: 'number',
      },
      {
        id: 'open',
        label: 'cyberSecurity.vuln.openFindings',
        field: 'openFindings',
        kind: 'number',
      },
      { id: 'p0', label: 'P0', field: 'findingsP0', kind: 'number' },
      { id: 'p1', label: 'P1', field: 'findingsP1', kind: 'number' },
      {
        id: 'overdue',
        label: 'cyberSecurity.vuln.overdue',
        field: 'findingsOverdue',
        kind: 'number',
      },
      { id: 'eol', label: 'cyberSecurity.inventory.endOfLife', field: 'endOfLife', kind: 'date' },
      {
        id: 'reboot',
        label: 'cyberSecurity.inventory.reboot',
        field: 'rebootRequired',
        kind: 'boolean',
      },
      {
        id: 'received',
        label: 'cyberSecurity.inventory.received',
        field: 'receivedAt',
        kind: 'datetime',
      },
    ],
    fields: [],
    initialValues: {},
    rowActions: [
      {
        key: 'agentFindings',
        label: 'Vulnerabilities',
        icon: 'bug_report',
        inline: true,
        visible: (row) => Number(row['openFindings'] ?? 0) > 0,
        collection: (row) => ({
          ...vulnerabilityFindingsOfAgent(row),
        }),
      },
      {
        key: 'inventoryOn',
        label: 'cyberSecurity.inventory.turnOn',
        icon: 'toggle_on',
        visible: (row) => Number(row['enabled']) !== 1,
        request: {
          method: 'put',
          endpoint: (row) => `cyber-security/inventory/${row['agentUUID']}`,
          body: () => ({ enabled: true }),
          successMessage: 'cyberSecurity.inventory.turnedOn',
        },
      },
      {
        key: 'inventoryOff',
        label: 'cyberSecurity.inventory.turnOff',
        icon: 'toggle_off',
        visible: (row) => Number(row['enabled']) === 1,
        request: {
          method: 'put',
          endpoint: (row) => `cyber-security/inventory/${row['agentUUID']}`,
          body: () => ({ enabled: false }),
          successMessage: 'cyberSecurity.inventory.turnedOff',
          confirm: {
            title: 'cyberSecurity.inventory.turnOff',
            message: 'cyberSecurity.inventory.turnOffConfirm',
            confirmLabel: 'cyberSecurity.inventory.turnOff',
          },
        },
      },
    ],
  }),

  patches: defineCrud({
    ...agentServerList(
      'cyber-security/patch/servers',
      {
        pageTitle: 'cyberSecurity.patch.title',
        pageDescription: 'cyberSecurity.patch.pageDescription',
      },
      {
        key: 'patchRuns',
        label: 'cyberSecurity.patch.runs',
        icon: 'history',
        tooltip: 'cyberSecurity.patch.runsDescription',
      },
    ),
    // E2c: a campaign for the servers chosen in this list (scope selection).
    bulkActions: [fixSelectedAction(startCampaign)],
    columns: [
      ...agentServerColumns,
      {
        id: 'enabled',
        label: 'cyberSecurity.patch.managed',
        field: 'enabled',
        kind: 'status',
        options: [
          { value: true, label: 'cyberSecurity.inventory.on' },
          { value: false, label: 'cyberSecurity.inventory.off' },
        ],
        chipClass: (value: unknown) => (value === true ? 'chip-success' : 'chip-skipped'),
      },
      {
        id: 'window',
        label: 'cyberSecurity.patch.window',
        value: (row, t) => windowLabel(row, t),
      },
      {
        id: 'group',
        label: 'cyberSecurity.patch.group',
        field: 'maintenanceGroup',
        translateValue: false,
      },
      {
        id: 'reboot',
        label: 'cyberSecurity.patch.rebootPolicy',
        field: 'rebootPolicy',
        kind: 'status',
        options: rebootOptions,
      },
      {
        id: 'next',
        label: 'cyberSecurity.patch.nextWindow',
        field: 'nextWindowAt',
        translateValue: false,
      },
      {
        id: 'fixable',
        label: 'cyberSecurity.patch.openFixable',
        field: 'openFixable',
        kind: 'number',
      },
      {
        id: 'last',
        label: 'cyberSecurity.patch.lastRun',
        field: 'lastRunStatus',
        kind: 'status',
        options: runStateOptions,
        chipClass: runStateTone,
      },
    ],
    fields: [],
    initialValues: {},
    filterActions: [
      {
        key: 'patchRuns',
        label: 'cyberSecurity.patch.runs',
        icon: 'history',
        tooltip: 'cyberSecurity.patch.runsDescription',
      },
      {
        key: 'patchCampaigns',
        label: 'cyberSecurity.patch.campaign.title',
        icon: 'campaign',
        tooltip: 'cyberSecurity.patch.campaign.description',
      },
      patchSettingsFilterAction,
    ],
    rowActions: patchServerActions(showPatchRun, editPatchForm),
  }),

  exposure: defineCrud({
    ...readOnly,
    canCreate: true,
    endpoint: targetsEndpoint,
    uuidField: 'targetUUID',
    pageTitle: 'cyberSecurity.exposure.title',
    pageDescription: 'cyberSecurity.exposure.pageDescription',
    createTitle: 'cyberSecurity.exposure.create',
    savedMessage: 'cyberSecurity.exposure.saved',
    serverSidePagination: true,
    statusFilter: false,
    filterActions: [
      {
        key: 'exposureFindings',
        label: 'cyberSecurity.exposure.findings',
        icon: 'report',
        tooltip: 'cyberSecurity.exposure.findingsDescription',
      },
    ],
    initialValues: { frequency: 'weekly', authorize: [] },
    payload: (values) => targetPayload(values),
    fields: targetFields(true),
    columns: [
      { id: 'label', label: 'Name', field: 'label', uuidField: 'targetUUID', kind: 'identity' },
      {
        id: 'address',
        label: 'cyberSecurity.exposure.address',
        field: 'address',
        translateValue: false,
      },
      { id: 'account', label: 'cyberSecurity.account', field: 'cyberAccountName' },
      {
        id: 'frequency',
        label: 'cyberSecurity.exposure.frequency',
        field: 'frequency',
        kind: 'status',
        options: frequencyOptions,
      },
      {
        id: 'lastScan',
        label: 'cyberSecurity.exposure.lastScan',
        field: 'lastScanAt',
        kind: 'datetime',
      },
      {
        id: 'lastScanStatus',
        label: 'cyberSecurity.exposure.lastScanStatus',
        field: 'lastScanStatus',
        kind: 'status',
        options: scanStatusOptions,
        chipClass: scanStatusTone,
      },
      {
        id: 'services',
        label: 'cyberSecurity.exposure.openServices',
        field: 'openServices',
        kind: 'number',
      },
      {
        id: 'findings',
        label: 'cyberSecurity.exposure.openFindings',
        field: 'openFindings',
        kind: 'number',
      },
      {
        id: 'urgent',
        label: 'cyberSecurity.exposure.urgentFindings',
        field: 'urgentFindings',
        kind: 'number',
      },
      {
        id: 'owner',
        label: 'cyberSecurity.exposure.ownerName',
        field: 'ownerName',
        translateValue: false,
      },
      {
        id: 'authorization',
        label: 'cyberSecurity.exposure.authorizationExpires',
        field: 'authorizationExpiresAt',
        kind: 'date',
      },
    ],
    rowActions: exposureTargetActions(showExposureFinding),
  }),

  hardening: defineCrud({
    ...readOnly,
    endpoint: postureEndpoint,
    uuidField: 'agentUUID',
    pageTitle: 'cyberSecurity.hardening.title',
    pageDescription: 'cyberSecurity.hardening.pageDescription',
    serverSidePagination: true,
    statusFilter: false,
    columns: [...agentServerColumns, ...postureColumns],
    fields: [],
    initialValues: {},
    rowActions: postureServerActions(showHardeningCheck),
  }),

  network: defineCrud({
    ...readOnly,
    canCreate: true,
    endpoint: devicesEndpoint,
    uuidField: 'deviceUUID',
    pageTitle: 'cyberSecurity.network.title',
    pageDescription: 'cyberSecurity.network.pageDescription',
    createTitle: 'cyberSecurity.network.create',
    savedMessage: 'cyberSecurity.network.saved',
    serverSidePagination: true,
    statusFilter: false,
    filterActions: [
      {
        key: 'networkFindings',
        label: 'cyberSecurity.network.findings',
        icon: 'report',
        tooltip: 'cyberSecurity.network.findingsDescription',
      },
    ],
    initialValues: { ...DEVICE_INITIAL_VALUES },
    payload: (values) => devicePayload(values),
    fields: deviceFields(false),
    columns: deviceColumns,
    rowActions: deviceActions(showNetworkFinding),
  }),

  servers: defineCrud({
    ...readOnly,
    endpoint: 'cyber-security/servers',
    uuidField: 'uuid',
    pageTitle: 'Servers',
    pageDescription: 'Agents, protection state, CrowdSec and bouncer health.',
    serverSidePagination: true,
    statusFilter: false,
    listFilters: [
      {
        key: 'protectionStatus',
        label: 'Protection',
        type: 'select',
        span: 1,
        translateOptions: true,
        options: [
          { value: 'none', label: 'cyberSecurity.serverFilter.unprotected' },
          ...options(['pending', 'protected', 'partial', 'error']),
        ],
      },
      {
        key: 'health',
        label: 'Health',
        type: 'select',
        span: 1,
        translateOptions: true,
        options: [
          { value: 'issue', label: 'cyberSecurity.serverFilter.issue' },
          { value: 'ok', label: 'OK' },
        ],
      },
      {
        key: 'jobStatus',
        label: 'Last job',
        type: 'select',
        span: 1,
        translateOptions: true,
        options: [
          { value: 'none', label: 'cyberSecurity.serverFilter.noJob' },
          ...options(['pending', 'leased', 'running', 'success', 'failed', 'cancelled']),
        ],
      },
      {
        key: 'connection',
        label: 'cyberSecurity.serverConnection',
        type: 'select',
        span: 1,
        translateOptions: true,
        options: options(['online', 'offline']),
      },
      {
        key: 'profileUUID',
        label: 'Profile',
        type: 'search-select',
        span: 1,
        remoteLookup: {
          endpoint: 'cyber-security/profiles',
          uuidField: 'uuid',
          labelField: 'name',
        },
      },
    ],
    columns: [
      { id: 'agent', label: 'Agent', field: 'agentName', uuidField: 'agentUUID', kind: 'identity' },
      {
        id: 'connection',
        label: 'cyberSecurity.serverConnection',
        field: 'agentConnectionStatus',
        kind: 'status',
        chipClass: tone,
      },
      { id: 'profile', label: 'Profile', field: 'profileName' },
      {
        id: 'protection',
        label: 'Protection',
        field: 'protectionStatus',
        kind: 'status',
        chipClass: tone,
      },
      { id: 'job', label: 'Last job', field: 'lastJobStatus', kind: 'status', chipClass: tone },
      {
        id: 'crowdsec',
        label: 'CrowdSec',
        field: 'crowdsecStatus',
        kind: 'status',
        chipClass: tone,
      },
      { id: 'bouncer', label: 'Bouncer', field: 'bouncerStatus', kind: 'status', chipClass: tone },
      { id: 'lastSync', label: 'Last sync', field: 'lastSyncAt', kind: 'datetime' },
    ],
    fields: [],
    initialValues: {},
    rowActions: [
      { key: 'jobs', label: 'Job details', icon: 'manage_search', tooltip: 'Job details' },
      {
        key: 'status',
        label: 'Refresh security status',
        icon: 'fact_check',
        tooltip: 'Refresh security status',
        visible: (row) => Boolean(row['agentUUID']),
        request: jobRequest('cyber.security.status', 'Security status refresh started.'),
      },
      {
        key: 'install',
        label: 'Install protection',
        icon: 'admin_panel_settings',
        tooltip: 'Install protection',
        visible: (row) => Boolean(row['agentUUID']),
        request: {
          ...jobRequest('cyber.security.install', 'Protection install job started.', () => ({
            payload: { collections: ['crowdsecurity/linux', 'crowdsecurity/sshd'] },
          })),
          confirm: {
            title: 'Install protection',
            message: 'Queue the CrowdSec protection install on this server?',
            confirmLabel: 'Install',
          },
        },
      },
      {
        key: 'apply',
        label: 'Apply security profile',
        icon: 'policy',
        tooltip: 'Apply security profile',
        visible: (row) => Boolean(row['agentUUID'] && row['profileUUID']),
        request: jobRequest(
          'cyber.security.profile.apply',
          'Security profile apply job started.',
          (row) => ({
            profileUUID: row['profileUUID'],
          }),
        ),
      },
      { key: 'assign', label: 'Assign security profile', icon: 'shield', form: assignProfile },
    ],
  }),
  decisions: defineCrud({
    ...readOnly,
    endpoint: 'cyber-security/decisions',
    uuidField: 'uuid',
    pageTitle: 'Protection Decisions',
    pageDescription: 'Active security decisions currently enforced by CrowdSec.',
    serverSidePagination: true,
    statusMode: 'string',
    activeValue: 'active',
    inactiveValue: 'expired',
    statusOptions: decisionStatuses,
    listFilters: [
      { key: 'action', label: 'Action', type: 'select', span: 1, options: decisionActions },
      { key: 'origin', label: 'Origin', type: 'select', span: 1, options: origins },
    ],
    columns: [
      {
        id: 'value',
        label: 'Value',
        field: 'value',
        uuidField: 'uuid',
        kind: 'identity',
        translateValue: false,
      },
      { id: 'server', label: 'Server', field: 'serverName' },
      {
        id: 'action',
        label: 'Action',
        field: 'action',
        kind: 'status',
        options: decisionActions,
        chipClass: tone,
      },
      { id: 'origin', label: 'Origin', field: 'origin', options: origins },
      { id: 'service', label: 'Service', field: 'serviceSlug', translateValue: false },
      { id: 'expires', label: 'Expires', field: 'expiresAt', kind: 'datetime' },
      { id: 'status', label: 'Status', field: 'status', kind: 'status', chipClass: tone },
    ],
    fields: [],
    initialValues: {},
    rowActions: [{ key: 'details', label: 'Details', icon: 'visibility', tooltip: 'Details' }],
  }),
  alerts: defineCrud({
    ...readOnly,
    endpoint: 'cyber-security/alerts',
    uuidField: 'uuid',
    pageTitle: 'Alerts',
    pageDescription: 'Open security findings that need operator review.',
    serverSidePagination: true,
    statusMode: 'string',
    activeValue: 'open',
    inactiveValue: 'resolved',
    statusOptions: alertStatuses,
    listFilters: [{ key: 'level', label: 'Level', type: 'select', span: 1, options: levels }],
    filterActions: [
      {
        key: 'aiTriage',
        label: 'cyberSecurity.ai.triage',
        icon: 'auto_awesome',
        tooltip: 'cyberSecurity.ai.triageHelp',
      },
    ],
    columns: [
      { id: 'message', label: 'Message', field: 'message', uuidField: 'uuid', kind: 'identity' },
      { id: 'server', label: 'Server', field: 'serverName' },
      {
        id: 'level',
        label: 'Level',
        field: 'level',
        kind: 'status',
        options: levels,
        chipClass: tone,
      },
      { id: 'service', label: 'Service', field: 'serviceSlug', translateValue: false },
      { id: 'detectedAt', label: 'Detected at', field: 'detectedAt', kind: 'datetime' },
      { id: 'status', label: 'Status', field: 'status', kind: 'status', chipClass: tone },
    ],
    fields: [],
    initialValues: {},
    rowActions: [
      { key: 'details', label: 'Details', icon: 'visibility', tooltip: 'Details' },
      ...(
        [
          ['acknowledged', 'Acknowledge', 'done'],
          ['resolved', 'Resolve', 'task_alt'],
          ['ignored', 'Ignore', 'visibility_off'],
        ] as const
      ).map(([status, label, icon]) => ({
        key: status,
        label,
        icon,
        tooltip: label,
        visible: (row: ConfigurableCrudRecord) => row['status'] !== status,
        request: {
          method: 'put' as const,
          endpoint: (row: ConfigurableCrudRecord) => `cyber-security/alerts/${row['uuid']}/status`,
          body: () => ({ status }),
          successMessage: 'Alert updated.',
        },
      })),
    ],
  }),
  lists: defineCrud({
    endpoint: 'cyber-security/lists',
    uuidField: 'uuid',
    pageTitle: 'Allowlist / Blocklist',
    pageDescription: 'Explicit allow and block entries for trusted operations.',
    serverSidePagination: true,
    bulkDelete: 'per-row',
    listFilters: [
      { key: 'listType', label: 'List type', type: 'select', span: 1, options: listTypes },
    ],
    initialValues: { enabled: 1, listType: 'allowlist', value: '', scope: 'ip', reason: '' },
    columns: [
      {
        id: 'value',
        label: 'Value',
        field: 'value',
        uuidField: 'uuid',
        kind: 'identity',
        translateValue: false,
      },
      { id: 'type', label: 'List type', field: 'listType', options: listTypes },
      { id: 'scope', label: 'Scope', field: 'scope', options: listScopes },
      { id: 'reason', label: 'Reason', field: 'reason' },
      { id: 'status', label: 'Status', field: 'enabled', kind: 'status' },
    ],
    fields: [
      { key: 'enabled', source: 'enabled', label: 'Status', type: 'status', span: 1 },
      {
        key: 'listType',
        source: 'listType',
        label: 'List type',
        type: 'select',
        options: listTypes,
        required: true,
        span: 1,
      },
      {
        key: 'scope',
        source: 'scope',
        label: 'Scope',
        type: 'select',
        options: listScopes,
        required: true,
        span: 1,
      },
      { key: 'value', source: 'value', label: 'Value', required: true, span: 1 },
      { key: 'reason', source: 'reason', label: 'Reason', span: 1 },
    ],
  }),
  'security-events': defineCrud({
    ...readOnly,
    endpoint: 'cyber-security/security-events',
    uuidField: 'uuid',
    pageTitle: 'Security Events',
    pageDescription: 'Audited decisions for trusted access, deny, rate limit and monitor events.',
    serverSidePagination: true,
    statusFilter: false,
    columns: [
      {
        id: 'detectedAt',
        label: 'Detected at',
        field: 'detectedAt',
        uuidField: 'uuid',
        kind: 'identity',
      },
      { id: 'decision', label: 'Decision', field: 'decision', kind: 'status', chipClass: tone },
      {
        id: 'endpointGroup',
        label: 'Endpoint group',
        field: 'endpointGroup',
        translateValue: false,
      },
      { id: 'source', label: 'Source', field: 'sourceIP', translateValue: false },
      { id: 'node', label: 'Trusted node', field: 'trustedNodeName' },
      { id: 'reason', label: 'Reason', field: 'reason' },
    ],
    fields: [],
    initialValues: {},
  }),
};

import { ConfigurableCrudCollectionDialog } from '../../shared/crud/configurable-crud/configurable-crud-collection-dialog';

/**
 * One-field edit dialog of the patch pages (maintenance group, patch settings): the API takes a
 * PUT on a known record, so the dialog opens in edit mode over `initialValues` (which carry the
 * key the `updateEndpoint` needs) instead of the create mode of a one-shot form.
 */
@Component({
  selector: 'app-cyber-patch-edit-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberPatchEditDialog extends ConfigurableCrudCollectionDialog {
  override startCreate(): void {
    this.startEdit({ ...this.config.initialValues });
  }
}

@Component({
  selector: 'app-cyber-bulk-risk-acceptance-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberBulkRiskAcceptanceDialog extends ConfigurableCrudCollectionDialog {
  private readonly rulesRouter = inject(Router);
  private readonly rulesDialogRef = inject(MatDialogRef<CyberBulkRiskAcceptanceDialog>);

  /** "Criar regra" leaves the no-fix list for the risk rules page, where the rule form opens. */
  override async handleFilterAction(action: ConfigurableCrudFilterAction): Promise<void> {
    if (action.key !== 'createRiskRule') return super.handleFilterAction(action);
    this.rulesDialogRef.close();
    await this.rulesRouter.navigate([riskRulesRoute], { queryParams: { create: 1 } });
  }

  protected override showMetadataSaveSuccess(): boolean {
    return false;
  }

  protected override afterSave(context: { response: unknown }): void {
    const data = (context.response as { data?: { accepted?: number; skipped?: unknown[] } })?.data;
    const accepted = Number(data?.accepted ?? 0);
    const skipped = Array.isArray(data?.skipped) ? data.skipped.length : 0;
    this.snack.success(this.t('cyberSecurity.vuln.bulkAcceptedSummary', { accepted, skipped }));
    if (skipped > 0) this.snack.warning(this.t('cyberSecurity.vuln.bulkSkippedDetails'));
  }
}

@Component({
  selector: 'app-cyber-vex-statements-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberVexStatementsDialog extends ConfigurableCrudCollectionDialog {
  override statusChipTooltip(row: ConfigurableCrudRecord, column: ConfigurableCrudColumn): string {
    if (column.id === 'origin' && row['sourceDocumentId']) {
      return String(row['sourceDocumentId']);
    }
    return super.statusChipTooltip(row, column);
  }

  override isFilterActionDisabled(action: ConfigurableCrudFilterAction): boolean {
    if (action.key === 'importVex') return !vexStatementMutationsAllowed();
    return super.isFilterActionDisabled(action);
  }

  override async handleFilterAction(action: ConfigurableCrudFilterAction): Promise<void> {
    if (action.key !== 'importVex') return super.handleFilterAction(action);
    const binding = openCrudComponentDialog(
      this.dialog,
      CyberVexImportDialogComponent,
      'crud-form-dialog',
      { data: { api: this.api } },
    );
    const imported = await firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
    if (imported) this.refreshList();
  }

  override async runBulkAction(action: ConfigurableCrudBulkAction): Promise<void> {
    if (action.key !== 'approveSelected') return super.runBulkAction(action);
    const ids = [...this.selectedUUIDs()];
    if (!ids.length) return;
    if (action.max && ids.length > action.max) {
      this.snack.warning(
        this.t('Select at most {count} records').replace('{count}', String(action.max)),
      );
      return;
    }
    try {
      const response = await this.api.post<{ data?: VexBatchApproveResultItem[] }>(
        'cyber-security/vex-statements/approve-batch',
        { statementUUIDs: ids },
        { handledErrors: true },
      );
      const results = Array.isArray(response?.data) ? response.data : [];
      const rowByUuid = new Map(
        this.rows().map((row) => [String(row[this.config.uuidField]), row]),
      );
      const enriched = results.map((item) => {
        const row = rowByUuid.get(item.statementUUID);
        return {
          ...item,
          code: item.code ?? (row ? String(row['code'] ?? '') : undefined),
          package: item.package ?? (row ? String(row['package'] ?? '') : undefined),
        };
      });
      const approvedCount = enriched.filter((item) => item.outcome === 'approved').length;
      const errorCount = enriched.filter((item) => item.outcome === 'error').length;
      this.selectedUUIDs.set(new Set());
      this.refreshList();
      if (errorCount > 0) {
        const binding = openCrudComponentDialog(
          this.dialog,
          CyberVexBatchApproveResultDialogComponent,
          'crud-form-dialog',
          { data: { items: enriched, approvedCount, errorCount } },
        );
        await firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
      } else {
        this.snack.success(this.t('cyberSecurity.vex.batchApproved', { count: approvedCount }));
      }
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.vex.batchApproveFailed'));
    }
  }

  protected override errorMessage(error: unknown): string {
    return vexErrorKey(error) ?? super.errorMessage(error);
  }
}

@Component({
  selector: 'app-cyber-security',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberSecurityPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly router = inject(Router);
  private readonly platformScope: boolean;
  private readonly cyberSection: CyberSection;
  /** The tenant requires a second person to approve patch campaigns (read when a form opens). */
  private secondApprover = false;

  constructor() {
    const route = inject(ActivatedRoute).snapshot;
    const data = route.data;
    const section = (data['section'] as CyberSection | undefined) ?? 'servers';
    const config = CONFIGS[section] ?? CONFIGS.servers;
    super(
      data['scope'] === 'master'
        ? platformConfig(section, config)
        : withCyberAccount(section, config),
    );
    const auth = inject(AuthService);
    setVexStatementAuthContext(auth);
    this.cyberSection = section;
    riskRulesRoute =
      data['scope'] === 'master'
        ? '/system/cyber-security/risk-rules'
        : '/cyber-security/risk-rules';
    // "Criar regra" of the no-fix list opens the rules page with the create form (?create=1).
    if (section === 'risk-rules' && route.queryParamMap.get('create') === '1') {
      afterNextRender(() => this.startCreate());
    }
    this.platformScope = data['scope'] === 'master';
    if (section === 'network') void loadVendorOptions(this.api);
    remediationDialog = (finding) => this.showRemediation(finding);
    aiExplainDialog = (finding) => this.explainFinding(finding);
    bulkRiskDialog = (ids) =>
      this.openFormOnlyDialog(bulkRiskAcceptanceForm(ids), CyberBulkRiskAcceptanceDialog);
    patchRunDialog = (run) => this.showPatchRun(run);
    patchEditor = (form) => this.openFormOnlyDialog(form, CyberPatchEditDialog);
    campaignDialog = (campaign) => this.showCampaign(campaign);
    campaignStarter = (target) => this.beginCampaign(target, data['scope'] === 'master');
    exposureFindingDialog = (finding) =>
      openDataViewerDialog(this.dialog, exposureFindingView(finding, this.t.bind(this)));
    hardeningCheckDialog = (check) =>
      openDataViewerDialog(this.dialog, hardeningCheckView(check, this.t.bind(this)));
    networkFindingDialog = (finding) =>
      openDataViewerDialog(this.dialog, deviceFindingView(finding, this.t.bind(this)));
    riskRulePreviewDialog = (values) => this.previewRiskRule(values);
    setRiskRulePreviewHandler((values) => riskRulePreviewDialog?.(values));
    setVexStatementPreviewHandler((values) => this.previewVexStatement(values));
    setVexStatementDetailHandler((row) => this.showVexStatement(row));
    platformMaster = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'platform.master.access') ||
      auth.user()?.resourceAccess?.cyberPlatform === true;
  }

  private language(): string {
    return aiLanguage(this.transloco.getActiveLang());
  }

  /** Turn the VEX procedure codes into locale keys before the shared CRUD toast renders them. */
  protected override errorMessage(error: unknown): string {
    return vexErrorKey(error) ?? super.errorMessage(error);
  }

  /** AI refusals get their own text; other failures the API text, never the raw HTTP line. */
  private aiError(error: unknown, fallback: string): void {
    this.snack.error(this.t(aiFailureKey(error) ?? apiErrorText(error) ?? fallback));
  }

  /** cyber_security.vuln_explain: plain-language explanation beside the rule-based fix. */
  async explainFinding(finding: ConfigurableCrudRecord): Promise<void> {
    try {
      await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'cyberSecurity.ai.explain',
          description: `${finding['code'] ?? ''} · ${finding['agentName'] ?? ''}`,
          loading: 'cyberSecurity.ai.loading.explain',
        },
        async () => {
          const response = await this.api.post<{ data?: Record<string, unknown> }>(
            `cyber-security/vulnerabilities/findings/${encodeURIComponent(String(finding['findingUUID']))}/ai-explain`,
            { code: finding['code'], agentUUID: finding['agentUUID'], language: this.language() },
            AI_CALL,
          );
          return explanationView(finding, response?.data ?? {}, this.t.bind(this));
        },
      );
    } catch (error) {
      this.aiError(error, 'cyberSecurity.ai.failed');
    }
  }

  private async showDigest(): Promise<void> {
    let empty = false;
    try {
      const shown = await openDataViewerWhileLoading(
        this.dialog,
        { title: 'cyberSecurity.ai.digest', loading: 'cyberSecurity.ai.loading.digest' },
        async () => {
          const response = await this.api.post<{ data?: Record<string, unknown> }>(
            'cyber-security/vulnerabilities/ai-digest',
            { language: this.language() },
            AI_CALL,
          );
          const data = response?.data ?? {};
          if (!data['digest']) {
            empty = true;
            return null;
          }
          return digestView(data, this.t.bind(this));
        },
      );
      if (!shown && empty) {
        this.snack.success(this.t('cyberSecurity.ai.nothingOpen'));
      }
    } catch (error) {
      this.aiError(error, 'cyberSecurity.ai.failed');
    }
  }

  private async showRiskRuleSuggestions(): Promise<void> {
    const account = this.listFilterValues()['cyberAccountUUID'];
    let empty = false;
    try {
      const shown = await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'cyberSecurity.ai.suggestRules',
          loading: 'cyberSecurity.ai.loading.suggestRules',
        },
        async () => {
          const response = await this.api.post<{ data?: ConfigurableCrudRecord }>(
            'cyber-security/risk-rules/ai-suggest',
            { accountUUID: account ? String(account) : null, language: this.language() },
            AI_CALL,
          );
          const data = response?.data ?? {};
          const suggestions = (data['suggestions'] as unknown[] | undefined) ?? [];
          if (!suggestions.length) {
            empty = true;
            return null;
          }
          return suggestionsView(data, this.t.bind(this), (suggestion) => {
            const criteria = suggestion.criteria ?? {};
            return this.openFormOnlyDialog(
              riskRuleForm({
                ...criteria,
                name: suggestion['name'],
                reasonCode: suggestion['reasonCode'],
                reason: suggestion['reason'],
                compensatingControl: suggestion['compensatingControl'] ?? '',
                validUntil: suggestion['validUntil'],
              }),
            );
          });
        },
      );
      if (!shown && empty) this.snack.success(this.t('cyberSecurity.ai.noSuggestions'));
    } catch (error) {
      this.aiError(error, 'cyberSecurity.ai.failed');
    }
  }

  private async showTriage(): Promise<void> {
    const account = this.listFilterValues()['cyberAccountUUID'];
    let empty = false;
    try {
      const shown = await openDataViewerWhileLoading(
        this.dialog,
        { title: 'cyberSecurity.ai.triage', loading: 'cyberSecurity.ai.loading.triage' },
        async () => {
          const response = await this.api.post<{ data?: Record<string, unknown> }>(
            'cyber-security/alerts/ai-triage',
            { cyberAccountUUID: account ? String(account) : null, language: this.language() },
            AI_CALL,
          );
          const data = response?.data ?? {};
          if (!((data['groups'] as unknown[] | undefined) ?? []).length) {
            empty = true;
            return null;
          }
          return triageView(data, this.t.bind(this));
        },
      );
      if (!shown && empty) {
        this.snack.success(this.t('cyberSecurity.ai.nothingToTriage'));
      }
    } catch (error) {
      this.aiError(error, 'cyberSecurity.ai.failed');
    }
  }

  /** cyber_security.platform_watch, with the exposure table alone when AI is unavailable. */
  private async showPlatformExposure(row: ConfigurableCrudRecord): Promise<void> {
    const code = String(row['code'] ?? '');
    const path = `system/cyber-security/vulnerabilities/${encodeURIComponent(code)}/exposure`;
    try {
      let aiUnavailable: string | null = null;
      await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'cyberSecurity.ai.platformExposure',
          description: code,
          loading: 'cyberSecurity.ai.loading.exposure',
        },
        async () => {
          let data: Record<string, unknown> | undefined;
          try {
            data = (
              await this.api.post<{ data?: Record<string, unknown> }>(
                `${path}/ai-watch`,
                { language: this.language() },
                AI_CALL,
              )
            )?.data;
          } catch (error) {
            aiUnavailable = aiFailureKey(error);
            if (!aiUnavailable) throw error;
            data = (await this.api.get<{ data?: Record<string, unknown> }>(path, AI_CALL))?.data;
          }
          return exposureView(code, data ?? {}, this.t.bind(this));
        },
      );
      if (aiUnavailable) this.snack.warning(this.t(aiUnavailable));
    } catch (error) {
      this.aiError(error, 'cyberSecurity.ai.failed');
    }
  }

  /** Patch run detail with the Agent result (V6). */
  async showPatchRun(run: ConfigurableCrudRecord): Promise<void> {
    try {
      const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
        `cyber-security/patch/runs/${encodeURIComponent(String(run['runUUID']))}`,
      );
      openDataViewerDialog(this.dialog, runView(response?.data ?? run, this.t.bind(this)));
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.patch.loadFailed'));
    }
  }

  /** Campaign detail: settings, left-out servers, runs by wave and the timeline. */
  async showCampaign(campaign: ConfigurableCrudRecord): Promise<void> {
    try {
      const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
        `cyber-security/patch/campaigns/${encodeURIComponent(String(campaign['campaignUUID']))}`,
      );
      openDataViewerDialog(
        this.dialog,
        campaignView(response?.data ?? campaign, this.t.bind(this)),
      );
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.patch.loadFailed'));
    }
  }

  /** Dry-run of the patch on the eligible servers; never blocks the campaign (failure = one line). */
  private async simulateCampaign(target: CampaignTarget): Promise<string> {
    const t = (key: string, params?: Record<string, string | number>) => this.t(key, params);
    try {
      this.snack.info(this.t('cyberSecurity.patch.campaign.simulating'), 4000);
      const started = await this.api.post<{ data?: SimulationResult }>(
        campaignSimulateEndpoint,
        campaignPreviewBody(target),
        { silent: true },
      );
      let result = started?.data ?? {};
      let elapsed = 0;
      while (result.simulationUUID && shouldPollSimulation(Number(result.pending ?? 0), elapsed)) {
        await new Promise((resolve) => setTimeout(resolve, SIMULATION_POLL_INTERVAL_MS));
        elapsed += SIMULATION_POLL_INTERVAL_MS;
        if (this.destroyRef.destroyed) return '';
        const next = await this.api.get<{ data?: SimulationResult }>(
          campaignSimulationEndpoint(result.simulationUUID),
          { silent: true },
        );
        result = { simulationUUID: result.simulationUUID, ...(next?.data ?? result) };
      }
      return simulationSummary(result.items ?? [], t, Number(result.pending ?? 0));
    } catch {
      return this.t('cyberSecurity.patch.campaign.simulationUnavailable');
    }
  }

  /** Preview which servers a campaign reaches, ask the user, then open the campaign settings. */
  async beginCampaign(picked: CampaignTarget, platform: boolean): Promise<void> {
    const account = this.listFilterValues()['cyberAccountUUID'];
    const target: CampaignTarget = account
      ? { ...picked, cyberAccountUUID: String(account) }
      : picked;
    let summary: { eligible: number; message: string };
    try {
      const response = await this.api.post<{ data?: ConfigurableCrudRecord }>(
        campaignPreviewEndpoint,
        campaignPreviewBody(target),
      );
      summary = previewSummary(response?.data ?? {}, (key, params) => this.t(key, params));
    } catch (error) {
      this.snack.error(
        this.t(this.errorMessage(error) || 'cyberSecurity.patch.campaign.previewFailed'),
      );
      return;
    }
    if (summary.eligible === 0) {
      this.snack.error(this.t('cyberSecurity.patch.campaign.previewNone'));
      return;
    }
    const simulation = await this.simulateCampaign(target);
    if (this.destroyRef.destroyed) return;
    if (!platform) await this.loadPatchSettings();
    const ok = await this.confirmAction(
      'cyberSecurity.patch.campaign.new',
      `${summary.message}\n${simulation}`,
      'cyberSecurity.patch.campaign.continue',
    );
    if (!ok) return;
    await this.runRowAction(
      {
        key: 'campaignCreate',
        label: 'cyberSecurity.patch.campaign.new',
        icon: 'healing',
        form: () => campaignForm(target, platform, CYBER_ACCOUNT_LOOKUP, this.secondApprover),
      },
      {},
    );
  }

  /** GET patch settings; a failure leaves the API to refuse (the form then shows "approve now"). */
  private async loadPatchSettings(): Promise<ConfigurableCrudRecord | null> {
    try {
      const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(patchSettingsEndpoint);
      const settings = response?.data ?? null;
      this.secondApprover = settings?.['requireSecondApprover'] === true;
      return settings;
    } catch {
      return null;
    }
  }

  private async editPatchSettings(): Promise<void> {
    const settings = await this.loadPatchSettings();
    if (!settings) {
      this.snack.error(this.t('cyberSecurity.patch.loadFailed'));
      return;
    }
    if (settings['locked'] === true) {
      this.snack.error(this.t('cyberSecurity.patch.settingsLocked'));
      return;
    }
    await this.openFormOnlyDialog(patchSettingsForm(settings), CyberPatchEditDialog);
  }

  /** Platform scope: ask the worker to refresh the vulnerability sources now (once per hour). */
  private async refreshSources(): Promise<void> {
    let last = '';
    try {
      const response = await this.api.get<{ data?: Record<string, unknown> }>(
        SOURCES_REFRESH_ENDPOINT,
      );
      last = this.lastRefreshText(response?.data);
    } catch {
      // The last request is informative only; the request itself reports its own error.
    }
    const message = [this.t('cyberSecurity.vuln.refreshSourcesConfirm'), last]
      .filter(Boolean)
      .join(' ');
    if (!(await this.confirmAction('cyberSecurity.vuln.refreshSources', message))) return;
    this.mutating.set(true);
    try {
      await this.api.post(SOURCES_REFRESH_ENDPOINT, {});
      this.snack.success(this.t('cyberSecurity.vuln.refreshSourcesDone'));
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    } finally {
      this.mutating.set(false);
    }
  }

  private lastRefreshText(data?: Record<string, unknown>): string {
    const at = data?.['requestedAt'];
    const date = at ? new Date(String(at)) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    const when = new Intl.DateTimeFormat(this.language(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
    return this.t('cyberSecurity.vuln.refreshSourcesLast', {
      when,
      user: String(data?.['requestedBy'] ?? ''),
    });
  }

  override async handleFilterAction(action: { key: string }): Promise<void> {
    const emergency = targetFromEmergencyKey(action.key);
    if (emergency) return this.beginCampaign(emergency, this.platformScope);
    if (action.key === REFRESH_SOURCES_KEY) return this.refreshSources();
    if (action.key === 'noFixFindings') {
      return this.runRowAction(
        {
          key: 'noFixFindings',
          label: 'cyberSecurity.vuln.noFix.title',
          icon: 'rule',
          collection: () => noFixFindings(),
        },
        {},
      );
    }
    if (action.key === 'riskRules') {
      await this.router.navigate([
        this.platformScope ? '/system/cyber-security/risk-rules' : '/cyber-security/risk-rules',
      ]);
      return;
    }
    if (action.key === 'vexStatements') {
      const binding = openCrudComponentDialog(
        this.dialog,
        CyberVexStatementsDialog,
        ['crud-form-dialog', 'crud-collection-dialog'],
        {
          data: {
            ...vexStatementsConfig,
            requestApi: this.api,
            collectionDialog: true,
            formOnly: false,
          },
        },
      );
      await firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
      this.refreshList();
      return;
    }
    if (action.key === patchSettingsFilterAction.key) return this.editPatchSettings();
    if (action.key === 'patchCampaigns') {
      if (!this.platformScope) await this.loadPatchSettings();
      return this.runRowAction(
        {
          key: 'patchCampaigns',
          label: 'cyberSecurity.patch.campaign.title',
          icon: 'campaign',
          collection: () =>
            campaignsCollection(showCampaign, {
              platform: this.platformScope,
              secondApprover: () => this.secondApprover,
            }),
        },
        {},
      );
    }
    if (action.key === 'networkFindings') {
      return this.runRowAction(
        {
          key: 'networkFindings',
          label: 'cyberSecurity.network.findings',
          icon: 'report',
          collection: () => deviceFindingsCollection(showNetworkFinding),
        },
        {},
      );
    }
    if (action.key === 'exposureFindings') {
      return this.runRowAction(
        {
          key: 'exposureFindings',
          label: 'cyberSecurity.exposure.findings',
          icon: 'report',
          collection: () => exposureFindingsCollection(showExposureFinding),
        },
        {},
      );
    }
    if (action.key === 'patchRuns') {
      return this.runRowAction(
        {
          key: 'patchRuns',
          label: 'cyberSecurity.patch.runs',
          icon: 'history',
          collection: () => patchRunsCollection(showPatchRun),
        },
        {},
      );
    }
    if (action.key === 'aiDigest') return this.showDigest();
    if (action.key === 'aiSuggestRiskRules') return this.showRiskRuleSuggestions();
    if (action.key === 'aiTriage') return this.showTriage();
    if (action.key !== 'enableAll') return;
    const ok = await this.confirmAction(
      'cyberSecurity.inventory.enableAll',
      'cyberSecurity.inventory.enableAllConfirm',
      'cyberSecurity.inventory.enableAll',
    );
    if (!ok) return;
    try {
      const result = await this.api.post<{ data?: { count?: number } }>(
        'cyber-security/inventory/enable-all',
        {},
      );
      this.snack.success(
        this.t('cyberSecurity.inventory.enabledAll').replace(
          '{{count}}',
          String(result?.data?.count ?? 0),
        ),
      );
      this.refreshList();
    } catch (error) {
      this.snack.error(
        this.t(this.errorMessage(error) || 'cyberSecurity.inventory.enableAllFailed'),
      );
    }
  }

  private async previewVexStatement(values: ConfigurableCrudRecord): Promise<void> {
    try {
      await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'cyberSecurity.vex.preview',
          description: 'cyberSecurity.vex.previewDescription',
          loading: 'cyberSecurity.vex.previewLoading',
        },
        async () => {
          const response = await this.api.post<{ data?: ConfigurableCrudRecord }>(
            'cyber-security/vex-statements/preview',
            vexStatementPreviewBody(values),
          );
          const data = response?.data ?? {};
          return {
            title: 'cyberSecurity.vex.preview',
            description: 'cyberSecurity.vex.previewDescription',
            details: [
              {
                label: 'cyberSecurity.vex.matched',
                value: data['matched'] ? this.t('Yes') : this.t('No'),
              },
              {
                label: 'cyberSecurity.vex.findingCount',
                value: Array.isArray(data['findings']) ? data['findings'].length : 0,
              },
              { label: 'KEV', value: data['kev'] ? this.t('Yes') : this.t('No') },
            ],
          };
        },
      );
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.vex.previewFailed'));
    }
  }

  private async previewRiskRule(values: ConfigurableCrudRecord): Promise<void> {
    try {
      await openDataViewerWhileLoading(
        this.dialog,
        {
          title: 'cyberSecurity.riskRules.preview',
          description: 'cyberSecurity.riskRules.previewDescription',
          loading: 'cyberSecurity.riskRules.previewLoading',
        },
        async () => {
          const response = await this.api.post<{ data?: ConfigurableCrudRecord }>(
            'cyber-security/risk-rules/preview',
            riskRulePreviewBody(values),
          );
          const data = response?.data ?? {};
          return {
            title: 'cyberSecurity.riskRules.preview',
            description: 'cyberSecurity.riskRules.previewDescription',
            details: [
              {
                label: 'cyberSecurity.riskRules.matchedFindings',
                value: data['matchedFindings'] ?? 0,
              },
              {
                label: 'cyberSecurity.riskRules.matchedServers',
                value: data['matchedServers'] ?? 0,
              },
              {
                label: 'cyberSecurity.riskRules.matchedVulnerabilities',
                value: data['matchedVulnerabilities'] ?? 0,
              },
              {
                label: 'cyberSecurity.riskRules.blockedFindings',
                value: data['blockedFindings'] ?? 0,
              },
              { label: 'cyberSecurity.riskRules.blockedHasFix', value: data['blockedHasFix'] ?? 0 },
              {
                label: 'cyberSecurity.riskRules.blockedNotInfo',
                value: data['blockedNotInfo'] ?? 0,
              },
              { label: 'cyberSecurity.riskRules.blockedKev', value: data['blockedKev'] ?? 0 },
              {
                label: 'cyberSecurity.riskRules.blockedAttacked',
                value: data['blockedAttacked'] ?? 0,
              },
              {
                label: 'cyberSecurity.riskRules.blockedNeedsControl',
                value: data['blockedNeedsControl'] ?? 0,
              },
            ],
          };
        },
      );
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.riskRules.previewFailed'));
    }
  }

  private async showVulnerability(row: ConfigurableCrudRecord): Promise<void> {
    try {
      const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
        `cyber-security/vulnerabilities/${encodeURIComponent(String(row['code']))}`,
      );
      const item = response?.data ?? row;
      const code = String(item['code'] ?? '');
      const links = [
        ...(code.startsWith('CVE-') ? [`https://nvd.nist.gov/vuln/detail/${code}`] : []),
        `https://osv.dev/vulnerability/${encodeURIComponent(code)}`,
      ];
      openDataViewerDialog(this.dialog, {
        title: code,
        description: String(item['kevName'] ?? item['summary'] ?? ''),
        status: { label: 'cyberSecurity.vuln.priority', value: String(row['priority'] ?? '') },
        details: [
          { label: 'CVSS', value: item['cvssScore'] ?? '', translate: false },
          {
            label: 'cyberSecurity.vuln.vector',
            value: item['cvssVector'] ?? '',
            monospace: true,
            translate: false,
          },
          { label: 'EPSS', value: item['epssScore'] ?? '', translate: false },
          {
            label: 'cyberSecurity.vuln.epssPercentile',
            value: item['epssPercentile'] ?? '',
            translate: false,
          },
          { label: 'KEV', value: item['kev'] ? this.t('Yes') : this.t('No') },
          { label: 'cyberSecurity.vuln.kevDue', value: item['kevDueDate'] ?? '', translate: false },
          {
            label: 'cyberSecurity.vuln.kevRansomware',
            value: item['kevRansomware'] ? this.t('Yes') : this.t('No'),
          },
          {
            label: 'cyberSecurity.vuln.published',
            value: item['publishedAt'] ?? '',
            kind: 'datetime',
          },
        ],
        sections: [
          ...(item['details'] || item['summary']
            ? [
                {
                  title: 'cyberSecurity.vuln.description',
                  message: item['details'] ?? item['summary'],
                },
              ]
            : []),
          ...(item['kevAction']
            ? [{ title: 'cyberSecurity.vuln.kevAction', message: item['kevAction'] }]
            : []),
          {
            title: 'cyberSecurity.vuln.references',
            code: { value: links.join('\n'), format: 'text', copy: true },
          },
        ],
      });
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'cyberSecurity.vuln.loadFailed'));
    }
  }

  private async showVexStatement(row: ConfigurableCrudRecord): Promise<void> {
    const uuid = String(row['statementUUID'] ?? '').trim();
    let item = row;
    if (uuid) {
      try {
        const response = await this.api.get<{ data?: ConfigurableCrudRecord }>(
          `cyber-security/vex-statements/${encodeURIComponent(uuid)}`,
        );
        item = response?.data ?? row;
      } catch {
        // The list record still contains the useful detail fields.
      }
    }
    openDataViewerDialog(this.dialog, {
      title: String(item['code'] ?? 'cyberSecurity.vex.title'),
      description: vexScopeValue(item['package'], (key) => this.t(key)),
      details: [
        {
          label: 'cyberSecurity.vuln.package',
          value: vexScopeValue(item['package'], (key) => this.t(key)),
          translate: false,
        },
        {
          label: 'cyberSecurity.vuln.installed',
          value: vexScopeValue(item['installedVersion'], (key) => this.t(key)),
          translate: false,
        },
        {
          label: 'cyberSecurity.vex.validUntil',
          value: item['validUntil'] ?? '',
          kind: 'date-only',
        },
        {
          label: 'cyberSecurity.vex.proposedByAgent',
          value: item['proposedByAgent'] ? this.t('Yes') : this.t('No'),
        },
        ...(item['opsApprovalUUID']
          ? [
              {
                label: 'cyberSecurity.vex.opsApproval',
                value: item['opsApprovalUUID'],
                monospace: true,
              },
            ]
          : []),
        {
          label: 'cyberSecurity.vex.justification.label',
          value: item['justification'] ?? '',
          translate: true,
        },
        {
          label: 'cyberSecurity.vex.evidence',
          value: item['evidence'] ?? '',
          translate: false,
          wide: true,
        },
      ],
    });
  }

  /** Rule-based "how to fix" of one finding (command, restart, advisory and links from the API). */
  showRemediation(finding: ConfigurableCrudRecord): void {
    const fix = (finding['remediation'] ?? {}) as {
      action?: string;
      command?: string | null;
      restart?: string;
      advisory?: string | null;
      advisoryUrl?: string | null;
      links?: Array<{ kind: string; url: string }>;
    };
    const update = fix.action === 'update';
    const links = [
      ...(fix.advisoryUrl ? [fix.advisoryUrl] : []),
      ...(fix.links ?? []).map((link) => link.url),
    ];
    const windowsOs = isWindowsOsPackage(finding['package']);
    openDataViewerDialog(this.dialog, {
      title: 'cyberSecurity.vuln.howToFix',
      description: `${finding['code'] ?? ''} · ${finding['agentName'] ?? ''}`,
      details: [
        {
          label: 'cyberSecurity.vuln.package',
          value: findingPackageLabel(finding['package'], (key) => this.t(key)),
          translate: false,
        },
        {
          label: 'cyberSecurity.vuln.installed',
          value: finding['installedVersion'] ?? '',
          monospace: true,
          translate: false,
        },
        {
          label: windowsOs ? 'cyberSecurity.vuln.fixedBuild' : 'cyberSecurity.vuln.fixedVersion',
          value: finding['fixedVersion'] ?? '',
          monospace: true,
          translate: false,
        },
        {
          label: windowsOs ? 'cyberSecurity.vuln.kbAdvisory' : 'cyberSecurity.vuln.advisory',
          value: fix.advisory ?? '',
          translate: false,
        },
        {
          label: 'cyberSecurity.vuln.exposed',
          value: finding['exposed'] ? this.t('Yes') : this.t('No'),
        },
        {
          label: 'cyberSecurity.vuln.attacked',
          value: finding['attacked'] ? this.t('Yes') : this.t('No'),
        },
        ...(finding['status'] === 'accepted_risk'
          ? [
              {
                label: 'cyberSecurity.vuln.riskUntil',
                value: finding['riskAcceptedUntil'] ?? '',
                kind: 'datetime' as const,
              },
              { label: 'cyberSecurity.vuln.riskReason', value: finding['riskReason'] ?? '' },
              {
                label: 'cyberSecurity.vuln.riskAcceptedVia',
                value: this.t(`cyberSecurity.vuln.riskVia.${finding['riskAcceptedVia'] ?? 'app'}`),
              },
            ]
          : []),
      ],
      sections: [
        update && fix.command
          ? {
              title: 'cyberSecurity.vuln.updateCommand',
              code: { value: fix.command, format: 'shell', copy: true },
            }
          : {
              title: 'cyberSecurity.vuln.mitigate',
              message: this.t('cyberSecurity.vuln.mitigateSteps'),
            },
        {
          title: 'cyberSecurity.vuln.restart',
          message: this.t(`cyberSecurity.vuln.restart.${fix.restart ?? 'service'}`),
        },
        ...(links.length
          ? [
              {
                title: 'cyberSecurity.vuln.references',
                code: { value: links.join('\n'), format: 'text' as const, copy: true },
              },
            ]
          : []),
      ],
    });
  }

  override statusChipTooltip(row: ConfigurableCrudRecord, column: ConfigurableCrudColumn): string {
    if (this.cyberSection !== 'inventory' || column.id !== 'coverage') {
      return super.statusChipTooltip(row, column);
    }
    const reason = String(row['vulnCoverageReason'] ?? '').trim();
    const reasonKey = coverageReasonKey(reason, row['vulnCoverage']);
    const reasonText = reasonKey ? this.t(reasonKey) : reason;
    const at = row['vulnCoverageAt'];
    const formattedAt =
      typeof at === 'string' || typeof at === 'number'
        ? this.dateTime.formatDateTime(at, 'short', 'short')
        : '';
    if (reasonText && formattedAt) {
      return `${reasonText} · ${formattedAt}`;
    }
    return reasonText || formattedAt;
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key === 'jobs') await this.showJobs(row);
    if (action.key === 'details') this.showDetails(row);
    if (action.key === 'vulnerability') await this.showVulnerability(row);
    if (action.key === 'platformExposure') await this.showPlatformExposure(row);
  }

  private async showJobs(row: ConfigurableCrudRecord): Promise<void> {
    if (!row['agentUUID']) return;
    try {
      const params = new URLSearchParams({ agentUUID: String(row['agentUUID']), limit: '20' });
      const response = await this.api.get<{ data?: { items?: ConfigurableCrudRecord[] } }>(
        `cyber-security/jobs?${params.toString()}`,
      );
      openDataViewerDialog(this.dialog, {
        title: 'Job details',
        description: String(row['agentName'] ?? row['agentUUID']),
        sections: [
          {
            title: 'Recent jobs',
            table: {
              columns: [
                { key: 'command', label: 'Command', monospace: true, translate: false },
                { key: 'status', label: 'Status' },
                { key: 'progressPercent', label: 'Progress' },
                { key: 'progressMessage', label: 'Message', translate: false },
                { key: 'dateCreated', label: 'Created at', kind: 'datetime' },
              ],
              rows: response?.data?.items ?? [],
              emptyLabel: 'No jobs found.',
            },
          },
        ],
      });
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'Failed to load job details.'));
    }
  }

  private showDetails(row: ConfigurableCrudRecord): void {
    const formatDate = (value: unknown) =>
      typeof value === 'string' || typeof value === 'number'
        ? this.dateTime.formatDateTime(value)
        : '';
    if (this.cyberSection === 'alerts') {
      openDataViewerDialog(this.dialog, cyberAlertDetails(row, formatDate));
      return;
    }
    if (this.cyberSection === 'decisions') {
      openDataViewerDialog(this.dialog, cyberDecisionDetails(row, formatDate));
      return;
    }
    openDataViewerDialog(this.dialog, {
      title: 'Details',
      sections: [{ title: 'Record', code: { value: row, format: 'json', copy: true } }],
    });
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      enabled: Number(payload['enabled'] ?? 1),
      reason: payload['reason'] || null,
    };
  }
}
