import {
  clampTextScale,
  pinchScale,
  ctrlSequence,
  phoneTabDefault,
  unseenAssistCount,
} from './remote-console-ux';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { AssistEntry, groupExecEntries } from './remote-assistant';
import { SupportRemoteAssistantComponent } from './remote-assistant-panel';
import { REMOTE_CONTEXT, remoteContext } from './remote-context';
import {
  ASSISTANT_HEIGHT,
  ASSISTANT_WIDTH,
  assistActivityMark,
  clampNumber,
} from './remote-console';
import { REATTACH_CODES, REATTACH_DELAYS_MS } from './remote-terminal';
import { deviceConsoleCloseMessage } from '../../network/devices/device-console-session';
import { RemoteEvent } from './remote-session';

const exec = (seq: number, status: string): AssistEntry => ({
  type: 'exec',
  seq,
  date: '',
  device: 'bras1',
  status,
  error: '',
  commands: [],
  omitted: 0,
});
const reply = (seq: number): AssistEntry => ({ type: 'reply', seq, date: '', text: 'ok' });

describe('remote console: assistant chat rows', () => {
  it('collapses consecutive device queries into one group with a count per status', () => {
    const items = groupExecEntries([
      reply(1),
      exec(2, 'ok'),
      exec(3, 'blocked'),
      exec(4, 'ok'),
      exec(5, 'weird'),
      reply(6),
      exec(7, 'ok'),
    ]);
    expect(items.map((i) => i.type)).toEqual(['reply', 'execs', 'reply', 'exec']);
    const group = items[1];
    expect(group.type === 'execs' && group.seq).toBe(2);
    expect(group.type === 'execs' && group.items.length).toBe(4);
    expect(group.type === 'execs' && group.counts).toEqual([
      { status: 'ok', total: 2 },
      { status: 'blocked', total: 1 },
      { status: 'failed', total: 1 },
    ]);
  });
});

describe('remote console: assistant size and terminal activity', () => {
  it('clamps saved sizes and falls back to the default', () => {
    const { min, max } = ASSISTANT_WIDTH;
    expect(clampNumber(9999, min, max, 400)).toBe(720);
    expect(clampNumber(10, min, max, 400)).toBe(300);
    expect(clampNumber('abc', min, max, 400)).toBe(400);
    expect(clampNumber(undefined, ASSISTANT_HEIGHT.min, ASSISTANT_HEIGHT.max, 70)).toBe(70);
  });

  it('marks the newest assistant event only', () => {
    const events = [
      { SreKind: 'note', SreSeq: 9 },
      { SreKind: 'ai_request', SreSeq: 3 },
      { SreKind: 'ai_exec', SreSeq: 5 },
      { SreKind: 'connection_closed', SreSeq: 12 },
    ];
    expect(assistActivityMark(events)).toBe(5);
    expect(assistActivityMark([])).toBe(0);
  });

  it('reattaches by itself for a dropped socket or device, never for a deliberate close', () => {
    for (const code of [1006, 4500, 4504]) expect(REATTACH_CODES.has(code)).toBeTrue();
    for (const code of [1000, 4401, 4403, 4408, 4409, 4410, 4413]) {
      expect(REATTACH_CODES.has(code)).toBeFalse();
    }
    expect(REATTACH_DELAYS_MS.length).toBe(5);
    expect(deviceConsoleCloseMessage(4504)).toBe('network.console.close4504');
  });
});

