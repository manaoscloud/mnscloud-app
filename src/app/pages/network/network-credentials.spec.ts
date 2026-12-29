import {
  CREDENTIAL_VALUE_KEYS,
  credentialBusy,
  credentialSupportLevelKey,
  accessTestCredentialGate,
  credentialDisplayState,
  credentialFailureText,
  CREDENTIAL_COLUMNS,
  credentialErrorKey,
  credentialFields,
  credentialInitialValues,
  credentialPayload,
  credentialStateChip,
} from './network-credentials';

const form = (values: Record<string, unknown>) => ({ ...credentialInitialValues(), ...values });

describe('Network credentials', () => {
  it('creates a password credential with expectedVersion 0 and only its value field', () => {
    expect(
      credentialPayload(
        form({ kind: 'password', username: ' admin ', password: ' s3cret ' }),
        false,
      ),
    ).toEqual({
      kind: 'password',
      expectedVersion: 0,
      accessUUID: null,
      isPrimary: 0,
      notes: null,
      username: 'admin',
      password: ' s3cret ',
    });
  });

  it('generates SSH keys by default and imports only on request', () => {
    const generated = credentialPayload(form({ kind: 'ssh_key', username: 'ops' }), false);
    expect(generated['mode']).toBe('generate');
    expect('privateKey' in generated).toBeFalse();
    const imported = credentialPayload(
      form({ kind: 'ssh_key', username: 'ops', mode: 'import', privateKey: 'KEY' }),
      false,
    );
    expect(imported['mode']).toBe('import');
    expect(imported['privateKey']).toBe('KEY');
  });

  it('sends the chosen SSH key algorithm only when generating', () => {
    const base = { kind: 'ssh_key', username: 'ops' };
    expect(credentialPayload(form(base), false)['algorithm']).toBe('ed25519');
    expect(credentialPayload(form({ ...base, algorithm: 'ecdsa-p256' }), false)['algorithm']).toBe(
      'ecdsa-p256',
    );
    const imported = credentialPayload(
      form({ ...base, mode: 'import', privateKey: 'KEY', algorithm: 'ecdsa-p256' }),
      false,
    );
    expect('algorithm' in imported).toBeFalse();
  });

  it('hides the algorithm field for imported keys', () => {
    const field = credentialFields().find((item) => item.key === 'algorithm');
    const hidden = (values: Record<string, unknown>) =>
      field?.hiddenWhen?.({ values, editing: false } as never);
    expect(hidden({ kind: 'ssh_key', mode: 'generate' })).toBeFalse();
    expect(hidden({ kind: 'ssh_key', mode: 'import' })).toBeTrue();
  });

  it('never sends a username for kinds without one', () => {
    for (const kind of ['enable_password', 'snmp_v2c']) {
      const payload = credentialPayload(form({ kind, username: 'ignored', community: 'c' }), false);
      expect('username' in payload)
        .withContext(kind)
        .toBeFalse();
    }
  });

  it('sends SNMPv3 privacy only with a privacy protocol', () => {
    const base = {
      kind: 'snmp_v3',
      username: 'u',
      authProtocol: 'sha256',
      authPassword: '12345678',
    };
    const withoutPrivacy = credentialPayload(form({ ...base, privProtocol: '' }), false);
    expect('privProtocol' in withoutPrivacy).toBeFalse();
    expect('privPassword' in withoutPrivacy).toBeFalse();
    const withPrivacy = credentialPayload(
      form({ ...base, privProtocol: 'aes', privPassword: 'abcdefgh' }),
      false,
    );
    expect(withPrivacy['privProtocol']).toBe('aes');
    expect(withPrivacy['privPassword']).toBe('abcdefgh');
  });

  it('edits metadata without any value field or version', () => {
    const payload = credentialPayload(
      form({
        kind: 'password',
        username: 'admin',
        valueMode: 'keep',
        password: 'typed',
        revision: 7,
        vaultVersion: 2,
      }),
      true,
    );
    expect(payload['revision']).toBe('7');
    expect('kind' in payload).toBeFalse();
    expect('expectedVersion' in payload).toBeFalse();
    expect(CREDENTIAL_VALUE_KEYS.some((key) => key in payload)).toBeFalse();
  });

  it('replaces the value against the stored version', () => {
    const payload = credentialPayload(
      form({ kind: 'api_token', valueMode: 'replace', token: 'T', revision: '3', vaultVersion: 2 }),
      true,
    );
    expect(payload['expectedVersion']).toBe(2);
    expect(payload['token']).toBe('T');
    expect('kind' in payload).toBeFalse();
  });

  it('shows the operation state over the stored state', () => {
    expect(credentialDisplayState({ NwcState: 'stored', OperationState: 'success' })).toBe(
      'stored',
    );
    expect(credentialDisplayState({ NwcState: 'stored', OperationState: 'running' })).toBe(
      'processing',
    );
    expect(credentialDisplayState({ NwcState: 'stored', OperationState: 'failed' })).toBe('failed');
    expect(credentialDisplayState({ NwcState: 'deleting', OperationState: 'queued' })).toBe(
      'deleting',
    );
    expect(credentialStateChip({ NwcState: 'stored' })).toBe('chip-success');
    expect(credentialStateChip({ NwcState: 'pending', OperationState: 'failed' })).toBe(
      'chip-failed',
    );
    expect(credentialBusy({ NwcState: 'stored', OperationState: 'retry' })).toBeTrue();
    expect(credentialBusy({ NwcState: 'failed', OperationState: 'failed' })).toBeFalse();
  });

  it('maps API codes to messages, vault codes included', () => {
    const error = (code: string) => ({ error: { code } });
    expect(credentialErrorKey(error('REMOTE_ACCESS_VAULT_NOT_ENROLLED'))).toBe(
      'network.credentialError.vaultNotEnrolled',
    );
    expect(credentialErrorKey(error('VAULT_SEALED'))).toBe(
      'network.credentialError.vaultUnavailable',
    );
    expect(credentialErrorKey(error('NETWORK_REVISION_CONFLICT'))).toBe(
      'network.credentialError.revisionConflict',
    );
    expect(credentialErrorKey(error('VALIDATION_FAILED'))).toBeNull();
    expect(credentialErrorKey(null)).toBeNull();
  });
});

