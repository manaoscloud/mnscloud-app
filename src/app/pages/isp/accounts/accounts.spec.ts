import { ISP_ACCOUNTS_CONFIG, ispAccountBrandValidationError } from './accounts';

describe('ISP account contract status', () => {
  const column = ISP_ACCOUNTS_CONFIG.columns.find((item) => item.id === 'contractStatus')!;
  const translate = (key: string) => `translated:${key}`;

  for (const status of ['open', 'suspended', 'none']) {
    it(`renders the API contract status ${status} independently of account availability`, () => {
      for (const accountStatus of [0, 1]) {
        expect(
          column.value!(
            { contractStatus: status, IanStatus: accountStatus, IanPortalEnabled: 0 },
            translate,
            {},
          ),
        ).toBe(`translated:ispAccount.contractStatus.${status}`);
      }
    });
  }

  it('does not interpret missing or unknown values as no contract or an open contract', () => {
    for (const contractStatus of [undefined, null, '', 'unknown', 'OPEN', 1]) {
      expect(
        column.value!(
          { contractStatus, IanStatus: 1, IanPortalEnabled: 1, identityComplete: true },
          translate,
          {},
        ),
      ).toBe('—');
    }
  });

  it('keeps contract status read-only even when supplied in form values', () => {
    expect(ISP_ACCOUNTS_CONFIG.fields.some((field) => field.key === 'contractStatus')).toBe(false);
    for (const editing of [false, true]) {
      const payload = ISP_ACCOUNTS_CONFIG.payload!(
        { name: 'Provider', revision: '7', contractStatus: 'open' },
        editing,
      );
      expect(Object.prototype.hasOwnProperty.call(payload, 'contractStatus')).toBe(false);
    }
  });
});

describe('ISP account brand fields', () => {
  it('maps persisted brand fields and normalizes the write payload', () => {
    expect(ISP_ACCOUNTS_CONFIG.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'brandName', source: 'IanBrandName' }),
        expect.objectContaining({ key: 'brandLogoUrl', source: 'IanBrandLogoUrl' }),
        expect.objectContaining({ key: 'brandPrimaryColor', source: 'IanBrandPrimaryColor' }),
      ]),
    );
    expect(
      ISP_ACCOUNTS_CONFIG.payload!(
        {
          name: 'Provider',
          brandName: '  Acme ISP  ',
          brandLogoUrl: ' https://example.test/logo.svg ',
          brandPrimaryColor: '#a1b2c3',
        },
        false,
      ),
    ).toMatchObject({
      brandName: 'Acme ISP',
      brandLogoUrl: 'https://example.test/logo.svg',
      brandPrimaryColor: '#A1B2C3',
    });
  });

  it('accepts empty optional brand values and valid values', () => {
    expect(ispAccountBrandValidationError({})).toBeNull();
    expect(
      ispAccountBrandValidationError({
        brandName: 'Acme ISP',
        brandLogoUrl: 'https://example.test/logo.svg',
        brandPrimaryColor: '#a1b2c3',
      }),
    ).toBeNull();
  });

  it.each([
    ['brandName', 'x'.repeat(121)],
    ['brandLogoUrl', 'http://example.test/logo.svg'],
    ['brandLogoUrl', 'https://example.test/logo.svg\nforged'],
    ['brandPrimaryColor', '#12345'],
    ['brandPrimaryColor', 'red'],
  ] as const)('rejects invalid %s values', (field, value) => {
    expect(ispAccountBrandValidationError({ [field]: value })?.field).toBe(field);
  });
});
