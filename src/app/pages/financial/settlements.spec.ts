import { settlementsCollection } from './settlements';

describe('settlementsCollection', () => {
  it('includes AccountName column, default-preselected accountUUID field, and payload mapping', () => {
    const config = settlementsCollection('receivable', 'FinReceivableUUID')({
      FinReceivableUUID: 'rec-1',
      OpenAmount: 200,
    });

    const accountCol = config.columns.find((c) => c.id === 'account');
    expect(accountCol).toBeDefined();
    expect(accountCol?.field).toBe('AccountName');

    const accountField = config.fields.find((f) => f.key === 'accountUUID');
    expect(accountField).toBeDefined();
    expect(accountField?.remoteLookup?.endpoint).toBe('financial/accounts?status=1');
    expect(accountField?.autoSelectWhen?.({ FacUUID: 'acc-1', FacIsDefault: 0 })).toBeFalse();
    expect(accountField?.autoSelectWhen?.({ FacUUID: 'acc-2', FacIsDefault: 1 })).toBeTrue();

    const payload = config.payload?.(
      {
        amount: 200,
        accountUUID: 'acc-2',
        payMethodUUID: 'pm-1',
        paidAt: '2026-12-10T10:00:00Z',
      },
      false,
    );
    expect(payload?.['accountUUID']).toBe('acc-2');
    expect(payload?.['direction']).toBe('receivable');
    expect(payload?.['titleUUID']).toBe('rec-1');
  });
});
