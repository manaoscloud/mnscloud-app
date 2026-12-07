import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import { DestroyRef, inject, signal } from '@angular/core';
import { aiProviderConfig, aiModelOptions } from '../ai-providers/ai-providers';
import { TenantAiService, AiModel } from '../tenant-ai/tenant-ai.service';
import {
  ConfigurableCrudField,
  ConfigurableCrudOption,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

export const tenantProviderConfig = defineCrud({
  ...aiProviderConfig,
  endpoint: 'ai/providers',
  uuidField: 'AiTenantProviderUUID',
  pageTitle: 'tenantAi.providers',
  pageDescription: 'tenantAi.providerNotice',
  serverSidePagination: false,
  columns: [
    ...aiProviderConfig.columns.filter((column) => !['key', 'features'].includes(column.id)),
    { id: 'fingerprint', field: 'apiKeyFingerprint', label: 'tenantAi.fingerprint' },
    { id: 'failures', field: 'ConsecutiveFailures', label: 'tenantAi.failures', kind: 'number' },
  ],
  fields: aiProviderConfig.fields.map((field) => ({
    ...field,
    ...(field.key === 'defaultModel'
      ? {
          suffixButtons: [
            {
              icon: 'refresh',
              tooltip: 'Reload the models of the provider',
              onClick: (_context, host) => void (host as TenantAiProvidersPage).loadModels(),
            },
          ],
        }
      : {}),
    ...(field.key === 'maxOutputTokens' ? { help: 'tenantAi.tokenHelp' } : {}),
    ...(field.key === 'timeoutSeconds' ? { help: 'tenantAi.timeoutHelp' } : {}),
  })),
  payload: (values, editing) => ({
    ...aiProviderConfig.payload!(values, editing),
    maxOutputTokens: Number(values['maxOutputTokens'] ?? 4000),
    timeoutSeconds: Number(values['timeoutSeconds'] ?? 60),
  }),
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
  private request = 0;
  private modelsTimer: ReturnType<typeof setTimeout> | undefined;
  override startCreate(): void {
    this.models.set([]);
    super.startCreate();
  }
  override startEdit(row: ConfigurableCrudRecord): void {
    this.models.set([]);
    super.startEdit(row);
    void this.loadModels();
  }
  override fieldOptions(field: ConfigurableCrudField): readonly ConfigurableCrudOption[] {
    return field.key === 'defaultModel'
      ? aiModelOptions(this.models(), this.formValues()['defaultModel'])
      : super.fieldOptions(field);
  }
  protected override onFieldValueChanged(key: string): void {
    if (key === 'kind' || key === 'apiKey') {
      this.models.set([]);
      ++this.request;
      clearTimeout(this.modelsTimer);
      this.modelsTimer = setTimeout(() => void this.loadModels(), 600);
    }
  }
  async loadModels(): Promise<void> {
    const request = ++this.request;
    const values = this.formValues();
    const key = String(values['apiKey'] || '');
    const editing = this.editingRecord();
    if (key && (key.length < 20 || key.length > 400 || /\s/.test(key))) return;
    if (!key && (!editing || editing['Kind'] !== values['kind'])) return;
    try {
      const models = await this.tenantAi.models(
        String(editing?.['AiTenantProviderUUID'] || ''),
        String(values['kind']),
        key || undefined,
      );
      if (request === this.request) this.models.set(models);
    } catch {
      if (request === this.request) this.models.set([]);
    }
  }
  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const key = String(payload['apiKey'] || '');
    if ((!this.editingRecord() || this.editingRecord()?.['Kind'] !== payload['kind']) && !key)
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
    return {
      ...payload,
      ...(this.editingRecord() ? { expectedRevision: this.editingRecord()?.['Revision'] } : {}),
    };
  }
}