describe('credential support level', () => {
  it('reads public metadata, falls back for legacy rows and does not infer unknown privileges', () => {
    for (const level of ['n1', 'n2', 'n3']) {
      expect(credentialSupportLevelKey({ supportLevel: level })).toBe(
        `network.credentialSupportLevel.${level}`,
      );
    }
    expect(credentialSupportLevelKey({})).toBe('network.credentialSupportLevel.n3');
    expect(credentialSupportLevelKey({ NwcSupportLevel: 'n2' })).toBe(
      'network.credentialSupportLevel.n2',
    );
    expect(credentialSupportLevelKey({ supportLevel: 'future' })).toBe(
      'network.credentialSupportLevel.unknown',
    );
  });
  it('does not submit the read-only level in credential mutations', () => {
    expect(credentialPayload(form({ supportLevel: 'n1' }), false)['supportLevel']).toBeUndefined();
    expect(credentialPayload(form({ supportLevel: 'n1' }), true)['supportLevel']).toBeUndefined();
  });
});

describe('credential failure reason and access test gate', () => {
  const failed = {
    NwcState: 'stored',
    OperationState: 'failed',
    OperationErrorCode: 'VAULT_UNAVAILABLE',
  };

  it('shows the error code next to a failed state', () => {
    const translate = (key: string) =>
      key === 'network.credentialError.vaultUnavailable' ? 'Cofre indisponível' : key;
    expect(credentialFailureText(failed, translate)).toBe('Cofre indisponível (VAULT_UNAVAILABLE)');
    expect(credentialFailureText({ ...failed, OperationErrorCode: 'WEIRD_THING' }, translate)).toBe(
      'WEIRD_THING',
    );
    expect(
      credentialFailureText({ NwcState: 'stored', OperationState: 'success' }, translate),
    ).toBe('');
    const column = CREDENTIAL_COLUMNS.find((item) => item.id === 'state')!;
    expect(column.value!(failed, translate, undefined as never)).toContain('VAULT_UNAVAILABLE');
  });

  it('gates the access test on the vault write state', () => {
    expect(accessTestCredentialGate([{ NwcState: 'stored', OperationState: 'success' }])).toEqual({
      result: 'ok',
    });
    expect(accessTestCredentialGate([{ NwcState: 'pending' }])).toEqual({ result: 'pending' });
    expect(accessTestCredentialGate([{ NwcState: 'failed', OperationState: 'running' }])).toEqual({
      result: 'pending',
    });
    expect(
      accessTestCredentialGate([{ NwcState: 'failed', OperationErrorCode: 'VAULT_DOWN' }]),
    ).toEqual({ result: 'failed', code: 'VAULT_DOWN' });
    expect(accessTestCredentialGate([])).toEqual({ result: 'none' });
  });
});
