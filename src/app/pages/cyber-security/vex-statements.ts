import {
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { localDateOnly } from './risk-rules';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import { AuthService } from '../../services/auth.service';

const VEX_ACCEPT_PERMISSION = 'tenant.cyber-security.vulnerabilities.accept';
/** Must match the CyberSecurityFinding installed-version column. */
export const VEX_INSTALLED_VERSION_MAX_LENGTH = 128;
let canAcceptVex = false;
let authContextReady = false;

/** Supplies the live session context to the static CRUD configuration callbacks. */
export const setVexStatementAuthContext = (auth: AuthService): void => {
  canAcceptVex = hasEffectivePermission(auth.user()?.permissions ?? [], VEX_ACCEPT_PERMISSION);
  authContextReady = true;
};

export const vexStatementMutationsAllowed = (): boolean => canAcceptVex;

/** An empty package or version scope means the statement covers any of them. */
export const vexScopeValue = (value: unknown, translate: (key: string) => string): string =>
  String(value ?? '').trim() || translate('Any');

let vexStatementDetailHandler: ((row: ConfigurableCrudRecord) => void) | null = null;
export const setVexStatementDetailHandler = (handler: typeof vexStatementDetailHandler): void => {
  vexStatementDetailHandler = handler;
};

export const vexJustificationOptions: ConfigurableCrudOption[] = [
  {
    value: 'component_not_present',
    label: 'cyberSecurity.vex.justification.component_not_present',
  },
  {
    value: 'vulnerable_code_not_present',
    label: 'cyberSecurity.vex.justification.vulnerable_code_not_present',
  },
  {
    value: 'vulnerable_code_not_in_execute_path',
    label: 'cyberSecurity.vex.justification.vulnerable_code_not_in_execute_path',
  },
  {
    value: 'vulnerable_code_cannot_be_controlled_by_adversary',
    label: 'cyberSecurity.vex.justification.vulnerable_code_cannot_be_controlled_by_adversary',
  },
  {
    value: 'inline_mitigations_already_exist',
    label: 'cyberSecurity.vex.justification.inline_mitigations_already_exist',
  },
];

export const vexStatementStatuses: ConfigurableCrudOption[] = [
  { value: 'pending_approval', label: 'cyberSecurity.vex.status.pending_approval' },
  { value: 'active', label: 'cyberSecurity.vex.status.active' },
  { value: 'revoked', label: 'cyberSecurity.vex.status.revoked' },
  { value: 'expired', label: 'cyberSecurity.vex.status.expired' },
];

export const vexOriginOptions: ConfigurableCrudOption[] = [
  { value: 'manual', label: 'cyberSecurity.vex.origin.manual' },
  { value: 'openvex', label: 'cyberSecurity.vex.origin.openvex' },
  { value: 'csaf', label: 'cyberSecurity.vex.origin.csaf' },
];

export const vexOriginLabel = (value: unknown): string => {
  if (value === 'openvex') return 'cyberSecurity.vex.origin.openvex';
  if (value === 'csaf') return 'cyberSecurity.vex.origin.csaf';
  return 'cyberSecurity.vex.origin.manual';
};

export const vexOriginTone = (value: unknown): string =>
  value === 'openvex' || value === 'csaf' ? 'chip-queued' : 'chip-skipped';

const VEX_ERROR_CODES = new Set([
  'same_user',
  'not_pending',
  'no_findings',
  'invalid_justification',
  'evidence_required',
  'invalid_validity',
  'kev',
  'vex_document_invalid_json',
  'vex_format_unsupported',
  'vex_document_missing_id',
  'vex_document_too_complex',
  'vex_document_too_large',
  'vex_too_many_items',
  'vex_import_busy',
]);

const unwrapVexErrorCode = (value: unknown, depth = 0): string | null => {
  if (typeof value === 'string') return VEX_ERROR_CODES.has(value) ? value : null;
  if (!value || typeof value !== 'object' || depth > 3) return null;
  const record = value as { code?: unknown; error?: unknown };
  if (typeof record.code === 'string' && VEX_ERROR_CODES.has(record.code)) return record.code;
  if (record.error !== undefined) return unwrapVexErrorCode(record.error, depth + 1);
  return null;
};

/** Extracts a known VEX error code from an API error envelope, if present. */
export const vexErrorCode = (error: unknown): string | null => unwrapVexErrorCode(error);

/** Maps a known VEX error code (or error envelope) to its translation key. */
export const vexErrorKey = (error: unknown): string | null => {
  if (typeof error === 'string' && VEX_ERROR_CODES.has(error)) {
    return `cyberSecurity.vex.error.${error}`;
  }
  const code = vexErrorCode(error);
  return code ? `cyberSecurity.vex.error.${code}` : null;
};

const tone = (value: unknown): string =>
  value === 'active'
    ? 'chip-success'
    : value === 'pending_approval'
      ? 'chip-queued'
      : 'chip-skipped';

const canApprove = (row: ConfigurableCrudRecord): boolean => {
  return (
    (!authContextReady || canAcceptVex) &&
    row['status'] === 'pending_approval' &&
    row['canApprove'] !== false &&
    row['isCreator'] === false
  );
};

export const vexStatementPreviewBody = (
  values: ConfigurableCrudRecord,
): ConfigurableCrudRecord => ({
  code: values['code'] || undefined,
  osId: values['osId'] || undefined,
  osVersionId: values['osVersionId'] || undefined,
  package: values['package'] || undefined,
  installedVersion: values['installedVersion'] || undefined,
  cyberAccountUUID: values['cyberAccountUUID'] || undefined,
});

let previewHandler: ((values: ConfigurableCrudRecord) => void | Promise<void>) | null = null;
export const setVexStatementPreviewHandler = (handler: typeof previewHandler): void => {
  previewHandler = handler;
};

const previewButton = {
  icon: 'visibility',
  tooltip: 'cyberSecurity.vex.preview',
  onClick: ({ values }: { values: ConfigurableCrudRecord }) => previewHandler?.(values),
};

export function vexStatementForm(
  initialValues: ConfigurableCrudRecord = {},
): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'cyber-security/vex-statements',
    uuidField: 'statementUUID',
    pageTitle: 'cyberSecurity.vex.title',
    pageDescription: 'cyberSecurity.vex.description',
    createTitle: 'cyberSecurity.vex.declare',
    savedMessage: 'cyberSecurity.vex.created',
    statusFilter: false,
    initialValues: {
      validUntil: localDateOnly(180),
      justification: 'component_not_present',
      ...initialValues,
    },
    payload: (values) => ({
      code: values['code'],
      osId: values['osId'],
      osVersionId: values['osVersionId'],
      package: values['package'],
      installedVersion: values['installedVersion'],
      cyberAccountUUID: values['cyberAccountUUID'] || undefined,
      justification: values['justification'],
      evidence: values['evidence'],
      validUntil: values['validUntil'],
    }),
    columns: [],
    fields: [
      {
        key: 'code',
        label: 'cyberSecurity.vex.code',
        required: true,
        maxLength: 64,
        disabledWhen: () => true,
        suffixButtons: [previewButton],
      },
      {
        key: 'osId',
        label: 'cyberSecurity.vex.osId',
        required: true,
        maxLength: 32,
        disabledWhen: () => true,
      },
      {
        key: 'osVersionId',
        label: 'cyberSecurity.vex.osVersionId',
        required: true,
        maxLength: 32,
        disabledWhen: () => true,
      },
      {
        key: 'package',
        label: 'cyberSecurity.vuln.package',
        required: true,
        maxLength: 255,
        disabledWhen: () => true,
      },
      {
        key: 'installedVersion',
        label: 'cyberSecurity.vuln.installed',
        required: true,
        maxLength: VEX_INSTALLED_VERSION_MAX_LENGTH,
        disabledWhen: () => true,
      },
      {
        key: 'justification',
        label: 'cyberSecurity.vex.justification.label',
        type: 'select',
        required: true,
        options: vexJustificationOptions,
      },
      {
        key: 'evidence',
        label: 'cyberSecurity.vex.evidence',
        type: 'textarea',
        required: true,
        minLength: 20,
        maxLength: 5000,
        span: 4,
      },
      {
        key: 'validUntil',
        label: 'cyberSecurity.vex.validUntil',
        type: 'date',
        required: true,
        minToday: true,
        maxTodayDays: 180,
        help: 'cyberSecurity.vex.validUntilHelp',
      },
    ],
  });
}

