import { DeviceConsoleSession, DeviceConsoleView, parseVerdict } from './device-console-session';

describe('parseVerdict', () => {
  const message = {
    id: 'command-1',
    line: '/system reboot',
    class: 'destructive',
    unknown: true,
    requires: 'double_confirm',
    step: 2,
    expiresInSeconds: 30,
  };

  it('parses a verdict without typed keys', () => {
    expect(parseVerdict(message)).toEqual({
      id: 'command-1',
      line: '/system reboot',
      typed: undefined,
      commandClass: 'destructive',
      unknown: true,
      requires: 'double_confirm',
      step: 2,
      expiresInSeconds: 30,
    });
  });

  it('preserves raw Tab, history and whitespace keys separately from the screen line', () => {
    for (const typed of ['/sys\treb\t', '\u001b[A', '  ']) {
      const verdict = parseVerdict({ ...message, typed });
      expect(verdict?.typed).toBe(typed);
      expect(verdict?.line).toBe(message.line);
    }
  });

  it('normalizes empty and non-string typed values to undefined', () => {
    for (const typed of ['', null, undefined, 42, false, {}, []]) {
      expect(parseVerdict({ ...message, typed })?.typed).toBeUndefined();
    }
  });

  it('still rejects a verdict without an id', () => {
    expect(parseVerdict({ ...message, id: '', typed: 'reboot' })).toBeNull();
  });
});

describe('DeviceConsoleSession blocked frames', () => {
  it('preserves typed keys and normalizes absent, empty or invalid values', () => {
    const view = jasmine.createSpyObj<DeviceConsoleView>('view', [
      'ready',
      'output',
      'state',
      'hostKey',
      'blocked',
      'resolved',
      'notice',
      'confirm',
    ]);
    const session = new DeviceConsoleSession(() => {}, view);
    for (const typed of ['/sys\treb\t', '\u001b[A', '  ', undefined, '', null, 42]) {
      session.receive(
        `3:${JSON.stringify({
          type: 'blocked',
          id: 'command-1',
          line: '/system reboot',
          typed,
          class: 'destructive',
          unknown: true,
          hint: 'Denied',
        })}`,
      );
      expect(view.blocked).toHaveBeenCalledWith({
        id: 'command-1',
        line: '/system reboot',
        typed: typeof typed === 'string' && typed ? typed : undefined,
        commandClass: 'destructive',
        unknown: true,
        hint: 'Denied',
      });
      view.blocked.calls.reset();
    }
    session.end();
  });
});
