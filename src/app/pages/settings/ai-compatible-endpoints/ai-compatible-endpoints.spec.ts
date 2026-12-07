import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  AiCompatibleEndpointsPage,
  aiCompatibleEndpointConfig,
  isCompatibleEndpointBaseUrl,
} from './ai-compatible-endpoints';

describe('compatible endpoint base URL rule', () => {
  it('accepts https URLs with a named host and an optional path', () => {
    for (const url of ['https://api.example.com', 'https://api.example.com/v1', 'https://a.b/x/y'])
      expect(isCompatibleEndpointBaseUrl(url)).withContext(url).toBeTrue();
  });

  it('refuses other schemes, IPs, localhost, ports, userinfo, queries and trailing slashes', () => {
    for (const url of [
      '',
      'http://api.example.com/v1',
      'https://api.example.com/v1/',
      'https://api.example.com/',
      'https://192.0.2.10/v1',
      'https://localhost/v1',
      'https://api.localhost/v1',
      'https://internal/v1',
      'https://api.example.com:8443/v1',
      'https://user@api.example.com/v1',
      'https://api.example.com/v1?key=1',
      'https://API.example.com/v1',
      'https://api..example.com/v1',
      'https://[2001:db8::1]/v1',
      `https://api.example.com/${'a'.repeat(250)}`,
    ])
      expect(isCompatibleEndpointBaseUrl(url)).withContext(url).toBeFalse();
  });
});

describe('AiCompatibleEndpointsPage', () => {
  let api: jasmine.SpyObj<ApiService>;
  let snack: jasmine.SpyObj<SnackbarService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    api.post.and.resolveTo({ data: {} });
    api.put.and.resolveTo({ data: {} });
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: AiCompatibleEndpointsPage, api, snackbar: snack }),
    ).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  async function open() {
    const fixture = TestBed.createComponent(AiCompatibleEndpointsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance };
  }

  it('is the master catalog CRUD with every contract field', () => {
    expect(aiCompatibleEndpointConfig.endpoint).toBe('system/ai/compatible-endpoints');
    expect(aiCompatibleEndpointConfig.uuidField).toBe('AiCompatibleEndpointUUID');
    expect(aiCompatibleEndpointConfig.fields.map((field) => field.payloadKey)).toEqual([
      'status',
      'code',
      'name',
      'baseUrl',
      'supportsJsonSchema',
      'supportsTools',
      'notes',
    ]);
    expect(aiCompatibleEndpointConfig.initialValues).toEqual(
      jasmine.objectContaining({ supportsJsonSchema: 1, supportsTools: 0, status: 1 }),
    );
  });

  it('creates an endpoint with a normalized body', async () => {
    const { page } = await open();
    page.startCreate();
    page.setFieldValue('code', ' Local-Llm ');
    page.setFieldValue('name', 'Local LLM');
    page.setFieldValue('baseUrl', 'https://llm.example.com/v1');
    page.setFieldValue('supportsTools', 1);
    await page.saveItem();

    expect(api.post.calls.mostRecent().args.slice(0, 2)).toEqual([
      'system/ai/compatible-endpoints',
      {
        status: 1,
        code: 'local-llm',
        name: 'Local LLM',
        baseUrl: 'https://llm.example.com/v1',
        supportsJsonSchema: 1,
        supportsTools: 1,
        notes: null,
      },
    ]);
  });

  it('refuses an invalid code or base URL before calling the API', async () => {
    const { page } = await open();
    page.startCreate();
    page.setFieldValue('code', 'x');
    page.setFieldValue('name', 'Local LLM');
    page.setFieldValue('baseUrl', 'https://llm.example.com/v1');
    await page.saveItem();
    expect([...page.fieldErrors().keys()]).toEqual(['code']);

    page.setFieldValue('code', 'local-llm');
    page.setFieldValue('baseUrl', 'https://192.0.2.10/v1');
    await page.saveItem();
    expect([...page.fieldErrors().keys()]).toEqual(['baseUrl']);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('sends the revision when editing', async () => {
    const { page } = await open();
    page.startEdit({
      AiCompatibleEndpointUUID: 'endpoint-1',
      Code: 'local-llm',
      Name: 'Local LLM',
      BaseUrl: 'https://llm.example.com/v1',
      SupportsJsonSchema: 0,
      SupportsTools: 1,
      Status: 1,
      Notes: 'note',
      Revision: 7,
    });
    await page.saveItem();

    const [url, body] = api.put.calls.mostRecent().args;
    expect(url).toBe('system/ai/compatible-endpoints/endpoint-1');
    expect(body).toEqual(
      jasmine.objectContaining({
        code: 'local-llm',
        supportsJsonSchema: 0,
        supportsTools: 1,
        notes: 'note',
        expectedRevision: 7,
      }),
    );
  });
});
