import { CRM_WORKSPACES_CONFIG } from './workspaces';

describe('CRM workspaces delete contract', () => {
  it('puts the optimistic revision in the DELETE query string', () => {
    const deleteEndpoint = CRM_WORKSPACES_CONFIG.deleteEndpoint;
    expect(typeof deleteEndpoint).toBe('function');
    expect(
      (deleteEndpoint as (row: Record<string, unknown>) => string)({
        CwsUUID: 'workspace-uuid',
        CwsRevision: 7,
      }),
    ).toBe('crm/workspaces/workspace-uuid?revision=7');
    expect(CRM_WORKSPACES_CONFIG.deletePayload).toBeUndefined();
  });
});
