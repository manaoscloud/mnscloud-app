import {
  cyberAlertDetails,
  cyberDecisionDetails,
  durationSeconds,
  formatDuration,
} from './cyber-record-details';

const formatDate = (value: unknown) => (value ? `D(${String(value)})` : '');

describe('Cyber Security record details', () => {
  it('reads CrowdSec durations', () => {
    expect(durationSeconds('3h16m24s')).toBe(11784);
    expect(durationSeconds('5.468294902s')).toBeCloseTo(5.468, 2);
    expect(durationSeconds('1s')).toBe(1);
    expect(durationSeconds('soon')).toBeNull();
    expect(formatDuration(11784)).toBe('3 h 16 min');
    expect(formatDuration(5.468)).toBe('5.5 s');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(93600)).toBe('1 d 2 h');
    expect(formatDuration(null)).toBe('');
  });

  it('turns an alert into source, detection and decisions', () => {
    const row = {
      uuid: '86B5EEB8ED1111F19279BC2411F7DD2D',
      id: '00000063',
      level: 'error',
      status: 'open',
      scenario: 'crowdsecurity/asterisk_bf',
      serviceSlug: 'asterisk',
      sourceIP: '198.51.100.52',
      message:
        "Ip 198.51.100.52 performed 'crowdsecurity/asterisk_bf' (6 events over 5.468294902s)",
      details: JSON.stringify({
        capacity: 5,
        leakspeed: '1s',
        decisions: [
          {
            duration: '3h16m24s',
            id: 15003,
            origin: 'crowdsec',
            scope: 'Ip',
            simulated: false,
            type: 'ban',
            value: '198.51.100.52',
          },
        ],
        source: { as_name: 'Example AS', as_number: '64500', cn: 'FR', range: '198.51.100.0/24' },
      }),
    };
    const view = cyberAlertDetails(row, formatDate);

    expect(view.headline).toBe('198.51.100.52');
    expect(view.status).toEqual({ label: 'Level', value: 'Error', tone: 'danger' });
    expect(view.badges?.[0]).toEqual({ label: 'Status', value: 'Open', tone: 'warning' });
    expect(view.summary?.params).toEqual({
      events: '6',
      window: '5.5 s',
      scenario: 'crowdsecurity/asterisk_bf',
      duration: '3 h 16 min',
    });
    const source = view.sections?.find((section) => section.title === 'Attack source');
    expect(source?.details?.map((detail) => detail.value)).toEqual([
      '198.51.100.52',
      '198.51.100.0/24',
      'FR',
      'Example AS · AS64500',
    ]);
    const decisions = view.sections?.find((section) => section.title === 'Applied decisions');
    expect(decisions?.table?.rows[0]).toEqual(
      jasmine.objectContaining({ action: 'Ban', duration: '3 h 16 min', simulated: 'No' }),
    );
    const raw = view.sections?.at(-1);
    expect(raw?.collapsed).toBeTrue();
    expect(raw?.code?.value).toBe(row);
  });

  it('keeps an alert without details readable', () => {
    const view = cyberAlertDetails(
      { level: 'info', status: 'resolved', message: 'Port scan' },
      formatDate,
    );
    expect(view.summary).toBeUndefined();
    expect(view.sections?.some((section) => section.title === 'Applied decisions')).toBeFalse();
  });

  it('turns an active decision into validity and placement', () => {
    const view = cyberDecisionDetails(
      {
        uuid: '900E5626ED0D11F19279BC2411F7DD2D',
        value: '203.0.113.93',
        scope: 'ip',
        action: 'ban',
        origin: 'crowdsec',
        scenario: 'crowdsecurity/freeswitch-user-enumeration',
        reason: 'CROWDSECURITY/FREESWITCH-USER-ENUMERATION',
        startedAt: '2026-11-30T22:29:20.000Z',
        expiresAt: '2026-12-01T02:29:24.000Z',
        status: 'active',
        serverHostname: 'pabx.example.internal',
        serverPublicIP: null,
      },
      formatDate,
      new Date('2026-11-30T23:00:00.000Z'),
    );

    expect(view.status).toEqual({ label: 'Action', value: 'Ban', tone: 'danger' });
    expect(view.summary).toEqual({
      key: 'Enforced on {{server}} until {{expires}} ({{remaining}} left).',
      params: {
        server: 'pabx.example.internal',
        expires: 'D(2026-12-01T02:29:24.000Z)',
        remaining: '3 h 29 min',
      },
    });
    const reason = view.sections?.find((section) => section.title === 'Reason');
    expect(reason?.details?.find((detail) => detail.label === 'Reason')?.value).toBe('');
  });

  it('describes an expired decision', () => {
    const view = cyberDecisionDetails(
      { value: '203.0.113.9', status: 'expired', expiresAt: '2026-11-01T00:00:00Z' },
      formatDate,
    );
    expect(view.summary?.key).toBe('No longer enforced since {{expires}}.');
  });
});
