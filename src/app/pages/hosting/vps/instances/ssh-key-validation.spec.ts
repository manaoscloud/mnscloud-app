import { validSshPublicKeys } from './instances';

describe('VPS SSH key form check', () => {
  const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJ3UMbsWsxW6+2foBLDxpsZdk3+Kx4Lr4J/v3RuRUuD0';

  it('accepts OpenSSH keys one per line or comma-separated', () => {
    expect(validSshPublicKeys(key)).toBeTrue();
    expect(validSshPublicKeys(`${key} user@host\n\n${key} other`)).toBeTrue();
    expect(validSshPublicKeys(`${key} a, ${key} b`)).toBeTrue();
  });

  it('refuses formats Proxmox rejects', () => {
    expect(validSshPublicKeys('---- BEGIN SSH2 PUBLIC KEY ----')).toBeFalse();
    expect(validSshPublicKeys('-----BEGIN OPENSSH PRIVATE KEY-----')).toBeFalse();
    expect(validSshPublicKeys('PuTTY-User-Key-File-3: ssh-ed25519')).toBeFalse();
    expect(validSshPublicKeys(`${key.slice(0, 40)}\n${key.slice(40)}`)).toBeFalse();
  });
});
