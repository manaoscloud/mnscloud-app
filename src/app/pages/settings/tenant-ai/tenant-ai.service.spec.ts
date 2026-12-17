import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import {
  AiCompatibleEndpoint,
  PLATFORM_POLICY,
  TenantAiService,
  aiFeatureNeed,
  providerServesFeature,
  tenantAiError,
} from './tenant-ai.service';

describe('TenantAiService', () => {
  let api: jasmine.SpyObj<ApiService>;
  let service: TenantAiService;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['get', 'put', 'post']);
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    service = TestBed.inject(TenantAiService);
  });
  it('reads and saves the session policy without a caller-supplied tenant', async () => {
    api.get.and.resolveTo({ data: PLATFORM_POLICY });
    api.put.and.resolveTo({ data: PLATFORM_POLICY });
    expect(await service.policy()).toEqual(PLATFORM_POLICY);
    expect(await service.savePolicy(PLATFORM_POLICY)).toEqual(PLATFORM_POLICY);
    expect(api.get).toHaveBeenCalledWith('ai/policy');
    expect(api.put).toHaveBeenCalledWith('ai/policy', PLATFORM_POLICY);
  });
  it('sends a typed key only in the models POST body', async () => {
    api.post.and.resolveTo({ data: { items: [{ id: 'model', label: 'Model' }] } });
    expect(await service.models('', 'openai', 'test-key-placeholder')).toEqual([
      { id: 'model', label: 'Model' },
    ]);
    expect(api.post).toHaveBeenCalledWith('ai/providers/models', {
      kind: 'openai',
      apiKey: 'test-key-placeholder',
    });
    expect(api.get).not.toHaveBeenCalled();
  });
  it('names the compatible endpoint by code, never by URL, in the models POST body', async () => {
    api.post.and.resolveTo({ data: { items: [] } });
    await service.models('', 'openai_compatible', 'test-key-placeholder', 'local-llm');
    expect(api.post).toHaveBeenCalledWith('ai/providers/models', {
      kind: 'openai_compatible',
      apiKey: 'test-key-placeholder',
      compatibleEndpointCode: 'local-llm',
    });
  });
  it('lists the active compatible endpoints of the master catalog', async () => {
    api.get.and.resolveTo({
      data: {
        items: [
          { Code: 'local-llm', Name: 'Local LLM', Host: 'llm.example.com', SupportsJsonSchema: 1 },
          { code: 'other', supportsTools: true },
          { Name: 'No code' },
        ],
      },
    });
    expect(await service.compatibleEndpoints()).toEqual([
      {
        code: 'local-llm',
        name: 'Local LLM',
        host: 'llm.example.com',
        supportsJsonSchema: true,
        supportsTools: false,
      },
      { code: 'other', name: 'other', host: '', supportsJsonSchema: false, supportsTools: true },
    ]);
    expect(api.get).toHaveBeenCalledWith('ai/compatible-endpoints');
    api.get.and.resolveTo({ data: [{ Code: 'array-shape', Name: 'Array' }] });
    expect((await service.compatibleEndpoints())[0].code).toBe('array-shape');
  });
  it('uses only the tenant provider route for a stored key', async () => {
    api.get.and.resolveTo({ data: { items: [] } });
    await service.models('provider/uuid');
    expect(api.get).toHaveBeenCalledWith('ai/providers/provider%2Fuuid/models');
    expect(api.post).not.toHaveBeenCalled();
  });
  it('filters tenant provider models by transcription capability', async () => {
    api.get.and.resolveTo({ data: { items: [{ id: 'whisper-1', label: 'Whisper 1' }] } });
    expect(
      await service.models('provider-uuid', undefined, undefined, undefined, 'transcription'),
    ).toEqual([{ id: 'whisper-1', label: 'Whisper 1' }]);
    expect(api.get).toHaveBeenCalledWith(
      'ai/providers/provider-uuid/models?capability=transcription',
    );
  });
  it('preserves entitlement and resolution data in the feature list', async () => {
    const feature = {
      code: 'support.triage',
      byokEntitled: false,
      effectiveSource: 'platform',
      resolveReason: 'not_entitled',
    };
    api.get.and.resolveTo({ data: { items: [feature] } });
    expect(await service.features()).toEqual([feature]);
    expect(api.get).toHaveBeenCalledWith('ai/features');
  });
  it('maps all tenant errors without exposing provider messages', () => {
    for (const code of [
      'AI_TENANT_NOT_CONFIGURED',
      'AI_TENANT_KEY_INVALID',
      'AI_TENANT_QUOTA',
      'AI_TENANT_RATE_LIMIT',
      'AI_TENANT_TEST_LIMIT',
    ]) {
      expect(tenantAiError({ error: { code, error: 'private provider message' } })).toBe(
        `tenantAi.errors.${code}`,
      );
      expect(tenantAiError({ error: { error: `${code}: private provider message` } })).toBe(
        `tenantAi.errors.${code}`,
      );
    }
    expect(tenantAiError({ error: { error: 'AI tenant keys are not contracted' } })).toBe(
      'tenantAi.notContracted',
    );
    expect(tenantAiError(null)).toBeNull();
  });
});

