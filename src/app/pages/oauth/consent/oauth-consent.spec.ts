import { hasWriteScope } from './oauth-consent';

describe('OauthConsentPage helpers', () => {
  it('checks write permission only when scopes include mcp:write', () => {
    expect(hasWriteScope(['mcp:read'])).toBeFalse();
    expect(hasWriteScope([])).toBeFalse();
    expect(hasWriteScope(null)).toBeFalse();
    expect(hasWriteScope(['mcp:read', 'mcp:write'])).toBeTrue();
    expect(hasWriteScope(['mcp:hosting:write'])).toBeTrue();
  });
});
