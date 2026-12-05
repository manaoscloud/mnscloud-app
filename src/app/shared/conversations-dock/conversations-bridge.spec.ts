import {
  conversationsCommand,
  openInAppTarget,
  parseClientEvent,
  readConversationsMessage,
} from './conversations-bridge';

describe('conversations bridge', () => {
  const origin = 'https://app.example.test';
  const frame = {} as Window;
  const other = {} as Window;
  const message = (type: string, payload?: Record<string, unknown>, extra = {}) => ({
    channel: 'mnscloud-conversations',
    v: 1,
    type,
    payload,
    ...extra,
  });
  const read = (data: unknown, source: Window | null = frame, from = origin) =>
    readConversationsMessage({ origin: from, source, data } as MessageEvent, [frame], origin);

  it('builds versioned commands without secrets', () => {
    expect(conversationsCommand('a-1', 'focus')).toEqual({
      channel: 'mnscloud-conversations',
      v: 1,
      id: 'a-1',
      type: 'focus',
      payload: {},
    });
  });

  it('accepts a valid message from the allowed window and origin', () => {
    expect(read(message('minimize'))).toEqual({ type: 'minimize' });
    expect(read(message('call', { number: '+5511999990000' }))).toEqual({
      type: 'call',
      number: '+5511999990000',
    });
  });

  it('ignores other origins, sources, channels, versions and shapes', () => {
    expect(read(message('minimize'), frame, 'https://evil.test')).toBeNull();
    expect(read(message('minimize'), other)).toBeNull();
    expect(read(message('minimize'), null)).toBeNull();
    expect(read(message('minimize', undefined, { channel: 'mnscloud-phone' }))).toBeNull();
    expect(read(message('minimize', undefined, { v: 2 }))).toBeNull();
    expect(read(message('unknown'))).toBeNull();
    expect(read('minimize')).toBeNull();
    expect(read(null)).toBeNull();
  });

  it('validates payloads', () => {
    expect(parseClientEvent('call', { number: 'abc' })).toBeNull();
    expect(parseClientEvent('call', { number: '12' })).toBeNull();
    expect(parseClientEvent('call', { number: '123456789012345678901' })).toBeNull();
    expect(parseClientEvent('call', { number: '5511999990000' })).not.toBeNull();
    expect(parseClientEvent('open-in-app', { kind: 'order', uuid: 'x' })).toBeNull();
    expect(parseClientEvent('open-in-app', { kind: 'customer' })).toBeNull();
    expect(parseClientEvent('open-in-app', { kind: 'crm-lead', uuid: 'u1' })).toEqual({
      type: 'open-in-app',
      kind: 'crm-lead',
      uuid: 'u1',
    });
    const unread = (assignedUnread: unknown) =>
      parseClientEvent('unread', { assignedUnread, unassignedOpen: 3, assignedOpen: 4 });
    expect(unread(-1)).toBeNull();
    expect(unread('1')).toBeNull();
    expect(unread(2)).toEqual({
      type: 'unread',
      summary: { assignedUnread: 2, unassignedOpen: 3, assignedOpen: 4 },
    });
    expect(parseClientEvent('assignment', {})).toBeNull();
    expect(parseClientEvent('ready', { version: '1' })).toEqual({
      type: 'ready',
      version: '1',
      environmentUuid: null,
    });
    expect(parseClientEvent('ready', { version: '1', environmentUuid: 5 })).toBeNull();
  });

  it('maps records to App routes', () => {
    expect(openInAppTarget('crm-lead', 'L1')).toEqual({
      commands: ['/crm/relationships/leads', 'L1'],
    });
    expect(openInAppTarget('crm-contact', 'C1').commands).toEqual(['/crm/contacts']);
    expect(openInAppTarget('customer', 'K1').queryParams).toEqual({ search: 'K1' });
  });
});
