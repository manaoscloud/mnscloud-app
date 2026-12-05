import { policyUrl } from './file-protection-policies';

describe('File protection policy URLs', () => {
  it('addresses the global policy and module overrides', () => {
    expect(policyUrl(null)).toBe('cyber-security/platform/file-protection/policies');
    expect(policyUrl('')).toBe('cyber-security/platform/file-protection/policies');
    expect(policyUrl('ged')).toBe('cyber-security/platform/file-protection/policies/ged');
  });
});