const columns: ConfigurableCrudColumn[] = [
  { id: 'code', label: 'CVE', field: 'code', translateValue: false },
  {
    id: 'package',
    label: 'cyberSecurity.vuln.package',
    field: 'package',
    translateValue: false,
    value: (row, t) => vexScopeValue(row['package'], t),
  },
  {
    id: 'installedVersion',
    label: 'cyberSecurity.vuln.installed',
    field: 'installedVersion',
    translateValue: false,
    value: (row, t) => vexScopeValue(row['installedVersion'], t),
  },
  {
    id: 'justification',
    label: 'cyberSecurity.vex.justification.label',
    field: 'justification',
    options: vexJustificationOptions,
  },
  { id: 'validUntil', label: 'cyberSecurity.vex.validUntil', field: 'validUntil', kind: 'date-only' },
  {
    id: 'proposedByAgent',
    label: 'cyberSecurity.vex.proposedByAgent',
    field: 'proposedByAgent',
    kind: 'boolean',
  },
  {
    id: 'findingCount',
    label: 'cyberSecurity.vex.findingCount',
    field: 'findingCount',
    kind: 'number',
  },
  {
    id: 'origin',
    label: 'cyberSecurity.vex.origin.label',
    field: 'origin',
    kind: 'status',
    options: vexOriginOptions,
    chipClass: vexOriginTone,
    value: (row) => vexOriginLabel(row['origin']),
  },
  {
    id: 'status',
    label: 'Status',
    field: 'status',
    kind: 'status',
    options: vexStatementStatuses,
    chipClass: tone,
  },
  { id: 'createdBy', label: 'cyberSecurity.vex.createdBy', field: 'createdByName' },
  { id: 'approvedBy', label: 'cyberSecurity.vex.approvedBy', field: 'approvedByName' },
];

