import { mgmtVpnPriceFromCatalog } from './devices';

describe('management VPN catalog price', () => {
  it('chooses the monthly unit price over another billing mode', () => {
    expect(
      mgmtVpnPriceFromCatalog([
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MODULE_MONTHLY',
          BpcUnitCode: 'UNIT',
          BpcUnitPrice: 4.9,
          BpcCurrency: 'brl',
        } as never,
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MONTHLY',
          BpcUnitCode: 'UNIT',
          BpcUnitPrice: 9.9,
          BpcCurrency: 'brl',
        } as never,
      ]),
    ).toEqual({ amount: 9.9, currency: 'BRL' });
  });

  it('shows zero as a valid price', () => {
    expect(
      mgmtVpnPriceFromCatalog([
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MONTHLY',
          BpcUnitCode: 'UNIT',
          BpcUnitPrice: 0,
          BpcCurrency: 'BRL',
        } as never,
      ]),
    ).toEqual({ amount: 0, currency: 'BRL' });
  });

  it('returns null when there is no usable monthly unit row', () => {
    expect(
      mgmtVpnPriceFromCatalog([
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MODULE_MONTHLY',
          BpcUnitCode: 'UNIT',
          BpcUnitPrice: 12,
          BpcCurrency: 'BRL',
        } as never,
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MONTHLY',
          BpcUnitCode: 'PACK',
          BpcUnitPrice: 12,
          BpcCurrency: 'BRL',
        } as never,
        {
          BprCode: 'module.network.mgmt_tunnel',
          BpcBillingMode: 'MONTHLY',
          BpcUnitCode: 'UNIT',
          BpcUnitPrice: null,
          BpcCurrency: 'BRL',
        } as never,
      ]),
    ).toBeNull();
  });
});