describe('remote console: assistant panel layout', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        SupportRemoteAssistantComponent,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: REMOTE_CONTEXT, useValue: remoteContext(false) },
      ],
    });
  });

  it('keeps every chat row apart and scrolls the history inside a short panel', async () => {
    const events: RemoteEvent[] = [];
    let seq = 0;
    for (let round = 0; round < 6; round++) {
      events.push({ SreSeq: ++seq, SreKind: 'ai_request', SreText: 'Who uses 192.0.2.57?' });
      for (let q = 0; q < 3; q++) {
        events.push({
          SreSeq: ++seq,
          SreKind: 'ai_exec',
          SreData: {
            status: q === 1 ? 'blocked' : 'ok',
            commands: [{ command: '/ip route print' }],
          },
        });
      }
      events.push({
        SreSeq: ++seq,
        SreKind: 'ai_reply',
        SreText: 'Paragraph one.\n\n1. First step\n2. Second step\n\n**Next hop**: 192.0.2.41',
      });
    }
    const fixture = TestBed.createComponent(SupportRemoteAssistantComponent);
    const host = fixture.nativeElement as HTMLElement;
    host.style.display = 'flex';
    host.style.height = '420px';
    host.style.width = '340px';
    document.body.appendChild(host);
    fixture.componentRef.setInput('sessionUUID', 's1');
    fixture.componentRef.setInput('events', events);
    await fixture.whenStable();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

    const scroll = host.querySelector('.scroll') as HTMLElement;
    const rows = [...host.querySelectorAll('.chat > *')] as HTMLElement[];
    expect(rows.length).toBe(18); // 6 × (question, query group, reply)
    expect(host.querySelectorAll('.chat > details.card').length).toBe(6);
    for (let i = 1; i < rows.length; i++) {
      const previous = rows[i - 1].getBoundingClientRect();
      const current = rows[i].getBoundingClientRect();
      expect(current.top).toBeGreaterThanOrEqual(previous.bottom - 0.5);
    }
    expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight);
    // Follows the newest entry, and the user can scroll back up.
    expect(scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight).toBeLessThan(2);
    scroll.scrollTop = 0;
    expect(scroll.scrollTop).toBe(0);
    host.remove();
  });
});

describe('remote console: phone controls', () => {
  it('clamps and rounds the shared text scale', () => {
    expect(clampTextScale(NaN)).toBe(100);
    expect(clampTextScale(undefined)).toBe(100);
    expect(clampTextScale(84)).toBe(85);
    expect(clampTextScale(151)).toBe(150);
    expect(clampTextScale(112)).toBe(110);
    expect(clampTextScale('118')).toBe(120);
  });
  it('scales a pinch from its original distance and handles invalid distances', () => {
    expect(pinchScale(100, 100, 125)).toBe(125);
    expect(pinchScale(100, 100, 500)).toBe(150);
    expect(pinchScale(100, 100, 10)).toBe(85);
    expect(pinchScale(110, 0, 100)).toBe(110);
    expect(pinchScale(110, 100, NaN)).toBe(110);
  });
  it('maps printable control combinations without changing special sequences', () => {
    expect(ctrlSequence('c')).toBe('\x03');
    expect(ctrlSequence('C')).toBe('\x03');
    expect(ctrlSequence('[')).toBe('\x1b');
    expect(ctrlSequence('?')).toBeNull();
    expect(ctrlSequence('ArrowUp')).toBeNull();
    expect(ctrlSequence('')).toBeNull();
  });
  it('restores a valid phone tab before falling back to the assistant preference', () => {
    for (const phoneTab of ['session', 'terminal', 'assistant'] as const) {
      expect(phoneTabDefault({ phoneTab, assistant: true })).toBe(phoneTab);
    }
    expect(phoneTabDefault({ phoneTab: 'invalid', assistant: true })).toBe('assistant');
    expect(phoneTabDefault({})).toBe('terminal');
    expect(phoneTabDefault({ assistant: false })).toBe('terminal');
  });
  it('counts only newer replies and errors, regardless of event order', () => {
    const events = [
      { SreKind: 'ai_reply', SreSeq: 7 },
      { SreKind: 'ai_error', SreSeq: '6' },
      { SreKind: 'ai_reply', SreSeq: 5 },
      { SreKind: 'ai_request', SreSeq: 8 },
      { SreKind: 'ai_error', SreSeq: 'invalid' },
    ];
    expect(unseenAssistCount(events, 5)).toBe(2);
    expect(unseenAssistCount(events, 7)).toBe(0);
    expect(unseenAssistCount([], 0)).toBe(0);
  });
});
