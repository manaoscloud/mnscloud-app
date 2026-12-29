import {
  RemoteEvent,
  RemoteEventFeed,
  SseParser,
  assistModeOf,
  eventData,
  initialDevice,
  lastSeq,
  mergeEvents,
  unwrap,
  credentialAboveEffectiveLevel,
  levelChangeReasonValid,
  levelChangeReasonText,
  levelChangeErrorKey,
  levelChangePayload,
  levelChangeRequiresReason,
  permittedRemoteLevels,
  reconnectRemoteChannels,
} from './remote-session';

const ev = (seq: number, kind = 'note'): RemoteEvent => ({ SreSeq: seq, SreKind: kind });
const sse = (seq: number) =>
  `id: ${seq}\nevent: session-event\ndata: ${JSON.stringify(ev(seq))}\n\n`;

function streamOf(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { status: 200 },
  );
}

describe('SseParser', () => {
  it('assembles events split across chunks and drops heartbeats', () => {
    const parser = new SseParser();
    const text = `: heartbeat\n\n${sse(1)}`;
    const first = parser.push(text.slice(0, 30));
    const second = parser.push(text.slice(30));
    const all = [...first, ...second];
    expect(all.length).toBe(1);
    expect(all[0].id).toBe('1');
    expect(all[0].event).toBe('session-event');
    expect(JSON.parse(all[0].data).SreSeq).toBe(1);
  });
});

describe('remote session helpers', () => {
  it('lists exactly the explicitly granted support levels', () => {
    expect(
      permittedRemoteLevels([
        'tenant.support.remote.level.n2',
        'tenant.network.devices.console',
      ]),
    ).toEqual(['n2']);
    expect(permittedRemoteLevels([])).toEqual([]);
  });

  it('detects a credential that exceeds the effective session level', () => {
    expect(credentialAboveEffectiveLevel('n1', 'n2')).toBeTrue();
    expect(credentialAboveEffectiveLevel('n2', 'n2')).toBeFalse();
    expect(credentialAboveEffectiveLevel(undefined, 'n3')).toBeFalse();
  });

  it('requires a trimmed level elevation reason between five and five hundred characters', () => {
    expect(levelChangeReasonValid(' four ')).toBeFalse();
    expect(levelChangeReasonValid('  valid reason  ')).toBeTrue();
    expect(levelChangeReasonValid('x'.repeat(501))).toBeFalse();
  });

  it('requires a reason only when the target level is higher', () => {
    expect(levelChangeRequiresReason('n1', 'n2')).toBeTrue();
    expect(levelChangeRequiresReason('n2', 'n1')).toBeFalse();
    expect(levelChangeRequiresReason('n2', 'n2')).toBeFalse();
  });

  it('builds the level update payload without sending an empty reason', () => {
    expect(levelChangePayload('n2', '  approved  ')).toEqual({
      level: 'n2',
      reason: 'approved',
    });
    expect(levelChangePayload('n1', '   ')).toEqual({ level: 'n1' });
  });

  it('maps level error codes to dedicated translated messages', () => {
    expect(levelChangeErrorKey('SUPPORT_REMOTE_LEVEL_REASON_REQUIRED')).toContain('reasonRequired');
    expect(levelChangeErrorKey('SUPPORT_REMOTE_LEVEL_FORBIDDEN')).toContain('forbidden');
    expect(levelChangeErrorKey('other')).toContain('failed');
  });

  it('reconnects every open channel', async () => {
    const calls: string[] = [];
    await reconnectRemoteChannels([
      { reconnect: async () => void calls.push('first') },
      { reconnect: async () => void calls.push('second') },
    ]);
    expect(calls).toEqual(['first', 'second']);
  });

  it('keeps a timeline reason as text, including HTML-looking content', () => {
    const reason = '<b>approved</b>';
    expect(levelChangeReasonText({ reason })).toBe(reason);
  });

  it('merges by sequence without duplicates', () => {
    const merged = mergeEvents([ev(1), ev(3)], [ev(2), ev(3)]);
    expect(merged.map((e) => e.SreSeq)).toEqual([1, 2, 3]);
    expect(lastSeq(merged)).toBe(3);
  });
  it('parses event data and unwraps the envelope', () => {
    expect(eventData({ ...ev(1), SreData: '{"to":"x"}' })).toEqual({ to: 'x' });
    expect(eventData({ ...ev(1), SreData: 'nope' })).toEqual({});
    expect(eventData({ ...ev(1), SreData: { from: 'a', to: 'b' } })).toEqual({
      from: 'a',
      to: 'b',
    });
    expect(eventData({ ...ev(1), SreData: null })).toEqual({});
    expect(unwrap<{ a: number }>({ data: { a: 1 } })).toEqual({ a: 1 });
    expect(unwrap<{ a: number }>({ a: 2 })).toEqual({ a: 2 });
  });
});

