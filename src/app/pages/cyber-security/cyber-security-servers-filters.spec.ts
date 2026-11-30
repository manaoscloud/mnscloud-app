import { CONFIGS } from './cyber-security';

describe('Cyber Security server filters', () => {
  const config = CONFIGS.servers;
  const filters = config.listFilters ?? [];

  it('exposes the five server query filters in order with compact spans', () => {
    expect(config.endpoint).toBe('cyber-security/servers');
    expect(filters.map((filter) => filter.key)).toEqual([
      'protectionStatus',
      'health',
      'jobStatus',
      'connection',
      'profileUUID',
    ]);
    expect(filters.every((filter) => filter.span === 1)).toBeTrue();
    expect(filters.map((filter) => filter.label)).toEqual([
      'Protection',
      'Health',
      'Last job',
      'cyberSecurity.serverConnection',
      'Profile',
    ]);
  });

  it('offers the API enum values with translated labels', () => {
    const expected = [
      [
        ['none', 'cyberSecurity.serverFilter.unprotected'],
        ['pending', 'Pending'],
        ['protected', 'Protected'],
        ['partial', 'Partial'],
        ['error', 'Error'],
      ],
      [
        ['issue', 'cyberSecurity.serverFilter.issue'],
        ['ok', 'OK'],
      ],
      [
        ['none', 'cyberSecurity.serverFilter.noJob'],
        ['pending', 'Pending'],
        ['leased', 'Leased'],
        ['running', 'Running'],
        ['success', 'Success'],
        ['failed', 'Failed'],
        ['cancelled', 'Cancelled'],
      ],
      [
        ['online', 'Online'],
        ['offline', 'Offline'],
      ],
    ];
    expected.forEach((choices, index) => {
      expect(filters[index].type).toBe('select');
      expect(filters[index].translateOptions).toBeTrue();
      expect(filters[index].options).toEqual(
        choices.map(([value, label]) => ({ value, label })),
      );
    });
  });

  it('looks up profiles using the canonical UUID and name fields', () => {
    expect(filters[4].type).toBe('search-select');
    expect(filters[4].remoteLookup).toEqual({
      endpoint: 'cyber-security/profiles',
      uuidField: 'uuid',
      labelField: 'name',
    });
  });

  it('shows agent connection status immediately after the agent', () => {
    const agentIndex = config.columns.findIndex((column) => column.id === 'agent');
    expect(agentIndex).toBe(0);
    expect(config.columns[agentIndex + 1]).toEqual({
      id: 'connection',
      label: 'cyberSecurity.serverConnection',
      field: 'agentConnectionStatus',
      kind: 'status',
      chipClass: config.columns.find((column) => column.id === 'protection')!.chipClass,
    });
  });
});
