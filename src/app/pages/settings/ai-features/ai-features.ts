import { Component, signal } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudField,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { aiModelOptions, aiProviderKindLabel } from '../ai-providers/ai-providers';
import {
  FINANCIAL_AI_FEATURE_META,
  financialAiFeatureHintKey,
} from '../../financial/shared/financial-ai';

/** AI features of the platform (catalog of the API, `GET system/ai/features`). */
export const AI_FEATURE_OPTIONS = [
  { value: 'crm.prospect_summary', label: 'crm.prospect.summary' },
  { value: 'crm.next_action', label: 'crm.prospect.nextAction' },
  { value: 'registry.documents.assist', label: 'Document classification and extraction' },
  { value: 'support.triage', label: 'Support ticket triage' },
  { value: 'help.tutorial.script', label: 'Tutorial video script' },
  { value: 'help.tutorial.narration', label: 'Tutorial video narration' },
  { value: 'automation.intent.classify', label: 'Automation intent classification' },
  { value: 'automation.extract', label: 'Automation data extraction' },
  { value: 'automation.agent.answer', label: 'Automation knowledge answer' },
  { value: 'automation.handoff.summary', label: 'Automation handoff summary' },
  { value: 'automation.flow.draft', label: 'Automation flow draft' },
  { value: 'automation.flow.review', label: 'Automation flow review' },
  { value: 'voip.pabx.call_transcription', label: 'PABX call transcription' },
  {
    value: 'financial.dashboard_summary',
    label: FINANCIAL_AI_FEATURE_META['financial.dashboard_summary'].labelKey,
  },
  {
    value: 'financial.ask',
    label: FINANCIAL_AI_FEATURE_META['financial.ask'].labelKey,
  },
  {
    value: 'financial.delinquency_risk',
    label: FINANCIAL_AI_FEATURE_META['financial.delinquency_risk'].labelKey,
  },
];

/** Features that turn text into audio (speech model + voice) instead of answering text. */
export const SPEECH_AI_FEATURES: readonly string[] = ['help.tutorial.narration'];

/** Features that transcribe audio into text (OpenAI transcription model, no voice). */
export const TRANSCRIPTION_AI_FEATURES: readonly string[] = ['voip.pabx.call_transcription'];

export function isSpeechFeature(feature: unknown): boolean {
  return SPEECH_AI_FEATURES.includes(String(feature ?? ''));
}

export function isTranscriptionFeature(feature: unknown): boolean {
  return TRANSCRIPTION_AI_FEATURES.includes(String(feature ?? ''));
}

export function featureCapability(feature: unknown): 'speech' | 'transcription' | 'text' {
  if (isSpeechFeature(feature)) return 'speech';
  if (isTranscriptionFeature(feature)) return 'transcription';
  return 'text';
}

/** OpenAI voices (`GET system/ai/features` → `voices.openai`); every voice speaks pt/en/es. */
export const OPENAI_VOICE_OPTIONS = [
  'alloy',
  'ash',
  'ballad',
  'cedar',
  'coral',
  'echo',
  'fable',
  'marin',
  'nova',
  'onyx',
  'sage',
  'shimmer',
  'verse',
].map((voice) => ({ value: voice, label: voice[0].toUpperCase() + voice.slice(1) }));

/** Prompt cache of a feature: the gateway decides per provider when it pays (`auto`). */
export const PROMPT_CACHE_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'off', label: 'Off' },
];
export const PROMPT_CACHE_TTL_OPTIONS = [
  { value: '5m', label: '5 minutes' },
  { value: '1h', label: '1 hour' },
];

export function aiFeatureLabel(feature: unknown): string {
  return (
    AI_FEATURE_OPTIONS.find((option) => option.value === feature)?.label ?? String(feature ?? '')
  );
}

