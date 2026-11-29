import { revisionDeletePayloads } from '../../../shared/crud/configurable-crud/revision-delete';
import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudSaveContext,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { DOCUMENT_RETENTION_BASIS_OPTIONS } from '../document-retention';

const RETENTION_KEYS = ['retentionMonths', 'retentionBasis', 'digitization'] as const;
const RETENTION_MAX_MONTHS = 1200;

/** Retention months: empty keeps the type without a term; otherwise a whole number of 1-1200. */
export function documentTypeRetentionMonths(value: unknown): number | null | undefined {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const months = Number(value);
  return Number.isInteger(months) && months >= 1 && months <= RETENTION_MAX_MONTHS
    ? months
    : undefined;
}

export const DOCUMENT_TYPES_CONFIG = defineCrud({
  endpoint: 'registry/document-types',
  uuidField: 'RdtUUID',
  pageTitle: 'documents.types',
  pageDescription: 'documents.typesDescription',
  createTitle: 'documents.newType',
  editTitle: 'documents.editType',
  serverSidePagination: true,
  bulkDelete: true,
  initialValues: {
    name: '',
    description: '',
    status: 1,
    requireIssueDate: 0,
    requireExpiryDate: 0,
    requireReview: 0,
    retentionMonths: '',
    retentionBasis: 'created',
    digitization: 0,
  },
  ...revisionDeletePayloads('RdtUUID', 'RdtRevision'),
  fields: [
    { key: 'status', source: 'RdtStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'RdtName', label: 'Name', required: true, span: 1 },
    // business-description: what the document type is, shown when classifying documents.
    {
      key: 'description',
      source: 'RdtDescription',
      label: 'Description',
      type: 'textarea',
      span: 4,
    },
    ...(
      [
        { key: 'requireIssueDate', label: 'documents.requireIssueDate' },
        {
          key: 'requireExpiryDate',
          label: 'documents.requireExpiryDate',
        },
        { key: 'requireReview', label: 'documents.requireReview' },
      ] as const
    ).map(({ key, label }) => ({
      key,
      source: 'Rdt' + key[0].toUpperCase() + key.slice(1),
      label,
      type: 'select' as const,
      span: 1 as const,
      options: [
        { value: 0, label: 'No' },
        { value: 1, label: 'Yes' },
      ],
    })),
    {
      key: 'retentionMonths',
      source: 'RdtRetentionMonths',
      label: 'documents.retention.months',
      type: 'number',
      tab: 'retention',
      span: 1,
      help: 'documents.retention.monthsHelp',
    },
    {
      key: 'retentionBasis',
      source: 'RdtRetentionBasis',
      label: 'documents.retention.basis',
      type: 'select',
      tab: 'retention',
      span: 1,
      options: DOCUMENT_RETENTION_BASIS_OPTIONS,
      help: 'documents.retention.basisHelp',
    },
    {
      key: 'digitization',
      source: 'RdtDigitization',
      label: 'documents.retention.digitization',
      type: 'select',
      tab: 'retention',
      span: 1,
      options: [
        { value: 0, label: 'No' },
        { value: 1, label: 'Yes' },
      ],
      help: 'documents.retention.digitizationHelp',
    },
    { key: 'revision', source: 'RdtRevision', label: 'documents.revision', hiddenWhen: () => true },
  ],
  columns: [
    { id: 'name', field: 'RdtName', label: 'Name', kind: 'identity' },
    { id: 'description', field: 'RdtDescription', label: 'Description' },
    { id: 'status', field: 'RdtStatus', label: 'Status', kind: 'status' },
  ],
});

@Component({
  selector: 'app-document-types',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class RegDocumentTypePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private pendingRetention: ConfigurableCrudRecord | null = null;

  constructor() {
    super(DOCUMENT_TYPES_CONFIG);
  }

  /** Retention settings use their own endpoint: they are sent after the normal save. */
  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const rest = { ...payload };
    this.pendingRetention = {};
    for (const key of RETENTION_KEYS) {
      this.pendingRetention[key] = rest[key];
      delete rest[key];
    }
    return super.augmentPayload(rest);
  }

  protected override confirmBeforeSave(payload: ConfigurableCrudRecord): Promise<boolean> {
    if (documentTypeRetentionMonths(payload['retentionMonths']) === undefined) {
      this.snack.error(this.t('documents.retention.monthsInvalid'));
      return Promise.resolve(false);
    }
    return Promise.resolve(true);
  }

  protected override async afterSave(context: ConfigurableCrudSaveContext<ConfigurableCrudRecord>) {
    const retention = this.pendingRetention;
    this.pendingRetention = null;
    if (!retention) return;
    const created = (context.response as { data?: ConfigurableCrudRecord } | null)?.data;
    const uuid = String(context.record?.['RdtUUID'] ?? created?.['RdtUUID'] ?? '');
    if (!uuid) return;
    try {
      // The normal save bumped the revision: read the current one for the retention write.
      const current = await this.api.get<{ data: ConfigurableCrudRecord }>(
        `registry/document-types/${uuid}`,
      );
      await this.api.put(`registry/document-types/${uuid}/retention`, {
        revision: current.data['RdtRevision'],
        retentionMonths: documentTypeRetentionMonths(retention['retentionMonths']) ?? null,
        retentionBasis: retention['retentionBasis'] || 'created',
        digitization: Number(retention['digitization'] ?? 0) === 1 ? 1 : 0,
      });
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
  }
}
