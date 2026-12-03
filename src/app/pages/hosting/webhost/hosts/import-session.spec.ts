import { importPreviewPresentation } from './import-presentation';
import {
  importAvailable,
  isObservedHost,
  unlinkObservedHost,
  WebhostImportSession,
} from './import-session';
import type { ApiService } from '../../../../services/api.service';

describe('Webhost observation import contract', () => {
  const preview = () => ({
    data: {
      preview: {
        digest: 'digest',
        mapping: {
          name: 'Account',
          customerUUID: 'customer',
          planUUID: 'plan',
          hostingDnsRegisterUUID: 'register',
          username: 'account',
        },
        manifest: { schemaVersion: 1, inventory: {}, completeness: { emails: 'unsupported' } },
        warnings: ['Unknown package limits'],
      },
    },
  });
  it('fails closed for missing, denied, failed or non-observation capabilities', async () => {
    for (const data of [
      undefined,
      {},
      { enabled: true },
      { enabled: false, observationOnly: true },
    ]) {
      const get = jasmine.createSpy().and.resolveTo({ data });
      expect(await importAvailable({ get } as Pick<ApiService, 'get'>)).toBeFalse();
    }
    expect(
      await importAvailable({ get: jasmine.createSpy().and.rejectWith(new Error('403')) }),
    ).toBeFalse();
    const get = jasmine
      .createSpy()
      .and.resolveTo({ data: { enabled: true, observationOnly: true } });
    expect(await importAvailable({ get })).toBeTrue();
    expect(get).toHaveBeenCalledWith('hosting/webhost/imports/capabilities', { silent: true });
  });
  it('posts only the mapping and digest and reuses its key after an uncertain result', async () => {
    const post = jasmine.createSpy().and.rejectWith(new Error('network'));
    const session = new WebhostImportSession({ post }, () => 'tenant:session');
    const shown = session.accept(preview());
    shown.mapping.username = 'tampered';
    await expectAsync(session.confirm()).toBeRejected();
    post.and.resolveTo({ data: { item: {} } });
    await session.confirm();
    const first = post.calls.argsFor(0);
    expect(post.calls.argsFor(1)).toEqual(first);
    expect(first[0]).toBe('hosting/webhost/imports');
    expect(first[1]).toEqual({ ...preview().data.preview.mapping, digest: 'digest' });
    expect(first[2].idempotencyKey).toBeTruthy();
    session.accept(preview());
    await session.confirm();
    expect(post.calls.mostRecent().args[2].idempotencyKey).not.toBe(first[2].idempotencyKey);
  });
  it('rejects changed tenant or session and malformed previews without mutations', async () => {
    const post = jasmine.createSpy();
    let scope = 'tenantA:session1';
    const session = new WebhostImportSession({ post }, () => scope);
    expect(() => session.accept({ data: {} })).toThrow();
    session.accept(preview());
    scope = 'tenantB:session1';
    await expectAsync(session.confirm()).toBeRejected();
    scope = 'tenantA:session2';
    await expectAsync(session.confirm()).toBeRejected();
    expect(post).not.toHaveBeenCalled();
  });
  it('rejects a response completed after the session changes', async () => {
    let complete!: (value: unknown) => void;
    const post = jasmine.createSpy().and.returnValue(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    let scope = 'tenant:session1';
    const session = new WebhostImportSession({ post }, () => scope);
    session.accept(preview());
    const pending = session.confirm();
    scope = 'tenant:session2';
    complete({});
    await expectAsync(pending).toBeRejected();
  });
  it('renders only summary fields and preserves unknown inventory completeness', () => {
    const value = preview().data.preview;
    value.manifest = { ...value.manifest, inventory: { emails: [] } };
    const shown = importPreviewPresentation(value);
    const serialized = JSON.stringify(shown);
    expect(serialized).not.toContain('digest');
    expect(serialized).not.toContain('customerUUID');
    expect(serialized).not.toContain('schemaVersion');
    expect(
      shown.sections?.[1].table?.rows.find(
        (row) => row['resource'] === 'webhostImport.resource.emails',
      ),
    ).toEqual({
      resource: 'webhostImport.resource.emails',
      count: 0,
      completeness: 'webhostImport.status.unsupported',
    });
    expect(shown.sections?.[1].table?.rows[0]['count']).toBe('—');
  });
  it('translates known API warnings and hides unknown provider text', () => {
    const value = preview().data.preview;
    value.warnings = [
      'OBSERVATION_ONLY',
      'PACKAGE_QUOTA_PARITY_NOT_VERIFIED',
      'emails:incomplete',
      'zoneRecords:unsupported',
      'provider internal error',
    ];
    const details = importPreviewPresentation(value).sections?.[0].details;
    expect(details?.map((detail) => detail.value)).toEqual([
      'webhostImport.warningObservation',
      'webhostImport.warningQuota',
      'webhostImport.warningIncomplete',
      'webhostImport.warningUnsupported',
      'webhostImport.warningUnknown',
    ]);
    expect(details?.every((detail) => detail.translate)).toBeTrue();
    expect(JSON.stringify(details)).not.toContain('provider internal error');
  });
  it('recognizes canonical and normalized adopted projections without changing ordinary hosts', () => {
    expect(isObservedHost({ HwhOrigin: 'adopted' })).toBeTrue();
    expect(isObservedHost({ origin: 'adopted' })).toBeTrue();
    expect(isObservedHost({ observationOnly: true })).toBeTrue();
    expect(isObservedHost({ HwhOrigin: 'provisioned' })).toBeFalse();
    expect(isObservedHost({})).toBeFalse();
  });
  it('unlinks only adopted roots through the dedicated revision endpoint', async () => {
    const post = jasmine.createSpy().and.resolveTo({});
    const row = { HwhUUID: 'host', HwhOrigin: 'adopted', HwhRevision: 7 };
    await unlinkObservedHost({ post }, row);
    expect(post).toHaveBeenCalledOnceWith('hosting/webhost/imports/host/unlink', { revision: 7 });
    post.calls.reset();
    await expectAsync(
      unlinkObservedHost({ post }, { ...row, HwhOrigin: 'provisioned' }),
    ).toBeRejected();
    await expectAsync(
      unlinkObservedHost({ post }, { ...row, HwhRevision: undefined }),
    ).toBeRejected();
    expect(post).not.toHaveBeenCalled();
  });
});
