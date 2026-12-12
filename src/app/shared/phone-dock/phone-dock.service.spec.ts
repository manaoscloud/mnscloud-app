import { callRecord } from './phone-dock.service';

describe('callRecord (screen pop target of a recorded call)', () => {
  it('prefers the customer, then the CRM contact, then the lead', () => {
    expect(
      callRecord({ RegCustomerRcuUUID: 'c', CrmContactCcoUUID: 'k', CrmLeadCleUUID: 'l' }),
    ).toEqual({ kind: 'customer', uuid: 'c' });
    expect(callRecord({ CrmContactCcoUUID: 'k', CrmLeadCleUUID: 'l' })).toEqual({
      kind: 'crm-contact',
      uuid: 'k',
    });
    expect(callRecord({ CrmLeadCleUUID: 'l' })).toEqual({ kind: 'crm-lead', uuid: 'l' });
  });

  it('is null without a linked record', () => {
    expect(callRecord({})).toBeNull();
    expect(callRecord({ RegCustomerRcuUUID: '', CrmContactCcoUUID: null })).toBeNull();
  });
});
