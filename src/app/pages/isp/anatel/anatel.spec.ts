import { HttpErrorResponse } from '@angular/common/http';
import { anatelErrorKey } from './anatel';

describe('anatelErrorKey', () => {
  const http = (error: unknown) => new HttpErrorResponse({ status: 409, error });

  it('maps the API refusal codes of the Anatel report', async () => {
    expect(await anatelErrorKey(http({ code: 'ISP_ANATEL_ISSUER_CNPJ_MISSING' }))).toBe(
      'isp.anatel.errorIssuerCnpj',
    );
    expect(await anatelErrorKey(http({ code: 'ISP_ANATEL_ISSUER_GRANT_MISSING' }))).toBe(
      'isp.anatel.errorIssuerGrant',
    );
    expect(await anatelErrorKey(http({ code: 'ISP_ANATEL_MUNICIPALITY_MISSING' }))).toBe(
      'isp.anatel.errorMunicipality',
    );
    expect(await anatelErrorKey(http({ code: 'ISP_ACCOUNT_UNAVAILABLE' }))).toBe(
      'isp.anatel.errorAccount',
    );
  });

  it('reads the code from a blob error body (CSV export)', async () => {
    const blob = new Blob([JSON.stringify({ code: 'ISP_ANATEL_MUNICIPALITY_MISSING' })], {
      type: 'application/json',
    });
    expect(await anatelErrorKey(http(blob))).toBe('isp.anatel.errorMunicipality');
  });

  it('falls back to a generic message', async () => {
    expect(await anatelErrorKey(http({ code: 'OTHER' }))).toBe('isp.anatel.errorGeneric');
    expect(await anatelErrorKey(new Error('network'))).toBe('isp.anatel.errorGeneric');
    expect(await anatelErrorKey(http(new Blob(['not json'])))).toBe('isp.anatel.errorGeneric');
  });
});