export const vexStatementsConfig: ConfigurableCrudConfig = defineCrud({
  endpoint: 'cyber-security/vex-statements',
  uuidField: 'statementUUID',
  pageTitle: 'cyberSecurity.vex.title',
  pageDescription: 'cyberSecurity.vex.description',
  createTitle: 'cyberSecurity.vex.declare',
  canCreate: false,
  canEdit: false,
  canDelete: false,
  serverSidePagination: true,
  statusMode: 'string',
  activeValue: 'active',
  inactiveValue: 'revoked',
  statusOptions: vexStatementStatuses,
  statusFilterOptions: [...vexStatementStatuses, { value: '', label: 'All' }],
  filterActions: [
    {
      key: 'importVex',
      label: 'cyberSecurity.vex.import.action',
      icon: 'upload_file',
      tooltip: 'cyberSecurity.vex.import.help',
    },
  ],
  canSelectRow: (row) => row['status'] === 'pending_approval',
  bulkActions: [
    {
      key: 'approveSelected',
      label: 'cyberSecurity.vex.approveSelected',
      icon: 'verified',
      max: 200,
      visible: () => vexStatementMutationsAllowed(),
      run: () => false,
    },
  ],
  fields: [],
  initialValues: {},
  columns,
  rowActions: [
    {
      key: 'details',
      label: 'Details',
      icon: 'visibility',
      run: (row) => vexStatementDetailHandler?.(row),
    },
    {
      key: 'approve',
      label: 'cyberSecurity.vex.approve',
      icon: 'verified',
      visible: canApprove,
      request: {
        method: 'post',
        endpoint: (row) => `cyber-security/vex-statements/${row['statementUUID']}/approve`,
        successMessage: 'cyberSecurity.vex.approved',
      },
    },
    {
      key: 'revoke',
      label: 'cyberSecurity.vex.revoke',
      icon: 'undo',
      visible: (row) =>
        canAcceptVex && (row['status'] === 'pending_approval' || row['status'] === 'active'),
      request: {
        method: 'post',
        endpoint: (row) => `cyber-security/vex-statements/${row['statementUUID']}/revoke`,
        body: () => ({ reason: '' }),
        successMessage: 'cyberSecurity.vex.revoked',
        confirm: {
          title: 'cyberSecurity.vex.revoke',
          message: 'cyberSecurity.vex.revokeConfirm',
          confirmLabel: 'cyberSecurity.vex.revoke',
        },
      },
    },
  ],
});

export const notAffectedSourceOptions: ConfigurableCrudOption[] = [
  { value: 'distro', label: 'cyberSecurity.vex.source.distro' },
  { value: 'statement', label: 'cyberSecurity.vex.source.statement' },
];