const config = defineCrud({
  endpoint: 'system/ai/feature-bindings',
  uuidField: 'AiFeatureBindingUUID',
  pageTitle: 'AI features',
  pageDescription:
    'Which AI provider and model each platform feature uses, with its hourly cost limit.',
  createTitle: 'Configure AI feature',
  editTitle: 'Edit AI feature',
  dialogDescription:
    'Changes apply to the next call of the feature. Without a model the provider default model is used.',
  searchPlaceholder: 'Feature, provider or model',
  emptyLabel: 'No AI features configured.',
  deleteTitle: 'Remove AI feature configuration',
  deleteMessage:
    'Remove this configuration? The feature stops calling AI until it is configured again.',
  savedMessage: 'AI feature saved successfully.',
  deletedMessage: 'AI feature configuration removed.',
  deleteFailedMessage: 'Failed to remove the AI feature configuration.',
  bulkDelete: 'per-row',
  serverSidePagination: true,
  initialValues: {
    status: 1,
    feature: 'support.triage',
    AiProviderAipUUID: '',
    model: '',
    maxOutputTokens: '',
    maxCallsPerHour: 120,
    promptCache: 'auto',
    promptCacheTtl: '5m',
    voice: '',
    voiceInstructions: '',
  },
  rowActions: [
    {
      key: 'tenant-keys',
      label: 'tenantAi.allowed',
      icon: 'key',
      form: (row) =>
        defineCrud({
          endpoint: `system/ai/features/${encodeURIComponent(String(row['Feature']))}/tenant-keys`,
          createMethod: 'put',
          uuidField: 'Feature',
          pageTitle: 'tenantAi.allowed',
          pageDescription: 'tenantAi.masterHelp',
          createTitle: 'tenantAi.allowed',
          dialogDescription: 'tenantAi.masterHelp',
          initialValues: {
            allowed: Number(row['TenantKeyAllowed'] || 0),
            maxCallsPerHour: Number(row['TenantMaxCallsPerHour'] || 600),
          },
          columns: [],
          fields: [
            {
              key: 'allowed',
              label: 'tenantAi.allowed',
              type: 'status',
              span: 1,
              help: 'tenantAi.masterHelp',
            },
            {
              key: 'maxCallsPerHour',
              label: 'tenantAi.byokCap',
              type: 'number',
              required: true,
              span: 1,
              help: 'tenantAi.capHelp',
            },
          ],
          payload: (values) => ({
            allowed: Number(values['allowed']) === 1,
            maxCallsPerHour: Number(values['maxCallsPerHour']),
          }),
        }),
    },
    {
      key: 'test-voice',
      label: 'Test voice',
      icon: 'record_voice_over',
      tooltip: 'Speaks a short sample with this voice; the call counts in the AI usage.',
      visible: (row) => isSpeechFeature(row['Feature']),
    },
  ],
  columns: [
    {
      id: 'tenantKeyAllowed',
      field: 'TenantKeyAllowed',
      label: 'tenantAi.allowed',
      kind: 'boolean',
      rowAction: 'tenant-keys',
    },
    {
      id: 'tenantMaxCalls',
      field: 'TenantMaxCallsPerHour',
      label: 'tenantAi.byokCap',
      kind: 'number',
      rowAction: 'tenant-keys',
    },
    {
      id: 'feature',
      field: 'Feature',
      label: 'Feature',
      kind: 'identity',
      value: (row, translate) => translate(aiFeatureLabel(row['Feature'])),
      detail: (row) => String(row['Feature'] ?? ''),
    },
    {
      id: 'provider',
      field: 'ProviderName',
      label: 'Provider',
      kind: 'related',
      detail: (row, translate) => translate(aiProviderKindLabel(row['ProviderKind'])),
    },
    { id: 'model', field: 'EffectiveModel', label: 'Model' },
    {
      id: 'voice',
      field: 'Voice',
      label: 'Voice',
      optional: true,
      value: (row) =>
        OPENAI_VOICE_OPTIONS.find((option) => option.value === row['Voice'])?.label ?? '-',
    },
    {
      id: 'usage',
      field: 'CallsLastHour',
      label: 'Calls in the last hour',
      value: (row) =>
        `${Number(row['CallsLastHour'] ?? 0)} / ${Number(row['MaxCallsPerHour'] ?? 0)}`,
    },
    {
      id: 'cache',
      field: 'PromptCache',
      label: 'Prompt cache',
      value: (row, translate) =>
        isSpeechFeature(row['Feature']) || isTranscriptionFeature(row['Feature'])
          ? '-'
          : row['PromptCache'] === 'off'
            ? translate('Off')
            : `${translate('Automatic')} · ${translate(
                PROMPT_CACHE_TTL_OPTIONS.find((o) => o.value === row['PromptCacheTtl'])?.label ??
                  '5 minutes',
              )}`,
    },
    { id: 'ready', field: 'Ready', label: 'Ready', kind: 'boolean' },
    { id: 'status', field: 'Status', label: 'Status', kind: 'status', className: 'status-col' },
  ],
  fields: [
    {
      key: 'status',
      source: 'Status',
      payloadKey: 'status',
      label: 'Status',
      type: 'status',
      span: 1,
    },
    {
      key: 'feature',
      source: 'Feature',
      payloadKey: 'feature',
      label: 'Feature',
      type: 'search-select',
      options: AI_FEATURE_OPTIONS,
      translateOptions: true,
      required: true,
      help: 'Each feature has one configuration.',
      helpWhen: ({ values }) =>
        financialAiFeatureHintKey(values['feature']) ?? 'Each feature has one configuration.',
      span: 1,
    },
    {
      key: 'AiProviderAipUUID',
      source: 'AiProviderAipUUID',
      payloadKey: 'AiProviderAipUUID',
      label: 'AI provider',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'system/ai/providers',
        uuidField: 'AiProviderUUID',
        labelField: 'Name',
        descriptionField: 'DefaultModel',
        selectedLabelField: 'ProviderName',
      },
      help: 'Active platform provider. Feature data is sent to it on every call.',
      span: 1,
    },
    {
      key: 'model',
      source: 'Model',
      payloadKey: 'model',
      label: 'Model',
      type: 'search-select',
      requiredWhen: ({ values }) =>
        isSpeechFeature(values['feature']) || isTranscriptionFeature(values['feature']),
      helpWhen: ({ values }) =>
        isSpeechFeature(values['feature'])
          ? 'Speech models of the provider (OpenAI), e.g. gpt-4o-mini-tts, which follows the tone instructions.'
          : isTranscriptionFeature(values['feature'])
            ? 'Transcription models of the provider (OpenAI), e.g. gpt-4o-mini-transcribe or whisper-1.'
            : 'Models listed by the selected provider. Leave empty to use its default model.',
      span: 1,
    },
    {
      key: 'voice',
      source: 'Voice',
      payloadKey: 'voice',
      label: 'Voice',
      type: 'search-select',
      options: OPENAI_VOICE_OPTIONS,
      translateOptions: false,
      hiddenWhen: ({ values }) => !isSpeechFeature(values['feature']),
      requiredWhen: ({ values }) => isSpeechFeature(values['feature']),
      help: 'Every voice speaks Portuguese, English and Spanish. Use Test voice in the list to hear it.',
      span: 1,
    },
    {
      key: 'voiceInstructions',
      source: 'VoiceInstructions',
      payloadKey: 'voiceInstructions',
      label: 'Tone and style',
      type: 'textarea',
      hiddenWhen: ({ values }) => !isSpeechFeature(values['feature']),
      help: 'How the voice should sound, e.g. warm, energetic and clear, like a friendly teacher. Ignored by tts-1 models.',
      span: 4,
    },
    {
      key: 'maxOutputTokens',
      source: 'MaxOutputTokens',
      payloadKey: 'maxOutputTokens',
      label: 'Max output tokens',
      type: 'number',
      hiddenWhen: ({ values }) =>
        isSpeechFeature(values['feature']) || isTranscriptionFeature(values['feature']),
      help: 'Leave empty to use the provider limit (256 to 32000).',
      span: 1,
    },
    {
      key: 'maxCallsPerHour',
      source: 'MaxCallsPerHour',
      payloadKey: 'maxCallsPerHour',
      label: 'Calls per hour',
      type: 'number',
      required: true,
      help: 'Cost control: calls above this limit fail until the hour rolls over.',
      span: 1,
    },
    {
      key: 'promptCache',
      source: 'PromptCache',
      payloadKey: 'promptCache',
      label: 'Prompt cache',
      type: 'search-select',
      hiddenWhen: ({ values }) =>
        isSpeechFeature(values['feature']) || isTranscriptionFeature(values['feature']),
      options: PROMPT_CACHE_OPTIONS,
      translateOptions: true,
      required: true,
      help: 'The provider reuses the fixed instructions of the feature at about 10% of the input price. Automatic only uses it when the feature is busy enough to pay off; OpenAI and Gemini also cache on their own.',
      span: 1,
    },
    {
      key: 'promptCacheTtl',
      source: 'PromptCacheTtl',
      payloadKey: 'promptCacheTtl',
      label: 'Cache duration',
      type: 'search-select',
      options: PROMPT_CACHE_TTL_OPTIONS,
      translateOptions: true,
      hiddenWhen: ({ values }) =>
        values['promptCache'] === 'off' ||
        isSpeechFeature(values['feature']) ||
        isTranscriptionFeature(values['feature']),
      help: 'Anthropic: 5 minutes for steady traffic; 1 hour for calls spread over the hour (the cache write costs more).',
      span: 1,
    },
  ],
  payload: (values) => ({
    status: Number(values['status'] ?? 1),
    feature: values['feature'],
    AiProviderAipUUID: values['AiProviderAipUUID'],
    model: values['model'] || null,
    maxOutputTokens: values['maxOutputTokens'] ? Number(values['maxOutputTokens']) : null,
    maxCallsPerHour: Number(values['maxCallsPerHour'] || 120),
    promptCache: values['promptCache'] || 'auto',
    promptCacheTtl: values['promptCacheTtl'] || '5m',
    voice: isSpeechFeature(values['feature']) ? values['voice'] || null : null,
    voiceInstructions: isSpeechFeature(values['feature'])
      ? values['voiceInstructions'] || null
      : null,
  }),
});

