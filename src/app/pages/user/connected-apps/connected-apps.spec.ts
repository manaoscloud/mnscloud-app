import { formatGrantListValue, formatGrantOwner } from './connected-apps';

describe('UserConnectedAppsPage helpers', () => {
  it('formats array and string values for scope and modules', () => {
    expect(formatGrantListValue(['mcp:read', 'mcp:write'])).toBe('mcp:read, mcp:write');
    expect(formatGrantListValue('mcp:read')).toBe('mcp:read');
    expect(formatGrantListValue([])).toBe('-');
    expect(formatGrantListValue(null)).toBe('-');
  });

  it('formats grant owner name and e-mail', () => {
    expect(formatGrantOwner({ ownerName: 'Ana', ownerEmail: 'ana@example.com' })).toBe(
      'Ana · ana@example.com',
    );
    expect(formatGrantOwner({ ownerEmail: 'ana@example.com' })).toBe('ana@example.com');
    expect(formatGrantOwner({})).toBe('-');
  });
});
