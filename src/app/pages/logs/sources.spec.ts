import {
  isAgentJournalSource,
  isLogsDeviceIpLiteral,
  logsSourceDeviceConfigErrorKey,
  logsSourceDeviceFollowUp,
} from './sources/sources';
import {
  logsPayload,
  logsSourceColumns,
  logsSourceTransportLabel,
  parseJournalUnits,
} from './logs-input';

describe('Logs source last-event columns', () => {
  it('defines read-only columns for both API fields', () => {
    expect(logsSourceColumns()).toEqual([
      jasmine.objectContaining({
        id: 'lastEventAt',
        field: 'LsrLastEventAt',
        kind: 'datetime',
        emptyValue: '—',
      }),
      jasmine.objectContaining({
        id: 'lastEventTransport',
        field: 'LsrLastEventTransport',
        kind: 'text',
      }),
    ]);
  });

  it('translates supported transports and uses an em dash for null or unsupported values', () => {
    const translate = (key: string) => key.split('.').at(-1)!.toUpperCase();
    expect(logsSourceTransportLabel(null, translate)).toBe('—');
    expect(logsSourceTransportLabel('udp', translate)).toBe('UDP');
    expect(logsSourceTransportLabel('tcp', translate)).toBe('TCP');
    expect(logsSourceTransportLabel('tls', translate)).toBe('TLS');
    expect(logsSourceTransportLabel('syslog_udp', translate)).toBe('—');
  });
});

describe('Logs source network device integration', () => {
  it('builds the revisioned device follow-up without adding the device to CRUD payloads', () => {
    expect(logsSourceDeviceFollowUp('source/1', 8, 'device-1')).toEqual({
      endpoint: 'logs/sources/source%2F1/device',
      body: { revision: 8, networkDeviceUUID: 'device-1' },
    });
    expect(logsSourceDeviceFollowUp('source-1', 9, null).body).toEqual({
      revision: 9,
      networkDeviceUUID: null,
    });
  });

  it('accepts only IP literals for management-address prefill', () => {
    expect(isLogsDeviceIpLiteral('192.0.2.10')).toBeTrue();
    expect(isLogsDeviceIpLiteral('2001:db8::10')).toBeTrue();
    expect(isLogsDeviceIpLiteral('router.example')).toBeFalse();
    expect(isLogsDeviceIpLiteral('999.0.2.10')).toBeFalse();
  });

  it('maps TLS device-config errors to translated messages', () => {
    expect(logsSourceDeviceConfigErrorKey({ error: { code: 'LOGS_TLS_NOT_READY' } })).toBe(
      'logs.deviceConfigTlsNotReady',
    );
    expect(logsSourceDeviceConfigErrorKey({ error: { code: 'LOGS_TLS_UNSUPPORTED_DEVICE' } })).toBe(
      'logs.deviceConfigTlsUnsupportedDevice',
    );
    expect(logsSourceDeviceConfigErrorKey({ error: { code: 'OTHER' } })).toBeNull();
  });
});

describe('Logs source journal mode', () => {
  it('recognizes the API kind and defaults missing kinds to syslog', () => {
    expect(isAgentJournalSource({ kind: 'agent_journal' })).toBeTrue();
    expect(isAgentJournalSource({ LsrKind: 'agent_journal' })).toBeTrue();
    expect(isAgentJournalSource({})).toBeFalse();
  });

  it('forces journal sources onto TLS and removes journal fields from syslog payloads', () => {
    expect(
      logsPayload(
        {
          kind: 'agent_journal',
          syslogUdp: 1,
          syslogTcp: 1,
          syslogTls: 0,
          journalMinPriority: '6',
          journalUnitsAllow: '["sshd.service", "nginx.service"]',
          journalUnitsDeny: '["debug.service"]',
          journalRateLimit: '200',
        },
        false,
      ),
    ).toEqual({
      kind: 'agent_journal',
      syslogUdp: 0,
      syslogTcp: 0,
      syslogTls: 1,
      journalMinPriority: 6,
      journalUnitsAllow: ['sshd.service', 'nginx.service'],
      journalUnitsDeny: ['debug.service'],
      journalRateLimit: 200,
    });
    expect(logsPayload({ kind: 'syslog', monitoringAgentUUID: 'agent-1' }, false)).toEqual({
      kind: 'syslog',
    });
  });

  it('round-trips API JSON text for journal unit filters into array payloads', () => {
    expect(parseJournalUnits('["systemd.service"]')).toEqual(['systemd.service']);
    expect(
      logsPayload(
        {
          kind: 'agent_journal',
          journalUnitsAllow: '["systemd.service"]',
          journalUnitsDeny: '["debug.service"]',
        },
        true,
      ),
    ).toEqual({
      kind: 'agent_journal',
      journalUnitsAllow: ['systemd.service'],
      journalUnitsDeny: ['debug.service'],
      syslogUdp: 0,
      syslogTcp: 0,
      syslogTls: 1,
    });
  });
});
