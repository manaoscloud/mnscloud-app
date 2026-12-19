import { aiModelOptions } from '../ai-providers/ai-providers';
import { capableProviderUUIDs, tenantBindingForm } from './tenant-ai-features';
import { normalizeTenantAiFeature } from '../tenant-ai/tenant-ai.service';

describe('tenant AI binding form', () => {
  it('creates a tenant binding and clears voice settings for text', () => {
    const config = tenantBindingForm({ code: 'support.triage', capability: 'text' });
    expect(config.endpoint).toBe('ai/feature-bindings');
    expect(config.createMethod).toBe('post');
    const payload = config.payload!(
      {
        AiTenantProviderAtpUUID: 'own-provider',
        voice: 'coral',
        voiceInstructions: 'ignored',
        promptCache: 'auto',
        promptCacheTtl: '5m',
      },
      false,
    );
    expect(payload['providerUUID']).toBe('own-provider');
    expect(payload['model']).toBeNull();
    expect(payload['voice']).toBeNull();
    expect(payload['voiceInstructions']).toBeNull();
  });
  it('updates with the displayed revision and requires model and voice for speech', () => {
    const config = tenantBindingForm({
      code: 'speech.feature',
      capability: 'speech',
      binding: { uuid: 'binding-uuid', revision: 7, providerUUID: 'own-provider' },
    });
    expect(config.endpoint).toBe('ai/feature-bindings/binding-uuid');
    expect(config.createMethod).toBe('put');
    expect(config.fields.find((field) => field.key === 'voice')?.required).toBeTrue();
    expect(config.fields.find((field) => field.key === 'model')?.required).toBeTrue();
    const payload = config.payload!(
      {
        AiTenantProviderAtpUUID: 'own-provider',
        model: 'speech-model',
        voice: 'coral',
        voiceInstructions: 'Calm',
        maxCallsPerHour: '25',
      },
      false,
    );
    expect(payload['expectedRevision']).toBe(7);
    expect(payload['voice']).toBe('coral');
    expect(payload['maxCallsPerHour']).toBe(25);
  });
  it('offers only the providers that can serve the feature', () => {
    const providers = [
      { AiTenantProviderUUID: 'p-openai', Kind: 'openai', Status: 1 },
      { AiTenantProviderUUID: 'p-anthropic', Kind: 'anthropic', Status: 1 },
      {
        AiTenantProviderUUID: 'p-json',
        Kind: 'openai_compatible',
        CompatibleEndpointCode: 'json',
        Status: 1,
      },
      { AiTenantProviderUUID: 'p-off', Kind: 'openai', Status: 0 },
    ];
    const endpoints = [
      { code: 'json', name: 'Json', host: 'h', supportsJsonSchema: true, supportsTools: false },
    ];
    const agentic = { code: 'app.assistant.data', capability: 'text' };
    const capable = capableProviderUUIDs(agentic, providers, endpoints);
    expect(capable).toEqual(['p-openai', 'p-anthropic']);
    expect(capableProviderUUIDs({ code: 'x', capability: 'text' }, providers, endpoints)).toEqual([
      'p-openai',
      'p-anthropic',
      'p-json',
    ]);
    const field = tenantBindingForm({ ...agentic, capableProviderUUIDs: capable }).fields[0];
    const accept = field.remoteLookup!.accept!;
    expect(field.hidden).toBeFalse();
    expect(accept(providers[0])).toBeTrue();
    expect(accept(providers[2])).toBeFalse();
    expect(accept(providers[3])).toBeFalse();
  });
  it('shows the hint instead of an empty provider select when none can serve', () => {
    const config = tenantBindingForm({
      code: 'speech.feature',
      capability: 'speech',
      capableProviderUUIDs: [],
    });
    const field = config.fields.find((item) => item.key === 'AiTenantProviderAtpUUID')!;
    expect(config.dialogDescription).toBe('tenantAi.noCapableProvider');
    expect(field.hidden).toBeTrue();
    expect(field.required).toBeFalse();
  });
  it('keeps the kind rule when the candidates could not be loaded', () => {
    const accept = tenantBindingForm({ code: 'speech.feature', capability: 'speech' }).fields[0]
      .remoteLookup!.accept!;
    expect(accept({ Kind: 'openai', Status: 1 })).toBeTrue();
    expect(accept({ Kind: 'anthropic', Status: 1 })).toBeFalse();
  });
  it('requires OpenAI and model for transcription without voice fields', () => {
    const modelName = ['GPT-4o', 'mini', 'transcribe'].join(' ');
    const config = tenantBindingForm(
      {
        code: 'voip.pabx.call_transcription',
        capability: 'transcription',
      },
      aiModelOptions([{ id: 'gpt-4o-mini-transcribe', label: modelName }], ''),
    );
    expect(config.fields.find((field) => field.key === 'model')?.required).toBeTrue();
    expect(config.fields.find((field) => field.key === 'model')?.type).toBe('search-select');
    expect(config.fields.find((field) => field.key === 'model')?.options).toEqual([
      jasmine.objectContaining({ value: 'gpt-4o-mini-transcribe', label: modelName }),
    ]);
    expect(config.fields.find((field) => field.key === 'voice')).toBeUndefined();
    expect(config.fields.find((field) => field.key === 'voiceInstructions')).toBeUndefined();
    const accept = config.fields[0].remoteLookup!.accept!;
    expect(accept({ Kind: 'openai', Status: 1 })).toBeTrue();
    expect(accept({ Kind: 'anthropic', Status: 1 })).toBeFalse();
    const payload = config.payload!(
      {
        AiTenantProviderAtpUUID: 'own-provider',
        model: 'gpt-4o-mini-transcribe',
        voice: 'coral',
        voiceInstructions: 'ignored',
      },
      false,
    );
    expect(payload['voice']).toBeNull();
    expect(payload['voiceInstructions']).toBeNull();
  });
});

