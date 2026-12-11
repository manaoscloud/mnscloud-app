import { ISP_ACCOUNTS_CONFIG } from './accounts';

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
