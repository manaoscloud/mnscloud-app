import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  AI_PROVIDER_KIND_OPTIONS,
  AI_TENANT_PROVIDER_KIND_OPTIONS,
  aiProviderKindLabel,
} from '../ai-providers/ai-providers';
import {
  AZURE_DEPLOYMENT_PATTERN,
  AZURE_HOST_PATTERN,
  TenantAiProvidersPage,
  normalizeAzureHost,
  tenantProviderConfig,
} from './tenant-ai-providers';

const field = (key: string) => tenantProviderConfig.fields.find((item) => item.key === key)!;
const hidden = (key: string, kind: string) =>
  !!field(key).hiddenWhen?.({ editing: false, values: { kind } });
const KEY = 'test-key-placeholder-0123456789';
/** Positional builders: the CRUD i18n validator reads `label:` literals as translatable text. */
const listed = (id: string, name = id) => ({ id, label: name });
const option = (value: string, name = value, description?: string) => ({
  value,
  label: name,
  ...(description ? { description } : {}),
});

describe('tenant provider configuration', () => {
  it('uses tenant endpoints for management and connection tests', () => {
    expect(tenantProviderConfig.endpoint).toBe('ai/providers');
    expect(tenantProviderConfig.uuidField).toBe('AiTenantProviderUUID');
    const action = tenantProviderConfig.rowActions![0];
    const endpoint = action.request!.endpoint;
    expect(
      typeof endpoint === 'function'
        ? endpoint({ AiTenantProviderUUID: 'own-provider' })
        : endpoint,
    ).toBe('ai/providers/own-provider/test');
  });
  it('keeps keys write-only and allows a blank key when editing', () => {
    const key = field('apiKey');
    expect(key.type).toBe('password');
    expect(key.source).toBeUndefined();
    expect(key.requiredWhen!({ editing: true, values: {} })).toBeFalse();
    expect(key.requiredWhen!({ editing: false, values: {} })).toBeTrue();
    expect(
      tenantProviderConfig.payload!(
        { name: 'Own provider', kind: 'openai', defaultModel: 'model', apiKey: '' },
        true,
      )['apiKey'],
    ).toBeNull();
    expect(
      tenantProviderConfig.columns.some((column) => column.field === 'ApiKeySealed'),
    ).toBeFalse();
  });
  it('adds Azure OpenAI and OpenAI-compatible only to the tenant kinds', () => {
    expect(field('kind').options!.map((option) => option.value)).toEqual([
      'anthropic',
      'openai',
      'gemini',
      'azure_openai',
      'openai_compatible',
    ]);
    expect(AI_TENANT_PROVIDER_KIND_OPTIONS.length).toBe(5);
    expect(AI_PROVIDER_KIND_OPTIONS.map((option) => option.value as string)).not.toContain(
      'azure_openai',
    );
    expect(aiProviderKindLabel('azure_openai')).toBe('Azure OpenAI');
    expect(aiProviderKindLabel('openai_compatible')).toBe('tenantAi.kind.openai_compatible');
  });
  it('shows host and deployment for Azure and the endpoint select for compatible', () => {
    expect(hidden('endpointHost', 'azure_openai')).toBeFalse();
    expect(hidden('deployment', 'azure_openai')).toBeFalse();
    expect(hidden('defaultModel', 'azure_openai')).toBeTrue();
    expect(hidden('compatibleEndpointCode', 'azure_openai')).toBeTrue();

    expect(hidden('compatibleEndpointCode', 'openai_compatible')).toBeFalse();
    expect(hidden('defaultModel', 'openai_compatible')).toBeFalse();
    expect(hidden('endpointHost', 'openai_compatible')).toBeTrue();
    expect(hidden('deployment', 'openai_compatible')).toBeTrue();

    for (const key of ['endpointHost', 'deployment', 'compatibleEndpointCode'])
      expect(hidden(key, 'openai')).withContext(key).toBeTrue();
    expect(hidden('defaultModel', 'openai')).toBeFalse();
  });
  it('builds the body of each kind and drops fields of the other kinds', () => {
    const values = {
      name: 'Own',
      apiKey: KEY,
      defaultModel: 'listed-model',
      deployment: ' my-deployment ',
      endpointHost: ' My-Resource.OpenAI.Azure.com ',
      compatibleEndpointCode: 'local-llm',
    };
    expect(tenantProviderConfig.payload!({ ...values, kind: 'azure_openai' }, false)).toEqual(
      jasmine.objectContaining({
        kind: 'azure_openai',
        defaultModel: 'my-deployment',
        endpointHost: 'my-resource.openai.azure.com',
        compatibleEndpointCode: null,
      }),
    );
    expect(tenantProviderConfig.payload!({ ...values, kind: 'openai_compatible' }, false)).toEqual(
      jasmine.objectContaining({
        defaultModel: 'listed-model',
        endpointHost: null,
        compatibleEndpointCode: 'local-llm',
      }),
    );
    const openai = tenantProviderConfig.payload!({ ...values, kind: 'openai' }, false);
    expect(openai['endpointHost']).toBeNull();
    expect(openai['compatibleEndpointCode']).toBeNull();
    expect(Object.keys(openai)).not.toContain('deployment');
  });
  it('accepts only a bare Azure OpenAI resource host and a plain deployment name', () => {
    expect(AZURE_HOST_PATTERN.test(normalizeAzureHost(' My-Res.OpenAI.Azure.com '))).toBeTrue();
    for (const host of [
      'https://my-res.openai.azure.com',
      'my-res.openai.azure.com/',
      'my-res.openai.azure.com:443',
      'my-res.openai.azure.com.example.com',
      'a.openai.azure.com',
      '-res.openai.azure.com',
      'my.res.openai.azure.com',
      'my-res.azure.com',
      'user@my-res.openai.azure.com',
    ])
      expect(AZURE_HOST_PATTERN.test(normalizeAzureHost(host)))
        .withContext(host)
        .toBeFalse();
    expect(AZURE_DEPLOYMENT_PATTERN.test('prod.chat_v1-2')).toBeTrue();
    for (const name of ['', 'has space', 'a/b', 'x'.repeat(65)])
      expect(AZURE_DEPLOYMENT_PATTERN.test(name)).withContext(name).toBeFalse();
  });
});

