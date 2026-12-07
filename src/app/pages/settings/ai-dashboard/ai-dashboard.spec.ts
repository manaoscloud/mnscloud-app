import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { TenantService } from '../../../services/tenant.service';
import {
  AiDashboardPage,
  type AiUsageSummary,
  formatTokens,
  formatUsd,
  normalizeBySourceRows,
  normalizeTipParams,
} from './ai-dashboard';

describe('AI dashboard formatting', () => {
  it('shows cents, and four digits for sub-cent costs', () => {
    expect(formatUsd(1.1)).toBe('US$ 1.10');
    expect(formatUsd(0.000977)).toBe('US$ 0.0010');
    expect(formatUsd(0)).toBe('US$ 0.00');
    expect(formatUsd(null)).toBe('—');
  });

  it('compacts token counts', () => {
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(4626)).toBe('4.6k');
    expect(formatTokens(3_400_000)).toBe('3.4M');
    expect(formatTokens(undefined)).toBe('—');
  });
});

describe('AI dashboard bySource and tip normalization', () => {
  it('normalizes both camelCase and PascalCase bySource rows', () => {
    const rows = normalizeBySourceRows([
      {
        feature: 'support.triage',
        keySource: 'tenant',
        calls: 42,
        errors: 1,
        fallbacks: 3,
        inputTokens: 12000,
        outputTokens: 3400,
        estimatedCostUsd: 0.45,
        distinctTenants: 4,
      },
      {
        Feature: 'crm.next_action',
        KeySource: 'platform',
        Calls: 100,
        Errors: 2,
        Fallbacks: 0,
        InputTokens: 50000,
        OutputTokens: 10000,
        EstimatedCostUsd: null,
        DistinctTenants: 9,
      },
    ]);
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual({
      id: 'support.triage:tenant:0',
      feature: 'support.triage',
      keySource: 'tenant',
      calls: 42,
      errors: 1,
      fallbacks: 3,
      inputTokens: 12000,
      outputTokens: 3400,
      estimatedCostUsd: 0.45,
      distinctTenants: 4,
    });
    expect(rows[1]).toEqual({
      id: 'crm.next_action:platform:1',
      feature: 'crm.next_action',
      keySource: 'platform',
      calls: 100,
      errors: 2,
      fallbacks: 0,
      inputTokens: 50000,
      outputTokens: 10000,
      estimatedCostUsd: null,
      distinctTenants: 9,
    });
  });

  it('normalizes params for AI_TIP_TENANT_KEYS_FAILING and AI_TIP_FALLBACK_HIGH', () => {
    expect(
      normalizeTipParams({
        code: 'AI_TIP_TENANT_KEYS_FAILING',
        severity: 'warning',
        feature: '',
        model: '',
        params: { count: 3 },
        savingUsd: null,
      }),
    ).toEqual(jasmine.objectContaining({ count: 3 }));

    expect(
      normalizeTipParams({
        code: 'AI_TIP_FALLBACK_HIGH',
        severity: 'warning',
        feature: '',
        model: '',
        params: { rate: 0.25, fallbackCalls: 10, total: 40 },
        savingUsd: null,
      }),
    ).toEqual(jasmine.objectContaining({ percent: 25, fallbacks: 10, calls: 40 }));
  });
});

describe('AiDashboardPage', () => {
  const summary: AiUsageSummary = {
    days: 30,
    priceCatalogDate: '2026-12-01',
    totals: {
      calls: 200,
      errors: 4,
      errorRate: 0.02,
      inputTokens: 100000,
      outputTokens: 20000,
      estimatedCostUsd: 2.5,
      costCoverage: 1,
      avgLatencyMs: 1200,
      cacheHitRate: 0.5,
      cacheSavingsUsd: 0.4,
      tenantKeyCalls: 80,
      fallbackCalls: 12,
      fallbackRate: 0.15,
    },
    groups: [],
    bySource: [
      {
        feature: 'support.triage',
        keySource: 'tenant',
        calls: 80,
        errors: 2,
        fallbacks: 12,
        inputTokens: 40000,
        outputTokens: 8000,
        estimatedCostUsd: 1.1,
        distinctTenants: 5,
      },
    ],
    tips: [
      {
        code: 'AI_TIP_TENANT_KEYS_FAILING',
        severity: 'warning',
        feature: '',
        model: '',
        params: { count: 2 },
        savingUsd: null,
      },
      {
        code: 'AI_TIP_FALLBACK_HIGH',
        severity: 'warning',
        feature: '',
        model: '',
        params: { percent: 15, fallbacks: 12, calls: 80 },
        savingUsd: null,
      },
    ],
  };

  async function settle() {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('exposes tenantKeyCalls, fallbackRate, bySource rows and BYOK tips', async () => {
    const api = {
      get: jasmine.createSpy('get').and.resolveTo({ data: summary }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { user: signal({ uuid: 'master-1' }) } },
        {
          provide: TenantService,
          useValue: { selectedTenant: signal({ EnvironmentUUID: 'master' }) },
        },
        {
          provide: TranslocoService,
          useValue: {
            translate: (key: string, params?: Record<string, unknown>) =>
              params ? `${key}:${JSON.stringify(params)}` : key,
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new AiDashboardPage());
    await settle();

    expect(api.get).toHaveBeenCalledWith('system/ai/usage/summary?days=30', { timeout: 30000 });
    const metrics = page.metrics();
    expect(metrics.find((m) => m.label === 'tenantAi.tenantKeyCalls')).toEqual({
      label: 'tenantAi.tenantKeyCalls',
      value: '80',
      hint: '40.0%',
    });
    expect(metrics.find((m) => m.label === 'tenantAi.fallbackRate')).toEqual({
      label: 'tenantAi.fallbackRate',
      value: '15.0%',
      hint: '12',
    });
    expect(page.bySourceRows().length).toBe(1);
    expect(page.bySourceRows()[0].fallbacks).toBe(12);

    const tips = page.improvements();
    expect(tips.length).toBe(2);
    expect(tips[0].name).toContain('aiTip.AI_TIP_TENANT_KEYS_FAILING');
    expect(tips[0].meta).toBe('');
    expect(tips[1].name).toContain('aiTip.AI_TIP_FALLBACK_HIGH');
    expect(tips[1].meta).toBe('');
  });
});
