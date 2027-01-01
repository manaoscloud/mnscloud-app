import {
  ASAAS_OWN_ACCOUNT,
  createPaymentGatewayConfig,
  INTER_OWN_ACCOUNT,
  isMnscloudPayRow,
  MNSCLOUD_PAY,
  paymentGatewayConfig,
  resolveTaxIdentityKind,
  TaxIdentityKind,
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
    { name: 'MNSCloud Pay', provider: MNSCLOUD_PAY },
    { name: 'Asaas own account', provider: ASAAS_OWN_ACCOUNT },
    { name: 'Inter (generic)', provider: INTER_OWN_ACCOUNT },
  ];

  for (const { name, provider } of providers) {
    for (const editing of [false, true]) {
      const mode = editing ? 'edit' : 'create';

      it(`sends numeric billing fields for ${name} on ${mode}`, () => {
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

      it(`sends null for empty billing fields for ${name} on ${mode}`, () => {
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

describe('paymentGatewayConfig PF/PJ conditional fields and row actions', () => {
  const mnsPayContext = {
    editing: false,
    values: { provider: MNSCLOUD_PAY },
  };

  it('classifies 14-digit CNPJ, 11-digit CPF, and missing tax documents', () => {
    expect(resolveTaxIdentityKind('12.345.678/0001-99')).toBe('cnpj');
    expect(resolveTaxIdentityKind('123.456.789-00')).toBe('cpf');
    expect(resolveTaxIdentityKind('')).toBe('missing');
    expect(resolveTaxIdentityKind(null)).toBe('missing');
  });

  it('shows and requires companyType and hides birthDate for CNPJ', () => {
    const config = createPaymentGatewayConfig({ getTaxIdentityKind: () => 'cnpj' });
    const companyType = config.fields.find((f) => f.key === 'companyType')!;
    const birthDate = config.fields.find((f) => f.key === 'birthDate')!;

    expect(companyType.hiddenWhen!(mnsPayContext)).toBe(false);
    expect(companyType.requiredWhen!(mnsPayContext)).toBe(true);
    expect(birthDate.hiddenWhen!(mnsPayContext)).toBe(true);
    expect(birthDate.requiredWhen!(mnsPayContext)).toBe(false);
    expect(config.formNotice!(mnsPayContext)).toBeNull();
  });

  it('shows and requires birthDate and hides companyType for CPF', () => {
    const config = createPaymentGatewayConfig({ getTaxIdentityKind: () => 'cpf' });
    const companyType = config.fields.find((f) => f.key === 'companyType')!;
    const birthDate = config.fields.find((f) => f.key === 'birthDate')!;

    expect(birthDate.hiddenWhen!(mnsPayContext)).toBe(false);
    expect(birthDate.requiredWhen!(mnsPayContext)).toBe(true);
    expect(companyType.hiddenWhen!(mnsPayContext)).toBe(true);
    expect(companyType.requiredWhen!(mnsPayContext)).toBe(false);
    expect(config.formNotice!(mnsPayContext)).toBeNull();
  });

  it('hides both fields and shows missing identity notice when identity is missing', () => {
    let kind: TaxIdentityKind = 'missing';
    const config = createPaymentGatewayConfig({ getTaxIdentityKind: () => kind });
    const companyType = config.fields.find((f) => f.key === 'companyType')!;
    const birthDate = config.fields.find((f) => f.key === 'birthDate')!;

    expect(companyType.hiddenWhen!(mnsPayContext)).toBe(true);
    expect(companyType.requiredWhen!(mnsPayContext)).toBe(false);
    expect(birthDate.hiddenWhen!(mnsPayContext)).toBe(true);
    expect(birthDate.requiredWhen!(mnsPayContext)).toBe(false);
    expect(config.formNotice!(mnsPayContext)).toEqual({
      tone: 'warning',
      icon: 'warning',
      message: 'Billing > Tax identity is not configured. Complete it before setting up MNSCloud Pay.',
    });
  });

  it('shows the Next steps row action only for mnscloud_pay rows', () => {
    const nextSteps = paymentGatewayConfig.rowActions!.find((a) => a.key === 'next-steps')!;
    expect(nextSteps).toBeDefined();
    expect(isMnscloudPayRow({ FgaProvider: MNSCLOUD_PAY })).toBe(true);
    expect(isMnscloudPayRow({ FgaProvider: ASAAS_OWN_ACCOUNT })).toBe(false);
    expect(isMnscloudPayRow({ FgaProvider: INTER_OWN_ACCOUNT })).toBe(false);
    expect(nextSteps.visible!({ FgaProvider: MNSCLOUD_PAY })).toBe(true);
    expect(nextSteps.visible!({ FgaProvider: ASAAS_OWN_ACCOUNT })).toBe(false);
  });
});