describe('TenantAiProvidersPage', () => {
  let api: jasmine.SpyObj<ApiService>;
  let snack: jasmine.SpyObj<SnackbarService>;
  const endpoints = [
    { Code: 'local-llm', Name: 'Local LLM', Host: 'llm.example.com', SupportsTools: 1 },
  ];

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.callFake(((url: string) =>
      Promise.resolve(
        url === 'ai/compatible-endpoints'
          ? { data: { items: endpoints } }
          : url.endsWith('/models')
            ? { data: { items: [listed('stored-model')] } }
            : { data: { items: [], total: 0 } },
      )) as never);
    api.post.and.callFake(((url: string) =>
      Promise.resolve(
        url === 'ai/providers/models'
          ? { data: { items: [listed('listed-model')] } }
          : { data: {} },
      )) as never);
    api.put.and.resolveTo({ data: {} });
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: TenantAiProvidersPage, api, snackbar: snack }),
    ).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  async function open() {
    const fixture = TestBed.createComponent(TenantAiProvidersPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance };
  }
  const posts = (url: string) => api.post.calls.all().filter((call) => call.args[0] === url);
  const modelGets = () =>
    api.get.calls.all().filter((call) => String(call.args[0]).endsWith('/models'));

  it('creates an Azure provider with host and deployment and never lists models', async () => {
    const { page } = await open();
    page.startCreate();
    page.setFieldValue('name', 'Azure');
    page.setFieldValue('kind', 'azure_openai');
    page.setFieldValue('endpointHost', 'My-Resource.openai.azure.com');
    page.setFieldValue('deployment', 'prod-chat');
    page.setFieldValue('apiKey', KEY);
    await page.loadModels();
    await page.saveItem();

    expect(posts('ai/providers/models').length).toBe(0);
    expect(posts('ai/providers').length).toBe(1);
    const body = posts('ai/providers')[0].args[1] as Record<string, unknown>;
    expect(body).toEqual(
      jasmine.objectContaining({
        kind: 'azure_openai',
        endpointHost: 'my-resource.openai.azure.com',
        defaultModel: 'prod-chat',
        compatibleEndpointCode: null,
        apiKey: KEY,
      }),
    );
    expect(Object.keys(body)).not.toContain('deployment');
  });

  it('refuses a host with scheme or path and an invalid deployment', async () => {
    const { page } = await open();
    page.startCreate();
    page.setFieldValue('name', 'Azure');
    page.setFieldValue('kind', 'azure_openai');
    page.setFieldValue('endpointHost', 'https://my-resource.openai.azure.com/openai');
    page.setFieldValue('deployment', 'prod-chat');
    page.setFieldValue('apiKey', KEY);
    await page.saveItem();
    expect([...page.fieldErrors().keys()]).toEqual(['endpointHost']);

    page.setFieldValue('endpointHost', 'my-resource.openai.azure.com');
    page.setFieldValue('deployment', 'prod chat');
    await page.saveItem();
    expect([...page.fieldErrors().keys()]).toEqual(['deployment']);
    expect(posts('ai/providers').length).toBe(0);
  });

  it('offers the active catalog and lists models of the chosen endpoint with the typed key', async () => {
    const { page } = await open();
    page.startCreate();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.get).toHaveBeenCalledWith('ai/compatible-endpoints');
    expect(
      page.fieldOptions(
        tenantProviderConfig.fields.find((f) => f.key === 'compatibleEndpointCode')!,
      ),
    ).toEqual([option('local-llm', 'Local LLM', 'llm.example.com')]);

    page.setFieldValue('name', 'Compatible');
    page.setFieldValue('kind', 'openai_compatible');
    page.setFieldValue('apiKey', KEY);
    await page.loadModels();
    expect(posts('ai/providers/models').length).toBe(0);

    page.setFieldValue('compatibleEndpointCode', 'local-llm');
    await page.loadModels();
    expect(posts('ai/providers/models')[0].args[1]).toEqual({
      kind: 'openai_compatible',
      apiKey: KEY,
      compatibleEndpointCode: 'local-llm',
    });
    expect(
      page.fieldOptions(tenantProviderConfig.fields.find((f) => f.key === 'defaultModel')!),
    ).toEqual([option('listed-model')]);

    page.setFieldValue('defaultModel', 'listed-model');
    await page.saveItem();
    expect(posts('ai/providers')[0].args[1]).toEqual(
      jasmine.objectContaining({
        kind: 'openai_compatible',
        compatibleEndpointCode: 'local-llm',
        endpointHost: null,
        defaultModel: 'listed-model',
      }),
    );
  });

  it('keeps the stored key only while kind, host and endpoint are unchanged', async () => {
    const { page } = await open();
    const stored = {
      AiTenantProviderUUID: 'provider-1',
      Name: 'Compatible',
      Kind: 'openai_compatible',
      DefaultModel: 'stored-model',
      CompatibleEndpointCode: 'retired',
      CompatibleEndpointName: 'Retired endpoint',
      EndpointHost: null,
      Status: 1,
      MaxOutputTokens: 4000,
      TimeoutSeconds: 60,
      Revision: 3,
    };
    page.startEdit(stored);
    await Promise.resolve();
    await Promise.resolve();
    // The stored endpoint left the active list but stays selectable with its name.
    expect(
      page.fieldOptions(
        tenantProviderConfig.fields.find((f) => f.key === 'compatibleEndpointCode')!,
      )[0],
    ).toEqual(option('retired', 'Retired endpoint'));
    expect(modelGets().map((call) => call.args[0])).toEqual(['ai/providers/provider-1/models']);

    await page.saveItem();
    expect(api.put.calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({
        apiKey: null,
        compatibleEndpointCode: 'retired',
        expectedRevision: 3,
      }),
    );

    api.put.calls.reset();
    page.startEdit(stored);
    page.setFieldValue('compatibleEndpointCode', 'local-llm');
    await page.loadModels();
    expect(modelGets().length).toBe(2);
    await page.saveItem();
    expect([...page.fieldErrors().keys()]).toEqual(['apiKey']);
    expect(api.put).not.toHaveBeenCalled();
  });
});
