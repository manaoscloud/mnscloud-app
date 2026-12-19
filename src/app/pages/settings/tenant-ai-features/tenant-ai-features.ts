import { Component, inject } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { aiModelOptions } from '../ai-providers/ai-providers';

import {
  OPENAI_VOICE_OPTIONS,
  PROMPT_CACHE_OPTIONS,
  PROMPT_CACHE_TTL_OPTIONS,
  aiFeatureLabel,
} from '../ai-features/ai-features';
import { financialAiFeatureHintKey } from '../../financial/shared/financial-ai';
import {
  KEY_SOURCE_OPTIONS,
  AiModel,
  TenantAiService,
  keySourceChipClass,
  normalizeTenantAiFeature,
  providerServesFeature,
} from '../tenant-ai/tenant-ai.service';
import { READ_ONLY_LOG_CRUD } from '../platform-provider-crud';

export const AI_CAPABILITY_OPTIONS = [
  { value: 'text', label: 'tenantAi.capability.text' },
  { value: 'speech', label: 'tenantAi.capability.speech' },
  { value: 'transcription', label: 'tenantAi.capability.transcription' },
];

export function capabilityChipClass(value: unknown): string {
  if (value === 'speech' || value === 'transcription') return 'chip-accent';
  return 'chip-info';
}

