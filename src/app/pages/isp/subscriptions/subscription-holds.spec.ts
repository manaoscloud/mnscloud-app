import { formatTrustUnlockActor } from './subscription-holds';

describe('ISP trust-unlock actor formatting', () => {
  const translate = (key: string) =>
    key === 'isp.trustUnlock.customerPortal' ? 'Portal do cliente' : key;

  it('uses the customer portal label only when ItuActorUserUsrUUID is null', () => {
    expect(formatTrustUnlockActor({ ItuActorUserUsrUUID: null, ActorName: null }, translate)).toBe(
      'Portal do cliente',
    );
    expect(
      formatTrustUnlockActor({ ItuActorUserUsrUUID: null, ActorName: 'Ignored' }, translate),
    ).toBe('Portal do cliente');
  });

  it('uses ActorName when ItuActorUserUsrUUID is set and falls back to em-dash when empty', () => {
    expect(
      formatTrustUnlockActor({ ItuActorUserUsrUUID: 'user-1', ActorName: 'Maria' }, translate),
    ).toBe('Maria');
    expect(
      formatTrustUnlockActor({ ItuActorUserUsrUUID: 'user-1', ActorName: '' }, translate),
    ).toBe('—');
    expect(
      formatTrustUnlockActor({ ItuActorUserUsrUUID: 'user-1', ActorName: null }, translate),
    ).toBe('—');
    expect(formatTrustUnlockActor({}, translate)).toBe('—');
  });
});