describe('tenant AI feature rows', () => {
  // Shape returned by GET ai/features (ProcAiTenantFeatureList columns).
  const apiRow = {
    Code: 'support.remote.assist',
    Name: 'Remote support assistant',
    Capability: 'text',
    tenantKeyAllowed: true,
    entitled: true,
    byokEntitled: true,
    BindingUUID: 'binding-uuid',
    ProviderUUID: 'own-provider',
    Model: 'gpt-4.1-mini',
    KeySource: 'tenant',
    ResolveReason: 'tenant_binding',
  };
  it('reads the API columns and completes the binding from the bindings list', () => {
    const row = normalizeTenantAiFeature(apiRow, [
      {
        AiTenantFeatureBindingUUID: 'binding-uuid',
        Feature: 'support.remote.assist',
        ProviderName: 'My OpenAI',
        Revision: 3,
        MaxCallsPerHour: 40,
      },
    ]);
    expect(row['code']).toBe('support.remote.assist');
    expect(row['name']).toBe('Remote support assistant');
    expect(row['effectiveSource']).toBe('tenant');
    expect(row['resolveReason']).toBe('tenant_binding');
    const binding = row['binding'] as Record<string, unknown>;
    expect(binding['uuid']).toBe('binding-uuid');
    expect(binding['providerName']).toBe('My OpenAI');
    expect(binding['revision']).toBe(3);
    const config = tenantBindingForm(row);
    expect(config.createMethod).toBe('put');
    expect(config.initialValues?.['AiTenantProviderAtpUUID']).toBe('own-provider');
    expect(config.initialValues?.['maxCallsPerHour']).toBe(40);
  });
  it('has no binding when the feature follows the policy', () => {
    const row = normalizeTenantAiFeature({
      ...apiRow,
      BindingUUID: null,
      ProviderUUID: null,
      KeySource: 'platform',
      ResolveReason: 'policy_platform',
    });
    expect(row['binding']).toBeNull();
    expect(row['effectiveSource']).toBe('platform');
    expect(tenantBindingForm(row).createMethod).toBe('post');
  });

  it('uses financial AI billing hints in the binding dialog description', () => {
    expect(
      tenantBindingForm({ code: 'financial.dashboard_summary', capability: 'text' })
        .dialogDescription,
    ).toBe('financial.ai.feature.dashboardSummaryHint');
    expect(
      tenantBindingForm({ code: 'financial.ask', capability: 'text' }).dialogDescription,
    ).toBe('financial.ai.feature.askHint');
    expect(
      tenantBindingForm({ code: 'financial.delinquency_risk', capability: 'text' })
        .dialogDescription,
    ).toBe('financial.ai.feature.delinquencyRiskHint');
  });
});
