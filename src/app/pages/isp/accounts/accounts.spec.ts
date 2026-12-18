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
    const sources = Object.fromEntries(
      ISP_ACCOUNTS_CONFIG.fields.map((field) => [field.key, field.source]),
    );
    expect(sources['brandName']).toBe('IanBrandName');
    expect(sources['brandLogoUrl']).toBe('IanBrandLogoUrl');
    expect(sources['brandPrimaryColor']).toBe('IanBrandPrimaryColor');
    const payload = ISP_ACCOUNTS_CONFIG.payload!(
      {
        name: 'Provider',
        brandName: '  Acme ISP  ',
        brandLogoUrl: ' https://example.test/logo.svg ',
        brandPrimaryColor: '#a1b2c3',
      },
      false,
    ) as Record<string, unknown>;
    expect(payload['brandName']).toBe('Acme ISP');
    expect(payload['brandLogoUrl']).toBe('https://example.test/logo.svg');
    expect(payload['brandPrimaryColor']).toBe('#A1B2C3');
  });

  it('maps the portal contract template field and normalizes empty values to null', () => {
    const field = ISP_ACCOUNTS_CONFIG.fields.find((item) => item.key === 'contractTemplateUUID');
    expect(field?.source).toBe('ContractTemplateCttUUID');
    expect(field?.type).toBe('search-select');
    const emptyPayload = ISP_ACCOUNTS_CONFIG.payload!(
      { name: 'Provider', contractTemplateUUID: '  ' },
      false,
    ) as Record<string, unknown>;
    expect(emptyPayload['contractTemplateUUID']).toBeNull();
    const withTemplate = ISP_ACCOUNTS_CONFIG.payload!(
      { name: 'Provider', contractTemplateUUID: '11111111-1111-4111-8111-111111111111' },
      false,
    ) as Record<string, unknown>;
    expect(withTemplate['contractTemplateUUID']).toBe('11111111-1111-4111-8111-111111111111');
  });

  it('maps the subscriber notice channel field, filters active messaging channels, and normalizes empty values to null', () => {
    const field = ISP_ACCOUNTS_CONFIG.fields.find(
      (item) => item.key === 'noticeChannelConnectionUUID',
    );
    expect(field?.source).toBe('IanNoticeChannelConnectionChcUUID');
    expect(field?.type).toBe('search-select');
    expect(field?.placeholder).toBe('ispAccount.noticeChannelEmpty');
    expect(field?.remoteLookup?.endpoint).toBe('conversations/connections?status=1');
    expect(field?.remoteLookup?.uuidField).toBe('ChcUUID');
    expect(field?.remoteLookup?.labelField).toBe('ChcName');
    expect(field?.remoteLookup?.descriptionField).toBe('ChcKind');

    const accept = field?.remoteLookup?.accept;
    expect(accept?.({ ChcStatus: 1, ChcKind: 'webchat' })).toBe(true);
    expect(accept?.({ ChcStatus: 1, ChcKind: 'whatsapp-cloud' })).toBe(true);
    expect(accept?.({ ChcStatus: 1, ChcKind: 'telegram' })).toBe(true);
    expect(accept?.({ ChcStatus: 0, ChcKind: 'webchat' })).toBe(false);
    expect(accept?.({ ChcStatus: 1, ChcKind: 'email' })).toBe(false);
    expect(accept?.({ ChcStatus: 1, ChcKind: 'internal' })).toBe(false);

    expect(
      field?.fromRecord?.(undefined, {
        noticeChannelConnectionUUID: '22222222-2222-4222-8222-222222222222',
      }),
    ).toBe('22222222-2222-4222-8222-222222222222');
    expect(
      field?.remoteLookup?.selectedLabel?.({
        NoticeChannelConnectionName: 'Atendimento',
        NoticeChannelConnectionKind: 'whatsapp-cloud',
      }),
    ).toBe('Atendimento (whatsapp-cloud)');

    const emptyPayload = ISP_ACCOUNTS_CONFIG.payload!(
      { name: 'Provider', noticeChannelConnectionUUID: '  ' },
      false,
    ) as Record<string, unknown>;
    expect(emptyPayload['noticeChannelConnectionUUID']).toBeNull();
    const withChannel = ISP_ACCOUNTS_CONFIG.payload!(
      { name: 'Provider', noticeChannelConnectionUUID: '22222222-2222-4222-8222-222222222222' },
      true,
    ) as Record<string, unknown>;
    expect(withChannel['noticeChannelConnectionUUID']).toBe('22222222-2222-4222-8222-222222222222');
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

  const invalid: ReadonlyArray<readonly [string, string]> = [
    ['brandName', 'x'.repeat(121)],
    ['brandLogoUrl', 'http://example.test/logo.svg'],
    ['brandLogoUrl', 'https://example.test/logo.svg\nforged'],
    ['brandPrimaryColor', '#12345'],
    ['brandPrimaryColor', 'red'],
  ];
  for (const [field, value] of invalid) {
    it(`rejects invalid ${field} value ${JSON.stringify(value).slice(0, 20)}`, () => {
      expect(ispAccountBrandValidationError({ [field]: value })?.field).toBe(field as never);
    });
  }
});
