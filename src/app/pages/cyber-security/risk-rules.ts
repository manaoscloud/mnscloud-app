import {
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';

const accountLookup = {
  endpoint: 'cyber-security/accounts?status=1',
  uuidField: 'CyaUUID',
  labelField: 'CyaName',
};

const agentLookup = {
  endpoint: 'cyber-security/servers',
  uuidField: 'agentUUID',
  labelField: 'agentName',
};

export const riskRuleReasonCodes: ConfigurableCrudOption[] = [
  { value: 'no_vendor_fix', label: 'cyberSecurity.vuln.reasonCode.no_vendor_fix' },
  { value: 'compensating_control', label: 'cyberSecurity.vuln.reasonCode.compensating_control' },
  { value: 'not_exploitable', label: 'cyberSecurity.vuln.reasonCode.not_exploitable' },
  { value: 'risk_accepted', label: 'cyberSecurity.vuln.reasonCode.risk_accepted' },
];

const statuses: ConfigurableCrudOption[] = [
  { value: 'pending_approval', label: 'cyberSecurity.riskRules.status.pending_approval' },
  { value: 'active', label: 'cyberSecurity.riskRules.status.active' },
  { value: 'revoked', label: 'cyberSecurity.riskRules.status.revoked' },
  { value: 'expired', label: 'cyberSecurity.riskRules.status.expired' },
];

const createdViaOptions: ConfigurableCrudOption[] = [
  { value: 'app', label: 'cyberSecurity.riskRules.createdVia.app' },
  { value: 'portal', label: 'cyberSecurity.riskRules.createdVia.portal' },
];

export const distroStateOptions: ConfigurableCrudOption[] = [
  { value: 'not_affected', label: 'cyberSecurity.vuln.distroState.not_affected' },
  { value: 'affected', label: 'cyberSecurity.vuln.distroState.affected' },
  { value: 'fix_deferred', label: 'cyberSecurity.vuln.distroState.fix_deferred' },
  { value: 'will_not_fix', label: 'cyberSecurity.vuln.distroState.will_not_fix' },
  { value: 'end_of_life', label: 'cyberSecurity.vuln.distroState.end_of_life' },
  { value: 'under_investigation', label: 'cyberSecurity.vuln.distroState.under_investigation' },
];

export const distroStateFilterOptions: ConfigurableCrudOption[] = [
  ...distroStateOptions,
  { value: 'none', label: 'cyberSecurity.vuln.distroState.none' },
];

export const distroStateColumnOptions: ConfigurableCrudOption[] = [
  ...distroStateOptions,
  { value: '', label: 'cyberSecurity.vuln.distroState.unknown' },
];

export const distroStateChipClass = (value: unknown): string =>
  value === 'will_not_fix' || value === 'end_of_life'
    ? 'chip-failed'
    : value === 'fix_deferred' || value === 'under_investigation'
      ? 'chip-warning'
      : 'chip-skipped';

export const distroStateColumn: ConfigurableCrudColumn = {
  id: 'distroState',
  label: 'cyberSecurity.vuln.distroState.label',
  field: 'distroState',
  kind: 'status',
  options: distroStateColumnOptions,
  chipClass: distroStateChipClass,
};

export const localDateOnly = (daysFromToday: number): string => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + daysFromToday);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
};

export const riskRulePreviewBody = (values: ConfigurableCrudRecord): ConfigurableCrudRecord => ({
  accountUUID: values['accountUUID'] || undefined,
  agentUUID: values['agentUUID'] || undefined,
  vulnCode: values['vulnCode'] || undefined,
  package: values['package'] || undefined,
  osId: values['osId'] || undefined,
  osVersionId: values['osVersionId'] || undefined,
  maxCvss: values['maxCvss'] === '' ? undefined : values['maxCvss'],
  reasonCode: values['reasonCode'],
  compensatingControl: values['compensatingControl'] || undefined,
  distroState: values['distroState'] || undefined,
});

