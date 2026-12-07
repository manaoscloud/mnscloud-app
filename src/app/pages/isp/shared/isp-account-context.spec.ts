import type { ApiService } from '../../../services/api.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { scopedApiTestBed } from '../../../services/api-scope-bed.spec';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from '../../../shared/crud/configurable-crud/quick-create';
import { injectIspAccountApi, ispAccountApi } from '../../../shared/isp/isp-account-context';

describe('Shared ISP account context', () => {
  const accountUUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  function route(path: string, query: Record<string, string> = { accountUUID }) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              routeConfig: { path },
              queryParamMap: convertToParamMap(query),
            },
          },
        },
      ],
    });
  }

  it('captures the same route account for operational CRUDs, reports and settings', () => {
    route('isp/plans');
    const { api } = scopedApiTestBed();
    for (const endpoint of [
      'plans',
      'subscriptions',
      'ipv4-pools',
      'ipv6-pools',
      'fixed-ipv4-addresses',
      'fixed-ipv6-addresses',
      'cgnat-profiles',
      'anatel',
      'legal-records',
      'settings',
    ]) {
      const scoped = TestBed.runInInjectionContext(() => injectIspAccountApi(`isp/${endpoint}`));
      expect(scoped.ispAccountUUID).toBe(accountUUID);
      expect(scoped).not.toBe(api);
    }
    expect(api.ispAccountUUID).toBeNull();
  });

  it('captures ispAccountUUID and workspaceUUID on Financial pages without colliding with Commerce accountUUID', () => {
    const workspaceUUID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    for (const page of [
      'financial/receivables',
      'financial/payment-charges',
      'financial/gateway-accounts',
      'financial/payables',
    ]) {
      TestBed.resetTestingModule();
      route(page, { ispAccountUUID: accountUUID, workspaceUUID });
      const { api } = scopedApiTestBed();
      const scoped = TestBed.runInInjectionContext(() => ispAccountApi(page));
      expect(scoped?.ispAccountUUID).toBe(accountUUID);
      expect(scoped?.registryWorkspaceUUID).toBe(workspaceUUID);
      expect(scoped).not.toBe(api);
    }
    TestBed.resetTestingModule();
    route('financial/receivables', { accountUUID });
    scopedApiTestBed();
    expect(TestBed.runInInjectionContext(() => ispAccountApi('financial/receivables'))).toBeNull();
  });

  it('keeps the internal account when the page has no selection', () => {
    route('isp/settings', { accountUUID: '' });
    const { api } = scopedApiTestBed();
    expect(TestBed.runInInjectionContext(() => injectIspAccountApi('isp/settings'))).toBe(api);
  });

  it('does not derive account authority from an unrelated route or administration endpoint', () => {
    route('network/devices');
    scopedApiTestBed();
    expect(TestBed.runInInjectionContext(() => ispAccountApi('isp/plans'))).toBeNull();
    expect(TestBed.runInInjectionContext(() => ispAccountApi('isp/accounts'))).toBeNull();
  });

  it('retains the opening dialog client instead of selecting the current route account', () => {
    const captured = { ispAccountUUID: 'captured-account' } as ApiService;
    route('isp/subscriptions');
    TestBed.configureTestingModule({
      providers: [{ provide: CONFIGURABLE_CRUD_QUICK_CREATE, useValue: { requestApi: captured } }],
    });
    expect(TestBed.runInInjectionContext(() => ispAccountApi('isp/plans'))).toBe(captured);
  });
});
