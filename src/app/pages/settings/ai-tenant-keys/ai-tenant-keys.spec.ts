import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { AiTenantKeysPage, normalizeFailingProviders } from './ai-tenant-keys';

describe('normalizeFailingProviders', () => {
  it('normalizes { data: { items } } PascalCase rows without exposing secret fields', () => {
    const rows = normalizeFailingProviders({
      data: {
        items: [
          {
            AiTenantProviderUUID: 'prov-1',
            TenantUUID: 'tenant-1',
            TenantName: 'Acme Corp',
            ProviderName: 'OpenAI Main',
            Kind: 'openai',
            ConsecutiveFailures: 4,
            LastHealthStatus: 'failed',
            LastHealthAt: '2026-12-07T08:00:00Z',
            LastHealthError: '401 invalid_api_key',
            ApiKeySealed: 'MUST_NOT_PASS_THROUGH',
          },
        ],
      },
    });

    expect(rows).toEqual([
      {
        id: 'prov-1',
        TenantUUID: 'tenant-1',
        TenantName: 'Acme Corp',
        ProviderName: 'OpenAI Main',
        Kind: 'openai',
        ConsecutiveFailures: 4,
        LastHealthStatus: 'failed',
        LastHealthAt: '2026-12-07T08:00:00Z',
        LastHealthError: '401 invalid_api_key',
      },
    ]);
    expect(Object.keys(rows[0])).not.toContain('ApiKeySealed');
  });

  it('normalizes array envelopes and camelCase field aliases', () => {
    const rows = normalizeFailingProviders({
      data: [
        {
          tenantUUID: 'tenant-2',
          tenantName: 'Beta Ltda',
          name: 'Anthropic Backup',
          providerKind: 'anthropic',
          failures: 3,
          lastHealthStatus: 'failed',
          lastHealthAt: null,
          lastHealthError: 'timeout',
        },
      ],
    });

    expect(rows).toEqual([
      {
        id: 'tenant-2:Anthropic Backup:0',
        TenantUUID: 'tenant-2',
        TenantName: 'Beta Ltda',
        ProviderName: 'Anthropic Backup',
        Kind: 'anthropic',
        ConsecutiveFailures: 3,
        LastHealthStatus: 'failed',
        LastHealthAt: null,
        LastHealthError: 'timeout',
      },
    ]);
  });
});

describe('AiTenantKeysPage', () => {
  async function settle() {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('loads failing tenant providers and refreshes both tables on reload', async () => {
    const api = {
      get: jasmine.createSpy('get').and.resolveTo({
        data: {
          items: [
            {
              AiTenantProviderUUID: 'prov-1',
              TenantUUID: 'tenant-1',
              TenantName: 'Acme Corp',
              ProviderName: 'OpenAI',
              Kind: 'openai',
              ConsecutiveFailures: 5,
              LastHealthStatus: 'failed',
              LastHealthAt: '2026-12-07T08:00:00Z',
              LastHealthError: 'quota exceeded',
            },
          ],
        },
      }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: ApiService, useValue: api }],
    });

    const page = TestBed.runInInjectionContext(() => new AiTenantKeysPage());
    await settle();

    expect(api.get).toHaveBeenCalledWith('system/ai/tenant-keys/failing', { timeout: 30000 });
    expect(page.failingRows().length).toBe(1);
    expect(page.failingRows()[0].ProviderName).toBe('OpenAI');
    expect(page.overviewTable().endpoint).toBe('system/ai/tenant-keys');
    expect(page.overviewTable().serverSidePagination).toBeTrue();

    const firstOverviewConfig = page.overviewTable();
    page.reload();
    await settle();

    expect(api.get).toHaveBeenCalledTimes(2);
    expect(page.overviewTable()).not.toBe(firstOverviewConfig);
  });
});
