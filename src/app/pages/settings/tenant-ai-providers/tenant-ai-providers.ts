import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import { DestroyRef, inject, signal } from '@angular/core';
import {
  AI_TENANT_PROVIDER_KIND_OPTIONS,
  aiProviderConfig,
  aiModelOptions,
} from '../ai-providers/ai-providers';
import { TenantAiService, AiCompatibleEndpoint, AiModel } from '../tenant-ai/tenant-ai.service';
import {
  ConfigurableCrudField,
  ConfigurableCrudOption,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

const AZURE_KIND = 'azure_openai';
const COMPATIBLE_KIND = 'openai_compatible';
/** Same rules as the API and the database; they still validate every write. */
export const AZURE_HOST_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}\.openai\.azure\.com$/;
export const AZURE_DEPLOYMENT_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/** Lower-cases and trims only: a scheme, port or path stays in the value and fails the pattern. */
export function normalizeAzureHost(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

/** The call target of a provider: changing it needs a new key, like changing the kind. */
function providerTarget(kind: unknown, host: unknown, endpoint: unknown): string {
  return kind === AZURE_KIND
    ? `${kind}:${normalizeAzureHost(host)}`
    : kind === COMPATIBLE_KIND
      ? `${kind}:${String(endpoint ?? '')}`
      : String(kind ?? '');
}

export const tenantProviderConfig = defineCrud({
  ...aiProviderConfig,
  endpoint: 'ai/providers',
  uuidField: 'AiTenantProviderUUID',
  pageTitle: 'tenantAi.providersTitle',
  pageDescription: 'tenantAi.providerNotice',
  serverSidePagination: false,
  columns: [
    ...aiProviderConfig.columns.filter((column) => !['key', 'features'].includes(column.id)),
    {
      id: 'endpoint',
      field: 'EndpointHost',
      label: 'tenantAi.endpoint',
      optional: true,
      value: (row) => String(row['EndpointHost'] || row['CompatibleEndpointName'] || '') || '-',
    },
    { id: 'fingerprint', field: 'apiKeyFingerprint', label: 'tenantAi.fingerprint' },
    { id: 'failures', field: 'ConsecutiveFailures', label: 'tenantAi.failures', kind: 'number' },
  ],
  fields: aiProviderConfig.fields.flatMap((field): ConfigurableCrudField[] => {
    if (field.key === 'kind')
      return [
        {
          ...field,
          options: [...AI_TENANT_PROVIDER_KIND_OPTIONS],
          help: 'tenantAi.kindHelp',
        },
        {
          key: 'endpointHost',
          source: 'EndpointHost',
          payloadKey: 'endpointHost',
          label: 'tenantAi.azureHost',
          required: true,
          span: 1,
          placeholder: 'tenantAi.azureHostPlaceholder',
          help: 'tenantAi.azureHostHelp',
          hiddenWhen: ({ values }) => values['kind'] !== AZURE_KIND,
        },
        {
          key: 'compatibleEndpointCode',
          source: 'CompatibleEndpointCode',
          payloadKey: 'compatibleEndpointCode',
          label: 'tenantAi.compatibleEndpoint',
          type: 'search-select',
          required: true,
          span: 1,
          help: 'tenantAi.compatibleEndpointHelp',
          hiddenWhen: ({ values }) => values['kind'] !== COMPATIBLE_KIND,
          // The catalog belongs to the platform master: a tenant picks an entry, never creates one.
          quickCreate: false,
          quickCreateExemptReason:
            'Master-curated catalog (Settings › AI › Endpoints); tenants only choose an active entry.',
        },
      ];
    if (field.key === 'defaultModel')
      return [
        {
          ...field,
          hiddenWhen: ({ values }) => values['kind'] === AZURE_KIND,
          suffixButtons: [
            {
              icon: 'refresh',
              tooltip: 'Reload the models of the provider',
              onClick: (_context, host) => void (host as TenantAiProvidersPage).loadModels(),
            },
          ],
        },
        {
          // Azure lists no models: the deployment name typed here is sent as the model.
          key: 'deployment',
          source: 'DefaultModel',
          payloadKey: 'deployment',
          label: 'tenantAi.deployment',
          required: true,
          span: 1,
          help: 'tenantAi.deploymentHelp',
          hiddenWhen: ({ values }) => values['kind'] !== AZURE_KIND,
        },
      ];
    if (field.key === 'maxOutputTokens') return [{ ...field, help: 'tenantAi.tokenHelp' }];
    if (field.key === 'timeoutSeconds') return [{ ...field, help: 'tenantAi.timeoutHelp' }];
    return [field];
  }),
  payload: (values, editing) => {
    const kind = String(values['kind'] ?? '');
    return {
      ...aiProviderConfig.payload!(values, editing),
      defaultModel:
        kind === AZURE_KIND ? String(values['deployment'] ?? '').trim() : values['defaultModel'],
      endpointHost: kind === AZURE_KIND ? normalizeAzureHost(values['endpointHost']) : null,
      compatibleEndpointCode:
        kind === COMPATIBLE_KIND ? String(values['compatibleEndpointCode'] ?? '') || null : null,
      maxOutputTokens: Number(values['maxOutputTokens'] ?? 4000),
      timeoutSeconds: Number(values['timeoutSeconds'] ?? 60),
    };
  },
  rowActions: [
    {
      key: 'test',
      label: 'Test connection',
      icon: 'network_check',
      request: {
        method: 'post',
        endpoint: (row) => `ai/providers/${row['AiTenantProviderUUID']}/test`,
        successMessage: 'tenantAi.testComplete',
      },
    },
  ],
});

@Component({
  selector: 'app-tenant-ai-providers',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class TenantAiProvidersPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(tenantProviderConfig);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.modelsTimer);
      ++this.request;
    });
  }

  private readonly tenantAi = inject(TenantAiService);
  private readonly models = signal<AiModel[]>([]);
  private readonly endpoints = signal<AiCompatibleEndpoint[]>([]);
  private request = 0;
  private modelsTimer: ReturnType<typeof setTimeout> | undefined;
  override startCreate(): void {
    this.models.set([]);
    super.startCreate();
    void this.loadEndpoints();
  }
  override startEdit(row: ConfigurableCrudRecord): void {
    this.models.set([]);
    super.startEdit(row);
    void this.loadEndpoints();
    void this.loadModels();
  }
  override fieldOptions(field: ConfigurableCrudField): readonly ConfigurableCrudOption[] {
    if (field.key === 'defaultModel')
      return aiModelOptions(this.models(), this.formValues()['defaultModel']);
    if (field.key === 'compatibleEndpointCode') return this.endpointOptions();
    return super.fieldOptions(field);
  }
  /** Active catalog entries plus the stored one when it left the active list. */
  private endpointOptions(): ConfigurableCrudOption[] {
    const options: ConfigurableCrudOption[] = this.endpoints().map((endpoint) => ({
      value: endpoint.code,
      label: endpoint.name,
      description: endpoint.host || endpoint.code,
    }));
    const current = String(this.formValues()['compatibleEndpointCode'] ?? '');
    if (current && !options.some((option) => option.value === current)) {
      const editing = this.editingRecord();
      options.unshift({
        value: current,
        label: String(
          (editing?.['CompatibleEndpointCode'] === current && editing['CompatibleEndpointName']) ||
            current,
        ),
      });
    }
    return options;
  }
  private async loadEndpoints(): Promise<void> {
    try {
      this.endpoints.set(await this.tenantAi.compatibleEndpoints());
    } catch {
      this.endpoints.set([]);
    }
  }
  protected override onFieldValueChanged(key: string): void {
    if (key === 'kind' || key === 'apiKey' || key === 'compatibleEndpointCode') {
      this.models.set([]);
      ++this.request;
      clearTimeout(this.modelsTimer);
      this.modelsTimer = setTimeout(() => void this.loadModels(), 600);
    }
  }
  /** True while the form still points at the stored provider target (kind, host, endpoint). */
  private sameTarget(values: ConfigurableCrudRecord): boolean {
    const editing = this.editingRecord();
    return (
      !!editing &&
      providerTarget(
        editing['Kind'],
        editing['EndpointHost'],
        editing['CompatibleEndpointCode'],
      ) === providerTarget(values['kind'], values['endpointHost'], values['compatibleEndpointCode'])
    );
  }
  async loadModels(): Promise<void> {
    const request = ++this.request;
    const values = this.formValues();
    const kind = String(values['kind'] ?? '');
    // Azure deployments are typed, not listed.
    if (kind === AZURE_KIND) return;
    const endpoint = kind === COMPATIBLE_KIND ? String(values['compatibleEndpointCode'] ?? '') : '';
    if (kind === COMPATIBLE_KIND && !endpoint) return;
    const key = String(values['apiKey'] || '');
    const editing = this.editingRecord();
    if (key && (key.length < 20 || key.length > 400 || /\s/.test(key))) return;
    if (!key && !this.sameTarget(values)) return;
    try {
      const models = await this.tenantAi.models(
        String(editing?.['AiTenantProviderUUID'] || ''),
        kind,
        key || undefined,
        endpoint || undefined,
      );
      if (request === this.request) this.models.set(models);
    } catch {
      if (request === this.request) this.models.set([]);
    }
  }
  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const key = String(payload['apiKey'] || '');
    if (payload['kind'] === AZURE_KIND) {
      if (!AZURE_HOST_PATTERN.test(normalizeAzureHost(payload['endpointHost'])))
        return this.rejectField('endpointHost', 'tenantAi.azureHostInvalid');
      if (!AZURE_DEPLOYMENT_PATTERN.test(String(payload['deployment'] ?? '')))
        return this.rejectField('deployment', 'tenantAi.deploymentInvalid');
    }
    if (!key && !this.sameTarget(payload))
      return this.rejectField('apiKey', 'tenantAi.keyRequired');
    if (key && (key.length < 20 || key.length > 400 || /\s/.test(key)))
      return this.rejectField('apiKey', 'tenantAi.keyInvalid');
    for (const [field, min, max] of [
      ['maxOutputTokens', 1, 32000],
      ['timeoutSeconds', 5, 120],
    ] as const) {
      const value = Number(payload[field]);
      if (!Number.isInteger(value) || value < min || value > max)
        return this.rejectField(field, 'tenantAi.invalidLimit');
    }
    return true;
  }
  protected override augmentPayload(payload: ConfigurableCrudRecord) {
    // The flat form payload becomes the API body here (deployment → defaultModel, host, endpoint).
    return {
      ...super.augmentPayload(payload),
      ...(this.editingRecord() ? { expectedRevision: this.editingRecord()?.['Revision'] } : {}),
    };
  }
}
