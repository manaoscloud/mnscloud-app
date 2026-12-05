import type { ApiService } from '../../../services/api.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { scopedApiTestBed } from '../../../services/api-scope-bed.spec';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from '../../../shared/crud/configurable-crud/quick-create';
import { injectIspAccountApi, ispAccountApi } from '../../../shared/isp/isp-account-context';

describe('Shared ISP account context', () => {
  const accountUUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  function route(path: string, selected = accountUUID) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              routeConfig: { path },
              queryParamMap: convertToParamMap({ accountUUID: selected }),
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

  it('keeps the internal account when the page has no selection', () => {
    route('isp/settings', '');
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