let previewHandler: ((values: ConfigurableCrudRecord) => void | Promise<void>) | null = null;
export const setRiskRulePreviewHandler = (handler: typeof previewHandler): void => {
  previewHandler = handler;
};

const previewButton = {
  icon: 'visibility',
  tooltip: 'cyberSecurity.riskRules.preview',
  onClick: ({ values }: { values: ConfigurableCrudRecord }) => previewHandler?.(values),
};

const criteriaSummary = (row: ConfigurableCrudRecord): string =>
  [row['vulnCode'], row['package'], row['osId'], row['osVersionId']].filter(Boolean).join(' · ');

const scopeSummary = (row: ConfigurableCrudRecord, t: (key: string) => string): string => {
  if (!row['accountUUID'] && !row['agentUUID']) return t('cyberSecurity.riskRules.allTenant');
  return String(row['agentName'] ?? row['accountName'] ?? row['accountUUID'] ?? '');
};

const tone = (value: unknown): string =>
  value === 'active'
    ? 'chip-success'
    : value === 'pending_approval'
      ? 'chip-queued'
      : value === 'revoked' || value === 'expired'
        ? 'chip-skipped'
        : 'chip-warning';

export function riskRuleForm(initialValues: ConfigurableCrudRecord = {}): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'cyber-security/risk-rules',
    uuidField: 'ruleUUID',
    pageTitle: 'cyberSecurity.riskRules.title',
    pageDescription: 'cyberSecurity.riskRules.description',
    createTitle: 'cyberSecurity.riskRules.create',
    savedMessage: 'cyberSecurity.riskRules.saved',
    statusFilter: false,
    initialValues: {
      validUntil: localDateOnly(90),
      reasonCode: 'no_vendor_fix',
      compensatingControl: '',
      ...initialValues,
    },
    payload: (values) => ({
      name: values['name'],
      accountUUID: values['accountUUID'] || undefined,
      agentUUID: values['agentUUID'] || undefined,
      vulnCode: values['vulnCode'] || undefined,
      package: values['package'] || undefined,
      osId: values['osId'] || undefined,
      osVersionId: values['osVersionId'] || undefined,
      maxCvss: values['maxCvss'] === '' ? undefined : values['maxCvss'],
      distroState: values['distroState'] || undefined,
      reasonCode: values['reasonCode'],
      reason: values['reason'],
      compensatingControl: values['compensatingControl'] || undefined,
      validUntil: values['validUntil'],
    }),
    columns: [],
    fields: [
      {
        key: 'name',
        label: 'cyberSecurity.riskRules.name',
        required: true,
        minLength: 3,
        maxLength: 120,
        help: 'cyberSecurity.riskRules.approvalHelp',
        suffixButtons: [previewButton],
      },
      {
        key: 'accountUUID',
        label: 'cyberSecurity.account',
        type: 'search-select',
        remoteLookup: accountLookup,
        quickCreate: false,
        quickCreateExemptReason: 'Cyber Security accounts are managed separately.',
      },
      {
        key: 'agentUUID',
        label: 'cyberSecurity.riskRules.server',
        type: 'search-select',
        remoteLookup: agentLookup,
        quickCreate: false,
        quickCreateExemptReason: 'Servers are managed by Cyber Security.',
      },
      { key: 'vulnCode', label: 'cyberSecurity.riskRules.cve', maxLength: 64 },
      { key: 'package', label: 'cyberSecurity.vuln.package', maxLength: 255 },
      { key: 'osId', label: 'cyberSecurity.riskRules.osId', maxLength: 32 },
      { key: 'osVersionId', label: 'cyberSecurity.riskRules.osVersionId', maxLength: 32 },
      { key: 'maxCvss', label: 'cyberSecurity.riskRules.maxCvss', type: 'number', positive: true },
      {
        key: 'distroState',
        label: 'cyberSecurity.vuln.distroState.label',
        type: 'select',
        options: distroStateOptions,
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
      {
        key: 'validUntil',
        label: 'cyberSecurity.vuln.riskUntil',
        type: 'date',
        required: true,
        minToday: true,
        maxTodayDays: 180,
        help: 'cyberSecurity.riskRules.validUntilHelp',
      },
    ],
  });
}

