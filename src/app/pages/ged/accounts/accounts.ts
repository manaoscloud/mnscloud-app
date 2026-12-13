import { revisionDeletePayloads } from '../../../shared/crud/configurable-crud/revision-delete';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { Component, inject } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import {
  gedAccountPortalUploadPayload,
  gedAccountPortalUploadText,
  gedAccountPortalUploadValue,
} from './portal-upload';
import { gedAccountSignaturePayload } from '../signature-helpers';
import {
  gedAccountAiLimitPayload,
  gedAccountAiMonthText,
  gedAccountModeText,
  gedAccountOperationPayload,
  gedAccountStorageLimitText,
} from './ai-limit';
import { resaleAccountRowActions } from '../../../shared/crud/configurable-crud/account-resale-actions';

export const GED_ACCOUNTS_CONFIG = defineCrud({
  endpoint: 'ged/accounts',
  uuidField: 'GacUUID',
  pageTitle: 'ged.accounts',
  pageDescription: 'ged.accountsDescription',
  createTitle: 'ged.newAccount',
  editTitle: 'ged.editAccount',
  serverSidePagination: true,
  bulkDelete: true,
  ...revisionDeletePayloads('GacUUID', 'GacRevision'),
  initialValues: { name: '', notes: '', RegCustomerRcuUUID: null, status: 1 },
  fields: [
    { key: 'status', source: 'GacStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'GacName', label: 'Name', required: true, span: 1 },
    {
      key: 'RegCustomerRcuUUID',
      source: 'RegCustomerRcuUUID',
      label: 'Customer',
      type: 'search-select',
      span: 1,
      help: 'ged.accountCustomerHelp',
      disabledWhen: ({ editing }) => editing,
      remoteLookup: {
        endpoint: 'registry/customers?status=1',
        uuidField: 'CustomerUUID',
        labelField: 'Name',
        selectedLabelField: 'CustomerName',
      },
    },
    {
      key: 'notes',
      source: 'GacNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
    },
    { key: 'revision', source: 'GacRevision', label: 'documents.revision', hiddenWhen: () => true },
  ],
  columns: [
    { id: 'name', field: 'GacName', label: 'Name', kind: 'identity' },
    { id: 'publication', field: 'GacPortalEnabled', label: 'ged.portalEnabled', kind: 'status' },
    {
      id: 'portalUpload',
      field: 'GacPortalUploadEnabled',
      label: 'ged.portalUpload.column',
      value: (row, t) => gedAccountPortalUploadText(row, t),
    },
    { id: 'customer', field: 'CustomerName', label: 'Customer' },
    {
      id: 'operationMode',
      field: 'GacOperationMode',
      label: 'ged.operation.mode.column',
      value: (row, t) => gedAccountModeText(row, t),
    },
    {
      id: 'storageLimit',
      field: 'GacStorageLimitBytes',
      label: 'ged.storage.limit',
      value: (row, t) => gedAccountStorageLimitText(row, t),
    },
    {
      id: 'aiMonth',
      field: 'GacAiMonthSpentUsd',
      label: 'ged.aiLimit.month',
      value: (row, t) => gedAccountAiMonthText(row, t),
    },
    { id: 'status', field: 'GacStatus', label: 'Status', kind: 'status' },
  ],
});

@Component({
  selector: 'app-accounts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedAccountsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const canManage = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.accounts.all');
    super({
      ...GED_ACCOUNTS_CONFIG,
      canCreate: canManage(),
      rowActions: [
        ...resaleAccountRowActions({
          module: 'ged',
          uuidField: 'GacUUID',
          revisionField: 'GacRevision',
          portalField: 'GacPortalEnabled',
          kindField: 'GacKind',
          memberUuidField: 'GamUUID',
          memberStatusField: 'GamStatus',
          publicationLabel: 'ged.publication',
          publicationTitle: 'ged.publication',
          publicationDescription: 'ged.publicationDescription',
          portalEnabledLabel: 'ged.portalEnabled',
          assignLabel: 'ged.assignOperator',
          assignTitle: 'ged.assignOperator',
          operatorsLabel: 'ged.operators',
          operatorsTitle: 'ged.operators',
          operatorsDescription: 'ged.operatorsDescription',
          canManage,
        }),
        {
          key: 'operation-storage',
          label: 'ged.operation.action',
          icon: 'storage',
          visible: () =>
            canManage() &&
            hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.accounts.write'),
          form: (row) =>
            defineCrud({
              endpoint: 'ged/accounts',
              uuidField: 'GacUUID',
              editRecordUUID: String(row['GacUUID']),
              updateEndpoint: (current) => `ged/accounts/${current['GacUUID']}/operation`,
              pageTitle: 'ged.operation.action',
              pageDescription: 'ged.operation.description',
              editTitle: 'ged.operation.action',
              savedMessage: 'ged.operation.saved',
              payload: gedAccountOperationPayload,
              fields: [
                {
                  key: 'operationMode',
                  source: 'GacOperationMode',
                  label: 'ged.operation.mode.field',
                  type: 'select',
                  span: 1,
                  options: [
                    { value: 'customer', label: 'ged.operation.mode.customer' },
                    { value: 'reseller', label: 'ged.operation.mode.reseller' },
                  ],
                },
                {
                  key: 'storageLimitGb',
                  source: 'GacStorageLimitBytes',
                  label: 'ged.storage.limitGb',
                  type: 'number',
                  span: 1,
                  help: 'ged.storage.limitHelp',
                  fromRecord: (value) => {
                    const bytes = (value as Record<string, unknown>)['GacStorageLimitBytes'];
                    return bytes == null ? null : Number(bytes) / 1024 ** 3;
                  },
                },
                {
                  key: 'revision',
                  source: 'GacRevision',
                  label: 'documents.revision',
                  hiddenWhen: () => true,
                },
              ],
              columns: [],
            }),
        },
        {
          key: 'ai-limit',
          label: 'ged.aiLimit.action',
          icon: 'savings',
          visible: () =>
            canManage() &&
            hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.accounts.write'),
          form: (row) =>
            defineCrud({
              endpoint: 'ged/accounts',
              uuidField: 'GacUUID',
              editRecordUUID: String(row['GacUUID']),
              updateEndpoint: (current) => `ged/accounts/${current['GacUUID']}/ai-limit`,
              pageTitle: 'ged.aiLimit.action',
              pageDescription: 'ged.aiLimit.description',
              editTitle: 'ged.aiLimit.action',
              savedMessage: 'ged.aiLimit.saved',
              payload: gedAccountAiLimitPayload,
              fields: [
                {
                  key: 'limitUsd',
                  source: 'GacAiMonthlyLimitUsd',
                  label: 'ged.aiLimit.field',
                  type: 'number',
                  span: 1,
                  help: 'ged.aiLimit.help',
                },
                {
                  key: 'revision',
                  source: 'GacRevision',
                  label: 'documents.revision',
                  hiddenWhen: () => true,
                },
              ],
              columns: [],
            }),
        },
        {
          key: 'portal-upload',
          label: 'ged.portalUpload.action',
          icon: 'upload_file',
          visible: () =>
            canManage() &&
            hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.accounts.write'),
          form: (row) =>
            defineCrud({
              endpoint: 'ged/accounts',
              uuidField: 'GacUUID',
              editRecordUUID: String(row['GacUUID']),
              updateEndpoint: (current) => `ged/accounts/${current['GacUUID']}/portal-upload`,
              pageTitle: 'ged.portalUpload.action',
              pageDescription: 'ged.portalUpload.description',
              editTitle: 'ged.portalUpload.action',
              savedMessage: 'ged.portalUpload.saved',
              payload: gedAccountPortalUploadPayload,
              fields: [
                {
                  key: 'enabled',
                  source: 'GacPortalUploadEnabled',
                  label: 'ged.portalUpload.enabled',
                  type: 'select',
                  span: 1,
                  fromRecord: gedAccountPortalUploadValue,
                  options: [
                    { value: 0, label: 'No' },
                    { value: 1, label: 'Yes' },
                  ],
                  help: 'ged.portalUpload.enabledHelp',
                },
                {
                  key: 'inboxDossierUUID',
                  source: 'GacPortalInboxDossierGdsUUID',
                  label: 'ged.portalUpload.inbox',
                  type: 'search-select',
                  span: 1,
                  requiredWhen: ({ values }) => Number(values['enabled']) === 1,
                  disabledWhen: ({ values }) => Number(values['enabled']) !== 1,
                  help: 'ged.portalUpload.inboxHelp',
                  quickCreate: false,
                  quickCreateExemptReason:
                    'The inbox folder is chosen among the account folders, created in GED > Dossiers.',
                  remoteLookup: {
                    endpoint: `ged/dossiers?GedAccountGacUUID=${row['GacUUID']}&status=1`,
                    uuidField: 'GdsUUID',
                    labelField: 'GdsName',
                    selectedLabelField: 'GacPortalInboxDossierName',
                  },
                },
                {
                  key: 'revision',
                  source: 'GacRevision',
                  label: 'documents.revision',
                  hiddenWhen: () => true,
                },
              ],
              columns: [],
            }),
        },
        {
          key: 'signature-provider',
          label: 'ged.signature.accountAction',
          icon: 'draw',
          visible: () =>
            canManage() &&
            hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.accounts.write'),
          form: (row) =>
            defineCrud({
              endpoint: 'ged/accounts',
              uuidField: 'GacUUID',
              editRecordUUID: String(row['GacUUID']),
              updateEndpoint: (current) => `ged/accounts/${current['GacUUID']}/signature`,
              pageTitle: 'ged.signature.accountAction',
              pageDescription: 'ged.signature.accountDescription',
              editTitle: 'ged.signature.accountAction',
              savedMessage: 'ged.signature.accountSaved',
              payload: gedAccountSignaturePayload,
              fields: [
                {
                  key: 'bindingUUID',
                  source: 'GacSignatureBindingCtbUUID',
                  label: 'ged.signature.accountProvider',
                  type: 'search-select',
                  span: 1,
                  help: 'ged.signature.accountProviderHelp',
                  quickCreate: false,
                  quickCreateExemptReason:
                    'Signature providers are registered in GED > Provedores.',
                  remoteLookup: {
                    endpoint: 'ged/signature-providers',
                    searchEnabled: false,
                    uuidField: 'CtbUUID',
                    labelField: 'CtbName',
                    accept: (item) => Number(item['CtbIsActive']) === 1,
                  },
                },
                {
                  key: 'revision',
                  source: 'GacRevision',
                  label: 'documents.revision',
                  hiddenWhen: () => true,
                },
              ],
              columns: [],
            }),
        },
        {
          key: 'usage',
          label: 'ged.usage',
          icon: 'data_usage',
          collection: (row) =>
            defineCrud({
              endpoint: `ged/accounts/${row['GacUUID']}/usage`,
              uuidField: 'GacUUID',
              pageTitle: 'ged.usage',
              pageDescription: 'ged.usageDescription',
              readOnly: true,
              fields: [],
              columns: [
                { id: 'dossiers', field: 'Dossiers', label: 'ged.dossiers' },
                { id: 'documents', field: 'Documents', label: 'documents.title' },
                { id: 'versions', field: 'ReadyVersions', label: 'documents.versions' },
                { id: 'bytes', field: 'ReadyVersionBytes', label: 'ged.readyBytes' },
                { id: 'ai', field: 'AiCalls', label: 'ged.aiCalls' },
              ],
            }),
        },
      ],
    });
  }
}
