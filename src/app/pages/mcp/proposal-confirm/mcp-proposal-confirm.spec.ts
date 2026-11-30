import {
  extractRevealedSecretText,
  normalizeMcpProposal,
} from '../../../services/mcp/mcp.service';
import {
  formatProposalBodyEntries,
  formatProposalCountdown,
  mcpProposalLevelKey,
  mcpProposalStatusKey,
} from './mcp-proposal-confirm';

describe('McpProposalConfirmPage helpers', () => {
  it('maps proposal levels to their translation keys', () => {
    expect(mcpProposalLevelKey('write')).toBe('mcp.proposals.level.write');
    expect(mcpProposalLevelKey('sensitive')).toBe('mcp.proposals.level.sensitive');
    expect(mcpProposalLevelKey('secret')).toBe('mcp.proposals.level.secret');
  });

  it('maps proposal statuses to their translation keys', () => {
    expect(mcpProposalStatusKey('proposed')).toBe('mcp.proposals.status.proposed');
    expect(mcpProposalStatusKey('executed')).toBe('mcp.proposals.status.executed');
    expect(mcpProposalStatusKey('rejected')).toBe('mcp.proposals.status.rejected');
    expect(mcpProposalStatusKey('expired')).toBe('mcp.proposals.status.expired');
  });

  it('formats proposal body into readable key/value entries', () => {
    expect(
      formatProposalBodyEntries({
        action: 'reboot',
        force: false,
        tags: ['prod', 'edge'],
      }),
    ).toEqual([
      { key: 'action', value: 'reboot' },
      { key: 'force', value: 'false' },
      { key: 'tags', value: 'prod, edge' },
    ]);
    expect(formatProposalBodyEntries({})).toEqual([]);
    expect(formatProposalBodyEntries(null)).toEqual([]);
  });

  it('computes expiry countdown and detects expired proposals', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');
    const active = formatProposalCountdown('2026-11-30T10:04:05Z', now);
    expect(active).toEqual({
      expired: false,
      remainingSeconds: 245,
      text: '04:05',
    });

    const past = formatProposalCountdown('2026-11-30T09:59:59Z', now);
    expect(past).toEqual({
      expired: true,
      remainingSeconds: 0,
      text: '00:00',
    });
  });

  it('normalizes proposal payloads and extracts revealed secret values', () => {
    const proposal = normalizeMcpProposal({
      uuid: 'p-1',
      clientName: 'Claude',
      operation: 'hosting.vps.instances.power',
      level: 'sensitive',
      method: 'post',
      path: '/hosting/vps/instances/123/power',
      body: { action: 'reboot' },
      summary: 'Reiniciar instância VPS',
      targetLabel: 'vps-prod-01',
      status: 'proposed',
      expiresAt: '2026-11-30T10:05:00Z',
    });
    expect(proposal.level).toBe('sensitive');
    expect(proposal.method).toBe('POST');
    expect(proposal.targetLabel).toBe('vps-prod-01');

    expect(extractRevealedSecretText({ secretValue: 's3cr3t-token' })).toBe('s3cr3t-token');
    expect(extractRevealedSecretText('plain-secret')).toBe('plain-secret');
  });
});