describe('providerServesFeature', () => {
  const endpoints: AiCompatibleEndpoint[] = [
    { code: 'full', name: 'Full', host: 'a', supportsJsonSchema: true, supportsTools: true },
    { code: 'json', name: 'Json', host: 'b', supportsJsonSchema: true, supportsTools: false },
    { code: 'tools', name: 'Tools', host: 'c', supportsJsonSchema: false, supportsTools: true },
  ];
  const text = { code: 'support.triage', capability: 'text' };
  const agentic = { code: 'app.assistant.data', capability: 'text' };
  const speech = { code: 'speech.feature', capability: 'speech' };
  const transcription = { code: 'voip.pabx.call_transcription', capability: 'transcription' };
  const compatible = (code: string) => ({
    Kind: 'openai_compatible',
    CompatibleEndpointCode: code,
  });
  it('derives the need from the capability, the agentic flag and the agentic list', () => {
    expect(aiFeatureNeed(speech)).toBe('speech');
    expect(aiFeatureNeed(transcription)).toBe('transcription');
    expect(aiFeatureNeed(agentic)).toBe('tools');
    expect(aiFeatureNeed(text)).toBe('json_schema');
    expect(aiFeatureNeed({ ...text, Agentic: 1 })).toBe('tools');
    expect(aiFeatureNeed({ ...agentic, agentic: false })).toBe('json_schema');
  });
  it('serves speech and transcription only with kind openai', () => {
    expect(providerServesFeature({ Kind: 'openai' }, speech, endpoints)).toBeTrue();
    expect(providerServesFeature({ Kind: 'openai' }, transcription, endpoints)).toBeTrue();
    for (const kind of ['anthropic', 'gemini', 'azure_openai']) {
      expect(providerServesFeature({ Kind: kind }, speech, endpoints)).toBeFalse();
      expect(providerServesFeature({ Kind: kind }, transcription, endpoints)).toBeFalse();
    }
    expect(providerServesFeature(compatible('full'), speech, endpoints)).toBeFalse();
    expect(providerServesFeature(compatible('full'), transcription, endpoints)).toBeFalse();
  });
  it('serves text and agentic features with official kinds and azure_openai', () => {
    for (const kind of ['openai', 'anthropic', 'gemini', 'azure_openai']) {
      expect(providerServesFeature({ Kind: kind }, text, endpoints)).toBeTrue();
      expect(providerServesFeature({ Kind: kind }, agentic, endpoints)).toBeTrue();
    }
    expect(providerServesFeature({ Kind: 'unknown' }, text, endpoints)).toBeFalse();
  });
  it('judges openai_compatible by the catalog endpoint flags', () => {
    expect(providerServesFeature(compatible('json'), text, endpoints)).toBeTrue();
    expect(providerServesFeature(compatible('json'), agentic, endpoints)).toBeFalse();
    expect(providerServesFeature(compatible('tools'), text, endpoints)).toBeFalse();
    expect(providerServesFeature(compatible('TOOLS'), agentic, endpoints)).toBeTrue();
    expect(providerServesFeature(compatible('gone'), text, endpoints)).toBeFalse();
    expect(providerServesFeature(compatible(''), text, endpoints)).toBeFalse();
  });
});
