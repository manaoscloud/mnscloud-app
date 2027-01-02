import {
  deskSettingsErrorCode,
  deskSettingsErrorStatus,
  isValidDeskTeamEmail,
  unwrapDeskSettings,
} from './desk-settings';

describe('support desk settings helpers', () => {
  it('validates optional team mailbox e-mail addresses', () => {
    expect(isValidDeskTeamEmail('')).toBeTrue();
    expect(isValidDeskTeamEmail('   ')).toBeTrue();
    expect(isValidDeskTeamEmail('suporte@provedor.com.br')).toBeTrue();
    expect(isValidDeskTeamEmail('invalid-email')).toBeFalse();
    expect(isValidDeskTeamEmail('missing-domain@')).toBeFalse();
  });

  it('unwraps direct and enveloped GET/PUT responses', () => {
    const payload = {
      notifyCustomerReceived: true,
      notifyCustomerReply: false,
      notifyCustomerStatus: true,
      notifyTeam: true,
      teamEmail: 'desk@example.com',
      portalShowAgent: false,
      revision: 3,
      updatedAt: '2026-12-31T12:00:00Z',
    };

    expect(unwrapDeskSettings(payload)).toEqual(payload);
    expect(unwrapDeskSettings({ data: payload })).toEqual(payload);
    expect(unwrapDeskSettings({ data: { item: payload } })).toEqual(payload);
    expect(
      unwrapDeskSettings({
        notifyCustomerReceived: true,
        notifyCustomerReply: true,
        notifyCustomerStatus: true,
        notifyTeam: true,
        teamEmail: null,
        revision: 1,
        updatedAt: null,
      })?.portalShowAgent,
    ).toBeTrue();
    expect(unwrapDeskSettings(null)).toBeNull();
  });

  it('extracts API error status and code for 409/400 handling', () => {
    const conflict = { status: 409, error: { code: 'SUPPORT_DESK_SETTING_CONFLICT' } };
    expect(deskSettingsErrorStatus(conflict)).toBe(409);
    expect(deskSettingsErrorCode(conflict)).toBe('SUPPORT_DESK_SETTING_CONFLICT');
    expect(deskSettingsErrorStatus({})).toBeNull();
    expect(deskSettingsErrorCode({})).toBe('');
  });
});
