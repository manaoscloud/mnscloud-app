import { linkForm, WEBSITE_ORDER_STATUS_OPTIONS } from './orders';

describe('Website orders', () => {
  it('lists every order status the API returns', () => {
    expect(WEBSITE_ORDER_STATUS_OPTIONS.map((o) => o.value)).toEqual([
      'awaiting_approval',
      'awaiting_payment',
      'paid',
      'provisioning',
      'active',
      'failed',
      'cancelled',
      'expired',
    ]);
  });

  it('builds a VoipPabxAccount link form for pabx orders', () => {
    const cfg = linkForm({ orderUUID: 'ord-1' }, 'pabx');
    expect(cfg.initialValues['resourceType']).toBe('VoipPabxAccount');
    const resourceField = cfg.fields.find((f) => f.key === 'resourceUUID');
    expect(resourceField?.remoteLookup?.endpoint).toBe('voip/pabx/accounts');
    expect(resourceField?.remoteLookup?.uuidField).toBe('VpaUUID');
  });
});
