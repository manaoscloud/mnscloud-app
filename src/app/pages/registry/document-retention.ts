import {
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** The API keeps a document "until its basis date is filled" with this sentinel date. */
export const DOCUMENT_RETENTION_PENDING_DATE = '9999-12-31';

export const DOCUMENT_RETENTION_BASIS_OPTIONS = [
  { value: 'created', label: 'documents.retention.basis.created' },
  { value: 'issue', label: 'documents.retention.basis.issue' },
  { value: 'expiry', label: 'documents.retention.basis.expiry' },
];

export function documentOnLegalHold(row: ConfigurableCrudRecord): boolean {
  return Number(row['RdcLegalHold'] ?? 0) === 1 || row['RdcLegalHold'] === true;
}

export function documentOnCustomerHold(row: ConfigurableCrudRecord): boolean {
  return Number(row['RdcCustomerHold'] ?? 0) === 1 || row['RdcCustomerHold'] === true;
}

export function gedCustomerMode(row: ConfigurableCrudRecord): boolean {
  return String(row['GacOperationMode'] ?? '').toLowerCase() === 'customer';
}

export function documentDisposalState(row: ConfigurableCrudRecord): string {
  const state = row['RdcDisposalState'];
  return typeof state === 'string' ? state : '';
}

/** UUIDs compare case-insensitively and without dashes (the API and the session differ). */
export function normalizeUuid(value: unknown): string {
  return typeof value === 'string' ? value.replace(/-/g, '').trim().toLowerCase() : '';
}

export function documentDisposalRequestedBy(
  row: ConfigurableCrudRecord,
  userUuid: string | null | undefined,
): boolean {
  const requester = normalizeUuid(row['RdcDisposalRequestedByUserUUID']);
  return !!requester && requester === normalizeUuid(userUuid);
}

export function documentRetentionUntilText(row: ConfigurableCrudRecord, t: Translate): string {
  const raw = row['RdcRetentionUntil'];
  if (raw === null || raw === undefined || raw === '') return '-';
  const text = String(raw);
  if (text.startsWith(DOCUMENT_RETENTION_PENDING_DATE)) {
    return t('documents.retention.keptUntilBase');
  }
  const day = text.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

export function documentLegalHoldText(row: ConfigurableCrudRecord, t: Translate): string {
  return documentOnLegalHold(row) ? t('documents.retention.legalHold') : '-';
}

export function documentLegalHoldChipClass(row: ConfigurableCrudRecord): string {
  return documentOnLegalHold(row) ? 'chip-failed' : 'chip-skipped';
}

export function documentCustomerHoldText(row: ConfigurableCrudRecord, t: Translate): string {
  return documentOnCustomerHold(row) ? t('documents.retention.customerHold') : '-';
}

export function documentCustomerHoldChipClass(row: ConfigurableCrudRecord): string {
  return documentOnCustomerHold(row) ? 'chip-warning' : 'chip-skipped';
}

export function documentCustomerHoldAtText(row: ConfigurableCrudRecord): string {
  return row['RdcCustomerHoldAt'] ? isoToLocalDateTime(row['RdcCustomerHoldAt']) : '-';
}

export function documentDisposalText(row: ConfigurableCrudRecord, t: Translate): string {
  switch (documentDisposalState(row)) {
    case 'requested':
      return t('documents.retention.disposalRequested');
    case 'disposed':
      return t('documents.retention.disposed');
    default:
      return '-';
  }
}

export function documentDisposalChipClass(row: ConfigurableCrudRecord): string {
  switch (documentDisposalState(row)) {
    case 'requested':
      return 'chip-warning';
    case 'disposed':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
}

export function isoToLocalDateTime(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  // The API stores UTC; a value without a zone (`YYYY-MM-DD HH:MM:SS`) is read as UTC, never local.
  const trimmed = value.trim();
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/.test(trimmed)
    ? trimmed
    : `${trimmed.split(' ').join('T')}Z`;
  const date = new Date(zoned);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function localDateTimeToIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

const hiddenField = (key: string, source?: string): ConfigurableCrudField => ({
  key,
  source,
  label: 'documents.revision',
  hiddenWhen: () => true,
});

export type DocumentRetentionActionOptions = {
  /** Collection endpoint that owns the document (`<endpoint>/<uuid>/...`). */
  endpoint: (row: ConfigurableCrudRecord) => string;
  canManage: () => boolean;
  /** Disposal also needs the delete permission of the owning resource (defaults to canManage). */
  canDispose?: () => boolean;
  currentUserUuid: () => string | null | undefined;
  /** Digitization edits the loaded document, so the list pages that cannot load it omit it. */
  digitization?: boolean;
};

/** Digitization metadata, legal hold and disposal actions shared by every document list. */
export function documentRetentionRowActions(
  options: DocumentRetentionActionOptions,
): ConfigurableCrudRowAction[] {
  const { endpoint, canManage, currentUserUuid } = options;
  const canDispose = () => canManage() && (options.canDispose ? options.canDispose() : true);
  const notDisposed = (row: ConfigurableCrudRecord) => documentDisposalState(row) !== 'disposed';

  const holdForm = (row: ConfigurableCrudRecord, hold: boolean): ConfigurableCrudConfig =>
    defineCrud({
      endpoint: `${endpoint(row)}/${row['RdcUUID']}/legal-hold`,
      uuidField: 'RdcUUID',
      pageTitle: hold ? 'documents.retention.placeHold' : 'documents.retention.releaseHold',
      pageDescription: 'documents.retention.holdDescription',
      createTitle: hold ? 'documents.retention.placeHold' : 'documents.retention.releaseHold',
      savedMessage: 'documents.retention.holdSaved',
      initialValues: {
        revision: row['RdcRevision'],
        hold,
        reason: '',
        operationMode: row['GacOperationMode'] ?? '',
      },
      payload: (values) => ({
        revision: values['revision'],
        hold: values['hold'],
        reason: values['reason'],
      }),
      fields: [
        hiddenField('revision'),
        hiddenField('hold'),
        {
          key: 'operationMode',
          label: 'ged.operation.mode.field',
          hiddenWhen: () => true,
        },
        {
          key: 'reason',
          label: 'documents.retention.reason',
          type: 'textarea',
          required: true,
          span: 4,
          helpWhen: ({ values }) =>
            gedCustomerMode(values)
              ? 'documents.retention.customerModeHoldHelp'
              : 'documents.retention.holdReasonHelp',
          // notes-tab-exempt: the reason is the only input of this action dialog.
        },
      ],
      columns: [],
    });

  const actions: ConfigurableCrudRowAction[] = [];
  if (options.digitization) {
    actions.push({
      key: 'digitization',
      label: 'documents.digitization.action',
      icon: 'document_scanner',
      visible: (row) => canManage() && notDisposed(row),
      form: (row) =>
        defineCrud({
          endpoint: endpoint(row),
          uuidField: 'RdcUUID',
          editRecordUUID: String(row['RdcUUID']),
          updateEndpoint: (current) => `${endpoint(row)}/${current['RdcUUID']}/digitization`,
          pageTitle: 'documents.digitization.action',
          pageDescription: 'documents.digitization.description',
          editTitle: 'documents.digitization.action',
          savedMessage: 'documents.digitization.saved',
          payload: (values) => ({
            revision: values['revision'],
            author: values['author'],
            subject: values['subject'],
            digitizedAt: localDateTimeToIso(values['digitizedAt']),
            place: values['place'],
            by: values['by'],
          }),
          fields: [
            hiddenField('revision', 'RdcRevision'),
            {
              key: 'author',
              source: 'RdcAuthor',
              label: 'documents.digitization.author',
              required: true,
              span: 1,
              help: 'documents.digitization.authorHelp',
            },
            {
              key: 'subject',
              source: 'RdcSubject',
              label: 'documents.digitization.subject',
              required: true,
              span: 1,
              help: 'documents.digitization.subjectHelp',
            },
            {
              key: 'digitizedAt',
              source: 'RdcDigitizedAt',
              label: 'documents.digitization.digitizedAt',
              type: 'datetime',
              required: true,
              span: 1,
              fromRecord: (value) => isoToLocalDateTime(value),
              help: 'documents.digitization.digitizedAtHelp',
            },
            {
              key: 'place',
              source: 'RdcDigitizedPlace',
              label: 'documents.digitization.place',
              required: true,
              span: 1,
              help: 'documents.digitization.placeHelp',
            },
            {
              key: 'by',
              source: 'RdcDigitizedBy',
              label: 'documents.digitization.by',
              required: true,
              span: 1,
              help: 'documents.digitization.byHelp',
            },
          ],
          columns: [],
        }),
    });
  }
  actions.push(
    {
      key: 'legal-hold',
      label: 'documents.retention.placeHold',
      icon: 'gavel',
      visible: (row) => canManage() && !documentOnLegalHold(row) && notDisposed(row),
      form: (row) => holdForm(row, true),
    },
    {
      key: 'release-hold',
      label: 'documents.retention.releaseHold',
      icon: 'lock_open',
      visible: (row) => canManage() && documentOnLegalHold(row),
      form: (row) => holdForm(row, false),
    },
    {
      key: 'request-disposal',
      label: 'documents.retention.requestDisposal',
      icon: 'delete_sweep',
      visible: (row) =>
        canDispose() &&
        !gedCustomerMode(row) &&
        !documentOnLegalHold(row) &&
        documentDisposalState(row) === '',
      form: (row) =>
        defineCrud({
          endpoint: `${endpoint(row)}/${row['RdcUUID']}/disposal`,
          uuidField: 'RdcUUID',
          pageTitle: 'documents.retention.requestDisposal',
          pageDescription: 'documents.retention.disposalDescription',
          createTitle: 'documents.retention.requestDisposal',
          savedMessage: 'documents.retention.disposalSaved',
          initialValues: { revision: row['RdcRevision'], reason: '' },
          fields: [
            hiddenField('revision'),
            {
              key: 'reason',
              label: 'documents.retention.reason',
              type: 'textarea',
              required: true,
              span: 4,
              help: 'documents.retention.disposalReasonHelp',
              // notes-tab-exempt: the reason is the only input of this action dialog.
            },
          ],
          columns: [],
        }),
    },
    {
      key: 'decide-disposal',
      label: 'documents.retention.decideDisposal',
      icon: 'rule',
      visible: (row) =>
        canDispose() &&
        !gedCustomerMode(row) &&
        documentDisposalState(row) === 'requested' &&
        !documentDisposalRequestedBy(row, currentUserUuid()),
      form: (row) =>
        defineCrud({
          endpoint: `${endpoint(row)}/${row['RdcUUID']}/disposal/decision`,
          uuidField: 'RdcUUID',
          pageTitle: 'documents.retention.decideDisposal',
          pageDescription: 'documents.retention.decisionDescription',
          createTitle: 'documents.retention.decideDisposal',
          savedMessage: 'documents.retention.decisionSaved',
          initialValues: { revision: row['RdcRevision'], decision: 'approve', notes: '' },
          payload: (values) => ({
            revision: values['revision'],
            approve: values['decision'] === 'approve',
            notes: values['notes'],
          }),
          fields: [
            hiddenField('revision'),
            {
              key: 'decision',
              label: 'documents.retention.decision',
              type: 'select',
              required: true,
              span: 1,
              options: [
                { value: 'approve', label: 'documents.retention.approve' },
                { value: 'reject', label: 'documents.retention.reject' },
              ],
              help: 'documents.retention.decisionHelp',
            },
            // notes-tab-exempt: the decision notes are the only free text of this action dialog.
            { key: 'notes', label: 'Notes', type: 'textarea', required: true, span: 4 },
          ],
          columns: [],
        }),
    },
  );
  return actions;
}
