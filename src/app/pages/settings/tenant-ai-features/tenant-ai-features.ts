import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import {
  OPENAI_VOICE_OPTIONS,
  PROMPT_CACHE_OPTIONS,
  PROMPT_CACHE_TTL_OPTIONS,
} from '../ai-features/ai-features';
import { KEY_SOURCE_OPTIONS } from '../tenant-ai/tenant-ai.service';
import { READ_ONLY_LOG_CRUD } from '../platform-provider-crud';

export function tenantBindingForm(row: ConfigurableCrudRecord) {
  const binding = (row['binding'] || {}) as ConfigurableCrudRecord;
  const uuid = String(binding['uuid'] || '');
  const speech = row['capability'] === 'speech';
  return defineCrud({
    endpoint: uuid ? `ai/feature-bindings/${uuid}` : 'ai/feature-bindings',
    createMethod: uuid ? 'put' : 'post',
    uuidField: 'AiTenantFeatureBindingUUID',
    pageTitle: 'tenantAi.binding',
    pageDescription: 'tenantAi.bindingHelp',
    createTitle: 'tenantAi.binding',
    dialogDescription: 'tenantAi.bindingHelp',
    initialValues: {
      feature: row['code'],
      AiTenantProviderAtpUUID: binding['providerUUID'] || '',
      model: binding['model'] || '',
      maxOutputTokens: binding['maxOutputTokens'] ?? '',
      maxCallsPerHour: binding['maxCallsPerHour'] ?? '',
      promptCache: binding['promptCache'] || 'auto',
      promptCacheTtl: binding['promptCacheTtl'] || '5m',
      voice: binding['voice'] || '',
      voiceInstructions: binding['voiceInstructions'] || '',
    },
    columns: [],
    fields: [
      {
        key: 'AiTenantProviderAtpUUID',
        source: 'AiTenantProviderAtpUUID',
        label: 'AI provider',
        type: 'search-select',
        required: true,
        span: 1,
        remoteLookup: {
          endpoint: 'ai/providers',
          uuidField: 'AiTenantProviderUUID',
          labelField: 'Name',
          descriptionField: 'DefaultModel',
          accept: (provider) =>
            Number(provider['Status']) === 1 && (!speech || provider['Kind'] === 'openai'),
        },
        help: speech ? 'tenantAi.speechHelp' : 'tenantAi.providerHelp',
      },
      { key: 'model', label: 'Model', required: speech, span: 1, help: 'tenantAi.modelHelp' },
      {
        key: 'maxOutputTokens',
        label: 'Max output tokens',
        type: 'number',
        span: 1,
        help: 'tenantAi.tokenHelp',
      },
      {
        key: 'maxCallsPerHour',
        label: 'tenantAi.hourlyCap',
        type: 'number',
        span: 1,
        help: 'tenantAi.capHelp',
      },
      {
        key: 'promptCache',
        label: 'Prompt cache',
        type: 'search-select',
        options: PROMPT_CACHE_OPTIONS,
        translateOptions: true,
        span: 1,
        help: 'tenantAi.cacheHelp',
      },
      {
        key: 'promptCacheTtl',
        label: 'Cache TTL',
        type: 'search-select',
        options: PROMPT_CACHE_TTL_OPTIONS,
        translateOptions: true,
        span: 1,
        help: 'tenantAi.cacheHelp',
      },
      ...(speech
        ? [
            {
              key: 'voice',
              label: 'Voice',
              type: 'search-select' as const,
              options: OPENAI_VOICE_OPTIONS,
              required: true,
              span: 1 as const,
              help: 'tenantAi.speechHelp',
            },
            {
              key: 'voiceInstructions',
              label: 'Tone and style',
              type: 'textarea' as const,
              span: 4 as const,
              help: 'tenantAi.voiceHelp',
            },
          ]
        : []),
    ],
    payload: (values) => ({
      feature: row['code'],
      providerUUID: values['AiTenantProviderAtpUUID'],
      model: values['model'] || null,
      maxOutputTokens: values['maxOutputTokens'] ? Number(values['maxOutputTokens']) : null,
      maxCallsPerHour: values['maxCallsPerHour'] ? Number(values['maxCallsPerHour']) : null,
      promptCache: values['promptCache'],
      promptCacheTtl: values['promptCacheTtl'],
      voice: speech ? values['voice'] : null,
      voiceInstructions: speech ? values['voiceInstructions'] : null,
      ...(uuid ? { expectedRevision: binding['revision'], status: 1 } : {}),
    }),
  });
}
const config = defineCrud({
  endpoint: 'ai/features',
  uuidField: 'code',
  pageTitle: 'tenantAi.features',
  pageDescription: 'tenantAi.featureHelp',
  ...READ_ONLY_LOG_CRUD,
  serverSidePagination: false,
  columns: [
    {
      id: 'name',
      field: 'name',
      label: 'Feature',
      kind: 'identity',
      detail: (row) => String(row['code']),
    },
    {
      id: 'source',
      field: 'effectiveSource',
      label: 'tenantAi.source',
      kind: 'status',
      options: KEY_SOURCE_OPTIONS,
      translateValue: true,
    },
    {
      id: 'reason',
      field: 'resolveReason',
      label: 'tenantAi.reason',
      value: (row, t) => t('tenantAi.reason.' + String(row['resolveReason'] || 'policy_platform')),
    },
    { id: 'allowed', field: 'tenantKeyAllowed', label: 'tenantAi.allowed', kind: 'boolean' },
    { id: 'entitled', field: 'entitled', label: 'tenantAi.entitled', kind: 'boolean' },
  ],
  fields: [],
  rowActions: [
    {
      key: 'bind',
      label: 'tenantAi.binding',
      icon: 'link',
      form: tenantBindingForm,
      disabledReason: (row) =>
        !row['byokEntitled']
          ? 'tenantAi.notContracted'
          : !row['tenantKeyAllowed']
            ? 'tenantAi.notAllowed'
            : null,
    },
    {
      key: 'unbind',
      label: 'tenantAi.unbind',
      icon: 'link_off',
      visible: (row) => !!(row['binding'] as ConfigurableCrudRecord)?.['uuid'],
      request: {
        method: 'delete',
        endpoint: (row) =>
          `ai/feature-bindings/${(row['binding'] as ConfigurableCrudRecord)['uuid']}`,
        successMessage: 'tenantAi.unbound',
        confirm: { title: 'tenantAi.unbind', message: 'tenantAi.unbindConfirm' },
      },
    },
  ],
});

@Component({
  selector: 'app-tenant-ai-features',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class TenantAiFeaturesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const [features, bindings] = await Promise.all([
      super.fetchItems(filters, abortSignal),
      this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>('ai/feature-bindings'),
    ]);
    return features.map((feature) => {
      const summary = feature['binding'] as ConfigurableCrudRecord | null;
      const binding = bindings.data.items.find(
        (row) => row['AiTenantFeatureBindingUUID'] === summary?.['uuid'],
      );
      if (!binding) return feature;
      return {
        ...feature,
        binding: {
          ...summary,
          revision: binding['Revision'],
          maxOutputTokens: binding['MaxOutputTokens'],
          maxCallsPerHour: binding['MaxCallsPerHour'],
          promptCache: binding['PromptCache'],
          promptCacheTtl: binding['PromptCacheTtl'],
          voice: binding['Voice'],
          voiceInstructions: binding['VoiceInstructions'],
        },
      };
    });
  }
}
