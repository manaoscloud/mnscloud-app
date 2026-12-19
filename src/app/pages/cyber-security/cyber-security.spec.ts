import { CONFIGS } from './cyber-security';

describe('Cyber Security servers row actions', () => {
  it('queues cyber.security.install with an empty payload and no collections key', () => {
    const installAction = CONFIGS.servers.rowActions?.find((action) => action.key === 'install');
    expect(installAction).toBeDefined();

    const request = installAction?.request;
    expect(request).toBeDefined();
    expect(request?.method).toBe('post');
    expect(request?.endpoint({ agentUUID: 'agent-1' })).toBe('cyber-security/servers/jobs');
    expect(request?.successMessage).toBe('Protection install job started.');
    expect(request?.confirm).toEqual({
      title: 'Install protection',
      message: 'Queue the CrowdSec protection install on this server?',
      confirmLabel: 'Install',
    });

    const body = request?.body?.({ agentUUID: 'agent-1' });
    expect(body).toEqual({
      agentUUID: 'agent-1',
      command: 'cyber.security.install',
      payload: {},
    });
    expect(Object.keys((body?.['payload'] as Record<string, unknown>) ?? {})).not.toContain(
      'collections',
    );
  });
});
