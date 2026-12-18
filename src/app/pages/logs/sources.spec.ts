import {
  isLogsDeviceIpLiteral,
  logsSourceDeviceConfigErrorKey,
  logsSourceDeviceFollowUp,
} from './sources/sources';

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
    expect(
      logsSourceDeviceConfigErrorKey({ error: { code: 'LOGS_TLS_UNSUPPORTED_DEVICE' } }),
    ).toBe('logs.deviceConfigTlsUnsupportedDevice');
    expect(logsSourceDeviceConfigErrorKey({ error: { code: 'OTHER' } })).toBeNull();
  });
});
