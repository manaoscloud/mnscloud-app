import type { HttpClient } from '@angular/common/http';
import { ApiService } from './api.service';
import { ENV_STORAGE_KEY } from '../core/environment/environment-context';
import { requestHeader, scopedApiTestBed } from './api-scope-bed.spec';

describe('ISP account API client', () => {
  const accountA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const accountB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const header = requestHeader('X-Isp-Account-UUID');
  let bed: { api: ApiService; http: jasmine.SpyObj<HttpClient>; state: { generation: number } };
  beforeEach(() => (bed = scopedApiTestBed()));
  afterEach(() => localStorage.removeItem(ENV_STORAGE_KEY));

  it('isolates accounts, subscriber lookups and network links without leaking to other modules', async () => {
    const a = bed.api.withIspAccount(accountA);
    const b = bed.api.withIspAccount(accountB);
    for (const endpoint of [
      'isp/plans',
      'isp/settings',
      'isp/anatel/summary',
      'registry/customers?status=1',
      'network/sites/site/isp-link',
      'network/devices/device/isp-link',
      'isp/accounts',
      'isp/accounts/account/members',
      'registry/workspaces',
      'network/devices',
      'sale/products',
    ])
      await a.get(endpoint);
    await b.get('isp/subscriptions');
    await bed.api.get('isp/subscriptions');
    expect(bed.http.get.calls.all().map(header)).toEqual([
      accountA,
      accountA,
      accountA,
      accountA,
      accountA,
      accountA,
      null,
      null,
      null,
      null,
      null,
      accountB,
      null,
    ]);
  });

  it('scopes subscriber quick-create and separates mutation idempotency by account', async () => {
    await bed.api.withIspAccount(accountA).post('registry/customers', { name: 'Subscriber' });
    await bed.api.withIspAccount(accountB).post('registry/customers', { name: 'Subscriber' });
    const headers = bed.http.request.calls
      .all()
      .map((call) => (call.args[2] as { headers: { get(name: string): string | null } }).headers);
    expect(headers.map((value) => value.get('X-Isp-Account-UUID'))).toEqual([accountA, accountB]);
    expect(headers[0].get('Idempotency-Key')).not.toEqual(headers[1].get('Idempotency-Key'));
  });

  it('refuses captured clients after a session or environment change', async () => {
    const scoped = bed.api.withIspAccount(accountA);
    bed.state.generation++;
    await expectAsync(scoped.get('isp/plans')).toBeRejectedWithError('Session changed.');
    bed.state.generation--;
    localStorage.setItem(ENV_STORAGE_KEY, accountB);
    await expectAsync(scoped.get('isp/plans')).toBeRejectedWithError('Session changed.');
    expect(bed.http.get).not.toHaveBeenCalled();
    expect(() => bed.api.withIspAccount('invalid')).toThrowError('Invalid ISP account.');
  });
});