export function tenantBindingForm(
  row: ConfigurableCrudRecord,
  transcriptionModelOptions: readonly ConfigurableCrudOption[] = [],
) {
  const binding = (row['binding'] || {}) as ConfigurableCrudRecord;
  const uuid = String(binding['uuid'] || '');
  const speech = row['capability'] === 'speech';
  const transcription = row['capability'] === 'transcription';
  const openaiOnly = speech || transcription;
  // UUIDs of the active own providers that can serve this feature (undefined when not loaded).
  const capable = Array.isArray(row['capableProviderUUIDs'])
    ? (row['capableProviderUUIDs'] as string[])
    : undefined;
  const noneCapable = capable !== undefined && capable.length === 0;
  return defineCrud({
    endpoint: uuid ? `ai/feature-bindings/${uuid}` : 'ai/feature-bindings',
    createMethod: uuid ? 'put' : 'post',
    uuidField: 'AiTenantFeatureBindingUUID',
    pageTitle: 'tenantAi.binding',
    pageDescription: 'tenantAi.bindingHelp',
    createTitle: 'tenantAi.binding',
    dialogDescription: noneCapable
      ? 'tenantAi.noCapableProvider'
      : (financialAiFeatureHintKey(row['code']) ?? 'tenantAi.bindingHelp'),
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
        required: !noneCapable,
        hidden: noneCapable,
        span: 1,
        remoteLookup: {
          endpoint: 'ai/providers',
          uuidField: 'AiTenantProviderUUID',
          labelField: 'Name',
          descriptionField: 'DefaultModel',
          accept: (provider) =>
            Number(provider['Status']) === 1 &&
            (capable
              ? capable.includes(String(provider['AiTenantProviderUUID'] ?? ''))
              : !openaiOnly || provider['Kind'] === 'openai'),
        },
        help: speech
          ? 'tenantAi.speechHelp'
          : transcription
            ? 'tenantAi.transcriptionHelp'
            : 'tenantAi.providerHelp',
      },
      {
        key: 'model',
        label: 'Model',
        ...(transcription ? { type: 'search-select' as const } : {}),
        ...(transcription ? { options: transcriptionModelOptions } : {}),
        required: openaiOnly,
        span: 1,
        help: transcription ? 'tenantAi.transcriptionModelHelp' : 'tenantAi.modelHelp',
      },
      {
        key: 'maxOutputTokens',
        label: 'Max output tokens',
        type: 'number',
        hidden: openaiOnly,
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
        hidden: openaiOnly,
        options: PROMPT_CACHE_OPTIONS,
        translateOptions: true,
        span: 1,
        help: 'tenantAi.cacheHelp',
      },
      {
        key: 'promptCacheTtl',
        label: 'Cache TTL',
        type: 'search-select',
        hidden: openaiOnly,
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
/** Active own providers that can serve the feature (same rules as the API binding check). */
export function capableProviderUUIDs(
  feature: ConfigurableCrudRecord,
  providers: readonly ConfigurableCrudRecord[],
  endpoints: Parameters<typeof providerServesFeature>[2],
): string[] {
  return providers
    .filter(
      (provider) =>
        Number(provider['Status'] ?? 1) === 1 &&
        providerServesFeature(provider, feature, endpoints),
    )
    .map((provider) => String(provider['AiTenantProviderUUID'] ?? ''))
    .filter(Boolean);
}
const config = defineCrud({
  endpoint: 'ai/features',
  uuidField: 'code',
  pageTitle: 'tenantAi.featuresTitle',
  pageDescription: 'tenantAi.featureHelp',
  searchPlaceholder: 'tenantAi.featureSearch',
  emptyLabel: 'tenantAi.noFeatures',
  ...READ_ONLY_LOG_CRUD,
  serverSidePagination: false,
  columns: [
    {
      id: 'name',
      field: 'name',
      label: 'Feature',
      kind: 'identity',
      value: (row, translate) => {
        const code = String(row['code'] ?? '');
        const label = aiFeatureLabel(code);
        return label !== code ? translate(label) : String(row['name'] ?? code);
      },
      detail: (row, translate) => {
        const code = String(row['code'] ?? '');
        const hint = financialAiFeatureHintKey(code);
        return hint ? `${code} · ${translate(hint)}` : code;
      },
    },
    {
      id: 'capability',
      field: 'capability',
      label: 'tenantAi.capability',
      kind: 'status',
      options: AI_CAPABILITY_OPTIONS,
      translateValue: true,
      chipClass: capabilityChipClass,
    },
    {
      id: 'source',
      field: 'effectiveSource',
      label: 'tenantAi.source',
      kind: 'status',
      options: KEY_SOURCE_OPTIONS,
      translateValue: true,
      chipClass: keySourceChipClass,
    },
    {
      id: 'provider',
      field: 'binding',
      label: 'tenantAi.ownProvider',
      kind: 'related',
      value: (row) =>
        String((row['binding'] as ConfigurableCrudRecord | null)?.['providerName'] ?? '') || '-',
      detail: (row) => String((row['binding'] as ConfigurableCrudRecord | null)?.['model'] ?? ''),
    },
    {
      id: 'reason',
      field: 'resolveReason',
      label: 'tenantAi.reason',
      value: (row, t) => t('tenantAi.reason.' + String(row['resolveReason'] || 'policy_platform')),
    },
    { id: 'allowed', field: 'tenantKeyAllowed', label: 'tenantAi.ownKeyAllowed', kind: 'boolean' },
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
  private readonly tenantAi = inject(TenantAiService);

  constructor() {
    super(config);
  }

  override async runRowAction(
    action: Parameters<ConfigurableCrudPageBase<ConfigurableCrudRecord>['runRowAction']>[0],
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key !== 'bind' || row['capability'] !== 'transcription') {
      await super.runRowAction(action, row);
      return;
    }
    const binding = (row['binding'] || {}) as ConfigurableCrudRecord;
    let models: AiModel[] = [];
    try {
      models = await this.tenantAi.models(
        String(binding['providerUUID'] ?? ''),
        undefined,
        undefined,
        undefined,
        'transcription',
      );
    } catch {
      // The API still validates the selected model; an unavailable catalog leaves only the stored value.
    }
    await this.openFormOnlyDialog(
      tenantBindingForm(row, aiModelOptions(models, binding['model'])),
    );
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const [features, bindings, candidates] = await Promise.all([
      super.fetchItems(filters, abortSignal),
      this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>('ai/feature-bindings'),
      // Without providers or endpoints the dialog keeps the kind rule and the API refusal.
      Promise.all([this.tenantAi.activeProviders(), this.tenantAi.compatibleEndpoints()]).catch(
        () => null,
      ),
    ]);
    return features.map((raw) => {
      const row = normalizeTenantAiFeature(raw, bindings.data.items);
      return candidates
        ? { ...row, capableProviderUUIDs: capableProviderUUIDs(row, ...candidates) }
        : row;
    });
  }
}
