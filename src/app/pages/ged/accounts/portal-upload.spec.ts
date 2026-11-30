import {
  gedAccountPortalUploadOn,
  gedAccountPortalUploadPayload,
  gedAccountPortalUploadText,
  gedAccountPortalUploadValue,
} from './portal-upload';

describe('GED account portal upload', () => {
  it('reads an absent column as off', () => {
    expect(gedAccountPortalUploadOn({})).toBeFalse();
    expect(gedAccountPortalUploadOn({ GacPortalUploadEnabled: 1 })).toBeTrue();
    expect(gedAccountPortalUploadValue(undefined)).toBe(0);
    expect(gedAccountPortalUploadValue('1')).toBe(1);
  });

  it('translates the column text', () => {
    const t = (key: string) => `[${key}]`;
    expect(gedAccountPortalUploadText({ GacPortalUploadEnabled: 1 }, t)).toBe('[Yes]');
    expect(gedAccountPortalUploadText({}, t)).toBe('[No]');
  });

  it('builds the request body', () => {
    expect(
      gedAccountPortalUploadPayload({ revision: 4, enabled: 1, inboxDossierUUID: ' d1 ' }),
    ).toEqual({ revision: 4, enabled: true, inboxDossierUUID: 'd1' });
    expect(
      gedAccountPortalUploadPayload({ revision: 4, enabled: 0, inboxDossierUUID: 'd1' }),
    ).toEqual({ revision: 4, enabled: false, inboxDossierUUID: null });
  });
});