describe('RemoteEventFeed', () => {
  it('delivers streamed events once, in order, and resumes after the last sequence', async () => {
    const got: number[] = [];
    const opened: number[] = [];
    const feed = new RemoteEventFeed({
      after: 1,
      openStream: async (after) => {
        opened.push(after);
        return streamOf([sse(1), sse(2), sse(2), sse(3)]);
      },
      poll: async () => [],
      onEvents: (events) => got.push(...events.map((e) => Number(e.SreSeq))),
      retryMs: 5,
    });
    feed.start();
    await new Promise((resolve) => setTimeout(resolve, 60));
    feed.stop();
    expect(got).toEqual([2, 3]);
    expect(opened[0]).toBe(1);
  });

  it('falls back to polling when the stream keeps failing', async () => {
    const got: number[] = [];
    const modes: string[] = [];
    const feed = new RemoteEventFeed({
      after: 0,
      openStream: async () => new Response('', { status: 503 }),
      poll: async (after) => (after < 2 ? [ev(1), ev(2)] : []),
      onEvents: (events) => got.push(...events.map((e) => Number(e.SreSeq))),
      onMode: (mode) => modes.push(mode),
      retryMs: 1,
      pollMs: 5,
      streamRetryAfterPollsMs: 40,
    });
    feed.start();
    await new Promise((resolve) => setTimeout(resolve, 120));
    feed.stop();
    expect(modes).toContain('polling');
    expect(got).toEqual([1, 2]);
  });

  it('stops and reports a session that is gone (404) instead of polling forever', async () => {
    let gone = 0;
    let polls = 0;
    const feed = new RemoteEventFeed({
      after: 0,
      openStream: async () => new Response('', { status: 404 }),
      poll: async () => {
        polls += 1;
        return [];
      },
      onEvents: () => undefined,
      onGone: () => (gone += 1),
      retryMs: 1,
    });
    feed.start();
    await new Promise((resolve) => setTimeout(resolve, 50));
    feed.stop();
    expect(gone).toBe(1);
    expect(polls).toBe(0);
  });

  it('reconnects when the stream goes silent past the watchdog', async () => {
    let opens = 0;
    const feed = new RemoteEventFeed({
      after: 0,
      openStream: async (_after, signal) => {
        opens += 1;
        return new Response(
          new ReadableStream({
            start(controller) {
              signal.addEventListener('abort', () => controller.error(new Error('aborted')));
            },
          }),
          { status: 200 },
        );
      },
      poll: async () => [],
      onEvents: () => undefined,
      watchdogMs: 10,
      retryMs: 1,
    });
    feed.start();
    await new Promise((resolve) => setTimeout(resolve, 120));
    feed.stop();
    expect(opens).toBeGreaterThan(1);
  });
});

describe('assistModeOf', () => {
  it('reads the assistant mode switch recorded as a state event', () => {
    const switched: RemoteEvent = {
      SreSeq: 7,
      SreKind: 'state',
      SreData: JSON.stringify({ mode: 'copilot', from: 'manual' }),
    };
    expect(assistModeOf(switched)).toBe('copilot');
  });

  it('ignores session state changes and other events', () => {
    const state: RemoteEvent = {
      SreSeq: 8,
      SreKind: 'state',
      SreData: { from: 'open', to: 'waiting_customer' },
    };
    expect(assistModeOf(state)).toBe('');
    expect(assistModeOf({ SreSeq: 9, SreKind: 'note', SreData: { mode: 'copilot' } })).toBe('');
  });
});

describe('initialDevice', () => {
  it('reopens the device remembered in this browser', () => {
    expect(initialDevice(['a', 'b'], 'b', true)).toBe('b');
  });

  it('falls back to the first device when none is remembered or it left the session', () => {
    expect(initialDevice(['a', 'b'], undefined, true)).toBe('a');
    expect(initialDevice(['a', 'b'], 'gone', true)).toBe('a');
  });

  it('never auto-opens for a supervisor, a closed session or no devices', () => {
    expect(initialDevice(['a'], 'a', false)).toBe('');
    expect(initialDevice([], 'a', true)).toBe('');
  });
});
