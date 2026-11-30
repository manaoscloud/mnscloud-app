import { formatProposalTargetCell } from './mcp-proposals';

describe('McpProposalsPage helpers', () => {
  it('formats proposal target label and HTTP route', () => {
    expect(
      formatProposalTargetCell({
        targetLabel: 'vps-01',
        method: 'post',
        path: '/hosting/vps/instances/1/power',
      }),
    ).toBe('vps-01 · POST /hosting/vps/instances/1/power');

    expect(
      formatProposalTargetCell({
        method: 'delete',
        path: '/hosting/vps/instances/1',
      }),
    ).toBe('DELETE /hosting/vps/instances/1');

    expect(formatProposalTargetCell({})).toBe('-');
  });
});
