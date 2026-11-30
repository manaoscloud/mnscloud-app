import { Component, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { revisionDeletePayloads } from '../../shared/crud/configurable-crud/revision-delete';
import {
  GED_SIGNATURE_ENVIRONMENT_OPTIONS,
  GED_SIGNATURE_PROVIDER_OPTIONS,
  gedSignatureProviderLabel,
  gedSignatureProviderOf,
  gedSignatureProviderPayload,
} from './signature-helpers';

const YES_NO = [
  { value: 0, label: 'No' },
  { value: 1, label: 'Yes' },
] as const;

const isNative = ({ values }: { values: ConfigurableCrudRecord }) =>
  gedSignatureProviderOf(values['provider']) === 'mnscloud';

const isD4Sign = ({ values }: { values: ConfigurableCrudRecord }) =>
  gedSignatureProviderOf(values['provider']) === 'd4sign';

/** Write-only secret: the field never shows the stored value, only whether one is kept. */
const secretField = (
  key: string,
  label: string,
  flag: string,
  extra: Partial<ConfigurableCrudField> = {},
): ConfigurableCrudField => ({
  key,
  label,
  type: 'password',
  tab: 'authentication',
  span: 1,
  autocomplete: 'new-password',
  placeholder: 'ged.signature.secretPlaceholder',
  helpWhen: ({ editing, values }) =>
    editing && Number(values[flag]) === 1
      ? 'ged.signature.secretKept'
      : 'ged.signature.secretEmpty',
  ...extra,
});

export const GED_SIGNATURE_PROVIDERS_CONFIG: ConfigurableCrudConfig = defineCrud({
  endpoint: 'ged/signature-providers',
  uuidField: 'CtbUUID',
  pageTitle: 'ged.signature.providers.title',
  pageDescription: 'ged.signature.providers.description',
  createTitle: 'ged.signature.providers.new',
  editTitle: 'ged.signature.providers.edit',
  emptyLabel: 'ged.signature.providers.empty',
  savedMessage: 'ged.signature.providers.saved',
  deletedMessage: 'ged.signature.providers.deleted',
  serverSidePagination: true,
  searchEnabled: false,
  bulkDelete: 'per-row',
  statusFilter: false,
  tabLabels: { authentication: 'ged.signature.credentials' },
  ...revisionDeletePayloads('CtbUUID', 'CtbRevision'),
  initialValues: {
    provider: 'clicksign',
    environment: 'sandbox',
    name: '',
    apiKey: '',
    apiSecret: '',
    webhookSecret: '',
    externalAccountId: '',
    status: 1,
    gedDefault: 0,
  },
  payload: gedSignatureProviderPayload,
  fields: [
    { key: 'status', source: 'CtbIsActive', label: 'Status', type: 'status', span: 1 },
    {
      key: 'provider',
      source: 'CtbProvider',
      label: 'ged.signature.provider',
      type: 'select',
      required: true,
      span: 1,
      options: GED_SIGNATURE_PROVIDER_OPTIONS,
      translateOptions: false,
      disabledWhen: ({ editing }) => editing,
    },
    {
      key: 'environment',
      source: 'CtbEnvironment',
      label: 'ged.signature.environment',
      type: 'select',
      required: true,
      span: 1,
      options: GED_SIGNATURE_ENVIRONMENT_OPTIONS,
      hiddenWhen: (context) => isNative(context),
    },
    { key: 'name', source: 'CtbName', label: 'Name', required: true, span: 1 },
    {
      key: 'gedDefault',
      source: 'CtbGedDefault',
      label: 'ged.signature.default',
      type: 'select',
      span: 1,
      options: YES_NO,
      help: 'ged.signature.defaultHelp',
    },
    secretField('apiKey', 'ged.signature.apiKey', 'HasApiKey', {
      hiddenWhen: (context) => isNative(context),
      requiredWhen: (context) => !context.editing && !isNative(context),
      helpWhen: ({ editing, values }) =>
        editing && Number(values['HasApiKey']) === 1
          ? 'ged.signature.secretKept'
          : isD4Sign({ values })
            ? 'ged.signature.apiKeyHelpD4sign'
            : 'ged.signature.apiKeyHelpClicksign',
    }),
    secretField('apiSecret', 'ged.signature.apiSecret', 'HasApiSecret', {
      hiddenWhen: (context) => !isD4Sign(context),
      requiredWhen: (context) => !context.editing && isD4Sign(context),
    }),
    secretField('webhookSecret', 'ged.signature.webhookSecret', 'HasWebhookSecret', {
      hiddenWhen: (context) => isNative(context),
      requiredWhen: (context) => !context.editing && !isNative(context),
      helpWhen: ({ editing, values }) =>
        editing && Number(values['HasWebhookSecret']) === 1
          ? 'ged.signature.secretKept'
          : isD4Sign({ values })
            ? 'ged.signature.webhookSecretHelpD4sign'
            : 'ged.signature.webhookSecretHelpClicksign',
    }),
    {
      key: 'externalAccountId',
      source: 'CtbExternalAccountId',
      label: 'ged.signature.safeUuid',
      tab: 'authentication',
      span: 1,
      help: 'ged.signature.safeUuidHelp',
      hiddenWhen: (context) => !isD4Sign(context),
      requiredWhen: (context) => isD4Sign(context),
    },
    {
      key: 'webhookUrl',
      source: 'webhookUrl',
      label: 'ged.signature.webhookUrl',
      tab: 'authentication',
      span: 1,
      help: 'ged.signature.webhookUrlHelp',
      hiddenWhen: (context) => !context.editing || isNative(context),
      disabledWhen: () => true,
      suffixButtons: [
        {
          icon: 'content_copy',
          tooltip: 'ged.signature.copyWebhook',
          onClick: async ({ values }, host) => {
            const url = String(values['webhookUrl'] ?? '');
            if (!url) return;
            try {
              await navigator.clipboard.writeText(url);
              host.snack.success('ged.signature.webhookCopied');
            } catch {
              host.snack.error('ged.signature.webhookCopyFailed');
            }
          },
        },
      ],
    },
    // Presence flags of the stored secrets; never sent back (the payload is built by the page).
    {
      key: 'HasApiKey',
      source: 'HasApiKey',
      label: 'ged.signature.apiKey',
      hiddenWhen: () => true,
    },
    {
      key: 'HasApiSecret',
      source: 'HasApiSecret',
      label: 'ged.signature.apiSecret',
      hiddenWhen: () => true,
    },
    {
      key: 'HasWebhookSecret',
      source: 'HasWebhookSecret',
      label: 'ged.signature.webhookSecret',
      hiddenWhen: () => true,
    },
    { key: 'revision', source: 'CtbRevision', label: 'documents.revision', hiddenWhen: () => true },
  ],
  columns: [
    { id: 'name', field: 'CtbName', label: 'Name', kind: 'identity' },
    {
      id: 'provider',
      field: 'CtbProvider',
      label: 'ged.signature.provider',
      value: (row) => gedSignatureProviderLabel(row['CtbProvider']),
    },
    {
      id: 'environment',
      field: 'CtbEnvironment',
      label: 'ged.signature.environment',
      value: (row, t) => t(`ged.signature.environment.${row['CtbEnvironment'] ?? 'sandbox'}`),
    },
    {
      id: 'default',
      field: 'CtbGedDefault',
      label: 'ged.signature.default',
      value: (row, t) => t(Number(row['CtbGedDefault']) === 1 ? 'Yes' : 'No'),
    },
    {
      id: 'webhook',
      field: 'webhookUrl',
      label: 'ged.signature.webhookUrl',
      optional: true,
      copyable: true,
    },
    { id: 'status', field: 'CtbIsActive', label: 'Status', kind: 'status' },
  ],
});

@Component({
  selector: 'app-ged-signature-providers',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedSignatureProvidersPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const canWrite = hasEffectivePermission(
      auth.user()?.permissions ?? [],
      'tenant.ged.accounts.write',
    );
    super({
      ...GED_SIGNATURE_PROVIDERS_CONFIG,
      canCreate: canWrite,
      canEdit: canWrite,
      canDelete: canWrite,
    });
  }
}