type AiModelOption = { id: string; label: string };

@Component({
  selector: 'app-ai-features',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class AiFeatureBindingsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const [rows, catalog] = await Promise.all([
      super.fetchItems(filters, abortSignal),
      this.api.get<{
        data: {
          items: Array<{ code: string; tenantKeyAllowed: boolean; tenantMaxCallsPerHour: number }>;
        };
      }>('system/ai/features'),
    ]);
    return rows.map((row) => {
      const feature = catalog.data.items.find((item) => item.code === row['Feature']);
      return {
        ...row,
        TenantKeyAllowed: feature?.tenantKeyAllowed,
        TenantMaxCallsPerHour: feature?.tenantMaxCallsPerHour,
      };
    });
  }
  private readonly models = signal<AiModelOption[]>([]);
  private readonly modelsLoading = signal(false);
  private modelsRequest = 0;
  private readonly dynamicFeatures = signal<{ value: string; label: string }[]>([]);

  constructor() {
    super(config);
    void this.loadDynamicFeatures();
  }

  private async loadDynamicFeatures(): Promise<void> {
    try {
      const response = await this.api.get<{
        data?: { items?: Array<{ code: string; label: string }> };
      }>('system/ai/features', { silent: true });
      if (response?.data?.items?.length) {
        this.dynamicFeatures.set(
          response.data.items.map((item) => ({
            value: item.code,
            label: item.label,
          })),
        );
      }
    } catch {
      // Fall back to static catalog
    }
  }

  override startCreate(): void {
    this.models.set([]);
    super.startCreate();
  }

  override startEdit(row: ConfigurableCrudRecord): void {
    this.models.set([]);
    super.startEdit(row);
    void this.loadModels(String(row['AiProviderAipUUID'] ?? ''), row['Feature']);
  }

  override fieldOptions(field: ConfigurableCrudField): readonly ConfigurableCrudOption[] {
    if (field.key === 'model') {
      return aiModelOptions(this.models(), this.formValues()['model']);
    }
    if (field.key === 'feature' && this.dynamicFeatures().length > 0) {
      return this.dynamicFeatures();
    }
    return super.fieldOptions(field);
  }

  override fieldLoading(field: ConfigurableCrudField): boolean {
    return field.key === 'model' ? this.modelsLoading() : super.fieldLoading(field);
  }

  protected override onFieldValueChanged(key: string, value: unknown): void {
    if (key === 'AiProviderAipUUID') {
      this.patchFormValues({ model: '' });
      void this.loadModels(String(value ?? ''), this.formValues()['feature']);
    } else if (key === 'feature') {
      // Text and speech features list different models of the same provider.
      this.patchFormValues({ model: '' });
      void this.loadModels(String(this.formValues()['AiProviderAipUUID'] ?? ''), value);
    }
  }

  /** Test voice: plays a short sample spoken with the bound voice, in the user language. */
  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key !== 'test-voice') return;
    try {
      const response = await this.api.post<{
        data?: { AudioBase64?: string; MediaType?: string; LatencyMs?: number };
      }>(`system/ai/feature-bindings/${String(row['AiFeatureBindingUUID'])}/test-voice`, {
        language: this.transloco.getActiveLang(),
      });
      const sample = response.data;
      if (!sample?.AudioBase64) throw new Error('empty');
      await new Audio(
        `data:${sample.MediaType ?? 'audio/mpeg'};base64,${sample.AudioBase64}`,
      ).play();
      this.snack.success(
        this.t('Voice sample played ({{ ms }} ms).', { ms: sample.LatencyMs ?? 0 }),
      );
    } catch (error) {
      const body = (error as { error?: { error?: string } })?.error;
      this.snack.error(this.t(body?.error || 'Could not play the voice sample.'));
    } finally {
      this.refreshList();
    }
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord) {
    return {
      ...payload,
      ...(this.editingRecord() ? { expectedRevision: this.editingRecord()?.['Revision'] } : {}),
    };
  }

  private async loadModels(providerUUID: string, feature: unknown): Promise<void> {
    const request = ++this.modelsRequest;
    if (!providerUUID) {
      this.models.set([]);
      return;
    }
    this.modelsLoading.set(true);
    try {
      const response = await this.api.get<{ data?: { items?: AiModelOption[] } }>(
        `system/ai/providers/${providerUUID}/models?capability=${featureCapability(feature)}`,
        { silent: true },
      );
      if (request === this.modelsRequest) this.models.set(response.data?.items ?? []);
    } catch (error) {
      if (request !== this.modelsRequest) return;
      this.models.set([]);
      const body = (error as { error?: { error?: string } })?.error;
      this.snack.error(this.t(body?.error || 'Could not load the models of the provider.'));
    } finally {
      if (request === this.modelsRequest) this.modelsLoading.set(false);
    }
  }
}