const columns: ConfigurableCrudColumn[] = [
  { id: 'id', label: 'ID', field: 'id', uuidField: 'ruleUUID', kind: 'identity' },
  { id: 'name', label: 'cyberSecurity.riskRules.name', field: 'name' },
  { id: 'scope', label: 'cyberSecurity.riskRules.scope', value: (row, t) => scopeSummary(row, t) },
  { id: 'criteria', label: 'cyberSecurity.riskRules.criteria', value: criteriaSummary },
  {
    id: 'reasonCode',
    label: 'cyberSecurity.vuln.reasonCode',
    field: 'reasonCode',
    options: riskRuleReasonCodes,
  },
  distroStateColumn,
  { id: 'validUntil', label: 'cyberSecurity.vuln.riskUntil', field: 'validUntil', kind: 'date' },
  {
    id: 'status',
    label: 'Status',
    field: 'status',
    kind: 'status',
    options: statuses,
    chipClass: tone,
  },
  {
    id: 'createdVia',
    label: 'cyberSecurity.riskRules.createdVia',
    field: 'createdVia',
    kind: 'status',
    options: createdViaOptions,
  },
  {
    id: 'accepted',
    label: 'cyberSecurity.riskRules.acceptedFindings',
    field: 'acceptedFindings',
    kind: 'number',
  },
  { id: 'createdBy', label: 'cyberSecurity.riskRules.createdBy', field: 'createdByName' },
  { id: 'approvedBy', label: 'cyberSecurity.riskRules.approvedBy', field: 'approvedByName' },
];

export const riskRulesConfig: ConfigurableCrudConfig = defineCrud({
  endpoint: 'cyber-security/risk-rules',
  uuidField: 'ruleUUID',
  pageTitle: 'cyberSecurity.riskRules.title',
  pageDescription: 'cyberSecurity.riskRules.description',
  createTitle: 'cyberSecurity.riskRules.create',
  savedMessage: 'cyberSecurity.riskRules.saved',
  canEdit: false,
  canDelete: false,
  serverSidePagination: true,
  statusMode: 'string',
  activeValue: 'active',
  inactiveValue: 'revoked',
  statusOptions: statuses,
  statusFilterOptions: [
    { value: 'active', label: 'cyberSecurity.riskRules.status.active' },
    { value: 'pending_approval', label: 'cyberSecurity.riskRules.status.pending_approval' },
    { value: '', label: 'All' },
  ],
  initialValues: riskRuleForm().initialValues,
  fields: riskRuleForm().fields,
  columns,
  rowActions: [
    {
      key: 'approve',
      label: 'cyberSecurity.riskRules.approve',
      icon: 'verified',
      visible: (row) => row['status'] === 'pending_approval',
      request: {
        method: 'post',
        endpoint: (row) => `cyber-security/risk-rules/${row['ruleUUID']}/approve`,
        successMessage: 'cyberSecurity.riskRules.approved',
      },
    },
    {
      key: 'revoke',
      label: 'cyberSecurity.riskRules.revoke',
      icon: 'undo',
      visible: (row) => row['status'] === 'pending_approval' || row['status'] === 'active',
      request: {
        method: 'post',
        endpoint: (row) => `cyber-security/risk-rules/${row['ruleUUID']}/revoke`,
        successMessage: 'cyberSecurity.riskRules.revoked',
        confirm: {
          title: 'cyberSecurity.riskRules.revoke',
          message: 'cyberSecurity.riskRules.revokeConfirm',
          confirmLabel: 'cyberSecurity.riskRules.revoke',
        },
      },
    },
  ],
});
