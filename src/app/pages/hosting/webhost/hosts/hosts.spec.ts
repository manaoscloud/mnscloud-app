import { formatWebhostMoney, webhostBillingStateLabel } from './hosts';

describe('webhost billing presentation', () => {
  it('formats the selected plan monthly price', () => {
    expect(formatWebhostMoney(27.5, 'BRL')).toBe('R$ 27,50');
  });

  it('maps billing states to translated warning labels', () => {
    const translate = (key: string) => key;
    expect(webhostBillingStateLabel('SUSPEND_PENDING', translate)).toBe(
      'webhost.billing.suspended',
    );
    expect(webhostBillingStateLabel('SUSPENDED', translate)).toBe('webhost.billing.suspended');
    expect(webhostBillingStateLabel('UNSUSPEND_PENDING', translate)).toBe(
      'webhost.billing.reactivating',
    );
    expect(webhostBillingStateLabel('REMOVE_PENDING', translate)).toBe(
      'webhost.billing.removalPending',
    );
  });
});
