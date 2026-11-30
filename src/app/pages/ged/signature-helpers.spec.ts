import {
  gedSignatureAnswerFailed,
  gedAccountSignaturePayload,
  gedSignatureCancellable,
  gedSignatureFetchable,
  gedSignatureLevelText,
  gedSignatureProviderPayload,
  gedSignatureSendPayload,
  gedSignatureSignersText,
  gedSignatureState,
  gedSignatureStateChipClass,
  gedSignerRowVisible,
  gedVersionSignable,
  gedVersionSignatureText,
} from './signature-helpers';

describe('GED signature helpers', () => {
  const t = (key: string) => `[${key}]`;

  it('normalizes the state, label and chip', () => {
    expect(gedSignatureState({ GsrState: 'SENT' })).toBe('sent');
    expect(gedSignatureState({})).toBe('draft');
    expect(gedSignatureStateChipClass({ GsrState: 'completed' })).toBe('chip-success');
    expect(gedSignatureStateChipClass({ GsrState: 'failed' })).toBe('chip-failed');
    expect(gedSignatureStateChipClass({ GsrState: 'cancelled' })).toBe('chip-skipped');
  });

  it('allows cancel on draft/sent and fetch only on signed', () => {
    expect(gedSignatureCancellable({ GsrState: 'draft' })).toBeTrue();
    expect(gedSignatureCancellable({ GsrState: 'sent' })).toBeTrue();
    expect(gedSignatureCancellable({ GsrState: 'signed' })).toBeFalse();
    expect(gedSignatureFetchable({ GsrState: 'signed' })).toBeTrue();
    expect(gedSignatureFetchable({ GsrState: 'completed' })).toBeFalse();
  });

  it('labels the level and the signed version badge', () => {
    expect(gedSignatureLevelText('qualified', t)).toBe('[ged.signature.level.qualified]');
    expect(gedSignatureLevelText(null, t)).toBe('');
    expect(gedVersionSignatureText({ RdvSignatureLevel: 'simple' }, t)).toBe(
      '[ged.signature.signedVersion.simple]',
    );
    expect(gedVersionSignatureText({}, t)).toBe('');
  });

  it('lists signer names', () => {
    expect(gedSignatureSignersText({ GsrSigners: [{ name: 'Ana' }, { name: ' Bia ' }, {}] })).toBe(
      'Ana, Bia',
    );
    expect(gedSignatureSignersText({})).toBe('');
  });

  it('signs only ready unsigned PDFs', () => {
    const base = { RdvState: 'ready', RdvMimeType: 'application/pdf' };
    expect(gedVersionSignable(base)).toBeTrue();
    expect(gedVersionSignable({ ...base, RdvSignatureLevel: 'simple' })).toBeFalse();
    expect(gedVersionSignable({ ...base, RdvMimeType: 'image/png' })).toBeFalse();
    expect(gedVersionSignable({ ...base, RdvState: 'pending' })).toBeFalse();
  });

  it('reveals the next signer row once the previous one is filled', () => {
    expect(gedSignerRowVisible({}, 1)).toBeTrue();
    expect(gedSignerRowVisible({}, 2)).toBeFalse();
    expect(gedSignerRowVisible({ signer1Name: 'Ana' }, 2)).toBeTrue();
    expect(gedSignerRowVisible({ signer1Name: 'Ana' }, 3)).toBeFalse();
  });

  it('builds the send body without empty rows or optionals', () => {
    expect(
      gedSignatureSendPayload({
        uuid: 'u1',
        signer1Name: ' Ana ',
        signer1Email: 'ana@example.com',
        signer2Name: '',
        signer2Email: '',
        signer3Name: 'Caio',
        signer3Email: 'caio@example.com',
        icp: 1,
        message: ' ',
        dueDate: '2026-12-31T00:00:00',
      }),
    ).toEqual({
      uuid: 'u1',
      signers: [
        { name: 'Ana', email: 'ana@example.com' },
        { name: 'Caio', email: 'caio@example.com' },
      ],
      icp: true,
      dueDate: '2026-12-31',
    });
  });

  it('builds the provider body and keeps empty secrets out', () => {
    expect(
      gedSignatureProviderPayload(
        {
          provider: 'clicksign',
          environment: 'sandbox',
          name: ' Principal ',
          apiKey: '',
          apiSecret: 'ignored',
          webhookSecret: 'wh',
          externalAccountId: 'ignored',
          status: 1,
          gedDefault: 1,
          revision: '3',
        },
        true,
      ),
    ).toEqual({
      provider: 'clicksign',
      environment: 'sandbox',
      name: 'Principal',
      isActive: true,
      gedDefault: true,
      webhookSecret: 'wh',
      revision: '3',
    });
    const d4 = gedSignatureProviderPayload(
      {
        provider: 'd4sign',
        environment: 'production',
        name: 'D4',
        apiKey: 'k',
        apiSecret: 's',
        externalAccountId: 'safe',
        status: 0,
      },
      false,
    );
    expect(d4).toEqual({
      provider: 'd4sign',
      environment: 'production',
      name: 'D4',
      isActive: false,
      gedDefault: false,
      apiKey: 'k',
      apiSecret: 's',
      externalAccountId: 'safe',
    });
  });

  it('sends a null binding for the tenant default', () => {
    expect(gedAccountSignaturePayload({ bindingUUID: '', revision: 2 })).toEqual({
      bindingUUID: null,
      revision: 2,
    });
    expect(gedAccountSignaturePayload({ bindingUUID: ' b1 ', revision: 2 })).toEqual({
      bindingUUID: 'b1',
      revision: 2,
    });
  });

  it('treats a failed or cancelled answer as an error', () => {
    expect(gedSignatureAnswerFailed({ data: { GsrState: 'failed' } })).toBeTrue();
    expect(gedSignatureAnswerFailed({ data: { GsrState: 'cancelled' } })).toBeTrue();
    expect(gedSignatureAnswerFailed({ data: { GsrState: 'sent' } })).toBeFalse();
    expect(gedSignatureAnswerFailed(null)).toBeFalse();
  });
});
