import {
  ASAAS_OWN_ACCOUNT,
  INTER_OWN_ACCOUNT,
  MNSCLOUD_PAY,
  paymentGatewayConfig,
} from './gateway-accounts-crud';

describe('paymentGatewayConfig payload billing fields', () => {
  const buildBaseValues = (provider: string, editing: boolean) => ({
    provider,
    name: 'Gateway Test',
    environment: 'sandbox',
    receiveMethods: 'BOLETO,PIX',
    autoCancelDays: 30,
    isDefault: 1,
    status: 1,
    ...(provider === ASAAS_OWN_ACCOUNT && !editing ? { apiKey: 'asaas-key' } : {}),
    ...(provider === INTER_OWN_ACCOUNT
      ? {
          accountNumber: '12345-6',
          ...(!editing
            ? {
                clientId: 'client-id',
                clientSecret: 'client-secret',
                certPem: 'cert-pem',
                keyPem: 'key-pem',
              }
            : {}),
        }
      : {}),
  });

  const providers = [
    { label: 'MNSCloud Pay', provider: MNSCLOUD_PAY },
    { label: 'Asaas own account', provider: ASAAS_OWN_ACCOUNT },
    { label: 'Inter (generic)', provider: INTER_OWN_ACCOUNT },
  ];

  for (const { label, provider } of providers) {
    for (const editing of [false, true]) {
      const mode = editing ? 'edit' : 'create';

      it(`sends numeric billing fields for ${label} on ${mode}`, () => {
        const result = paymentGatewayConfig.payload!(
          {
            ...buildBaseValues(provider, editing),
            finePercent: '2,5',
            interestPercentMonthly: 1.25,
            discountPercent: '5,0',
            discountDays: '10',
          },
          editing,
        );

        expect(result['finePercent']).toBe(2.5);
        expect(result['interestPercentMonthly']).toBe(1.25);
        expect(result['discountPercent']).toBe(5);
        expect(result['discountDays']).toBe(10);
      });

      it(`sends null for empty billing fields for ${label} on ${mode}`, () => {
        const result = paymentGatewayConfig.payload!(
          {
            ...buildBaseValues(provider, editing),
            finePercent: '',
            interestPercentMonthly: null,
            discountPercent: undefined,
            discountDays: '   ',
          },
          editing,
        );

        expect(result['finePercent']).toBeNull();
        expect(result['interestPercentMonthly']).toBeNull();
        expect(result['discountPercent']).toBeNull();
        expect(result['discountDays']).toBeNull();
      });
    }
  }

  it('preserves zero and never sends NaN for invalid inputs', () => {
    const result = paymentGatewayConfig.payload!(
      {
        ...buildBaseValues(MNSCLOUD_PAY, false),
        finePercent: 0,
        interestPercentMonthly: '0,0',
        discountPercent: 'not-a-number',
        discountDays: Number.NaN,
      },
      false,
    );

    expect(result['finePercent']).toBe(0);
    expect(result['interestPercentMonthly']).toBe(0);
    expect(result['discountPercent']).toBeNull();
    expect(result['discountDays']).toBeNull();
  });
});
