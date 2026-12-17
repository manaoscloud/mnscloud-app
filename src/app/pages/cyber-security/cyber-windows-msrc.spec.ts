import { coverageReasonKey, findingFixedVersionLabel, findingPackageLabel } from './cyber-security';

describe('Cyber Security Windows MSRC labels', () => {
  const t = (key: string) => key;

  it('maps msrc coverage reason to the MSRC i18n key', () => {
    expect(coverageReasonKey('msrc', 'partial')).toBe('cyberSecurity.inventory.coverageReasonMsrc');
  });

  it('formats windows-os as the Windows operating system package label', () => {
    expect(findingPackageLabel('windows-os', t)).toBe('cyberSecurity.vuln.windowsOsPackage');
    expect(findingPackageLabel('openssl', t)).toBe('openssl');
  });

  it('shows fixed build and KB advisory for windows-os findings', () => {
    expect(
      findingFixedVersionLabel({
        package: 'windows-os',
        fixedVersion: '10.0.20348.2849',
        remediation: { advisory: 'KB5046617' },
      }),
    ).toBe('10.0.20348.2849 (KB5046617)');
    expect(
      findingFixedVersionLabel({
        package: 'windows-os',
        fixedVersion: '10.0.20348.2849',
      }),
    ).toBe('10.0.20348.2849');
    expect(
      findingFixedVersionLabel({
        package: 'openssl',
        fixedVersion: '3.0.15',
        remediation: { advisory: 'DSA-5800-1' },
      }),
    ).toBe('3.0.15');
  });
});
