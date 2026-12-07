import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { PLATFORM_POLICY, TenantAiService, tenantAiError } from './tenant-ai.service';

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
