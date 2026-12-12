import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { ApiService } from '../../services/api.service';
import { SnackbarService } from '../../services/snackbar.service';
import { PhoneDockService } from '../phone-dock/phone-dock.service';
import { callerKey, ConversationsDockService } from './conversations-dock.service';

/**
 * Polls a condition until it holds (or fails after ~1 s). Jasmine `expect` records a failure
 * instead of throwing, so this takes a predicate rather than an expectation.
 */
async function waitFor(condition: () => boolean, timeoutMs = 1000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('ConversationsDockService', () => {
  const origin = window.location.origin;
  const get = jasmine.createSpy();
  const navigate = jasmine.createSpy();
  const warning = jasmine.createSpy();
  const dial = jasmine.createSpy();
  const post = jasmine.createSpy();
  const phoneAvailable = signal(true);
  const currentCall = signal<{ answered: boolean; uuid?: string; remote?: string } | null>(null);
  let service: ConversationsDockService;

  const frame = (): Window =>
    ({
      postMessage: jasmine.createSpy(),
      focus: jasmine.createSpy(),
      close: jasmine.createSpy(),
      closed: false,
    }) as unknown as Window;
  const bridge = (type: string, payload?: Record<string, unknown>) => ({
    channel: 'mnscloud-conversations',
    v: 1,
    type,
    payload,
  });
  const receive = (source: Window, type: string, payload?: Record<string, unknown>) =>
    service.onMessage({ origin, source, data: bridge(type, payload) } as MessageEvent);

  beforeEach(() => {
    get.calls.reset();
    get.and.resolveTo({
      data: { assignedUnread: 2, unassignedOpen: 3, assignedOpen: 1 },
    });
    navigate.calls.reset();
    warning.calls.reset();
    dial.calls.reset();
    post.calls.reset();
    post.and.resolveTo({});
    phoneAvailable.set(true);
    currentCall.set(null);
    // Headless Chrome may report the document as hidden, which pauses the unread poll.
    spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: ApiService, useValue: { get, post } },
        { provide: Router, useValue: { navigate } },
        { provide: SnackbarService, useValue: { warning } },
        {
          provide: PhoneDockService,
          useValue: { available: phoneAvailable, dial, currentCall },
        },
      ],
    });
    service = TestBed.inject(ConversationsDockService);
  });

  afterEach(() => {
    // The service holds a real Web Lock while it owns the client; free it for the next spec.
    service.signOut();
    service.setAvailable(false);
  });

  it('keeps the last 10 digits of a caller, nothing for short numbers', () => {
    expect(callerKey('+55 (92) 99999-0001')).toBe('2999990001');
    expect(callerKey('92999990001')).toBe('2999990001');
    expect(callerKey('33330001')).toBe('33330001');
    expect(callerKey('2001')).toBeNull();
    expect(callerKey('')).toBeNull();
  });

  it('pops the open conversation of the caller and clears it when the call ends', async () => {
    get.and.callFake((path: string) =>
      Promise.resolve(
        path.startsWith('conversations?')
          ? {
              data: {
                items: [
                  { CnvUUID: 'other', ContactPhone: '+5511999990001' },
                  { CnvUUID: 'mine', ContactPhone: '+5592999990001' },
                ],
              },
            }
          : { data: { assignedUnread: 0, unassignedOpen: 0, assignedOpen: 0 } },
      ),
    );
    service.setAvailable(true);
    currentCall.set({ answered: false, uuid: 'call-1', remote: '092 99999-0001' });
    TestBed.tick();
    await waitFor(() => service.callConversation() === 'mine');
    expect(get).toHaveBeenCalledWith('conversations?search=99990001&limit=10', { silent: true });
    const open = spyOn(service, 'openConversation').and.resolveTo();
    await service.openCallConversation();
    expect(open).toHaveBeenCalledWith('mine');
    currentCall.set(null);
    TestBed.tick();
    expect(service.callConversation()).toBeNull();
  });

  it('does not pop without Conversas, for short numbers or without a match', async () => {
    currentCall.set({ answered: false, uuid: 'call-2', remote: '+5592999990001' });
    TestBed.tick();
    expect(get).not.toHaveBeenCalledWith(
      jasmine.stringMatching(/^conversations\?/),
      jasmine.anything(),
    );
    service.setAvailable(true);
    currentCall.set({ answered: false, uuid: 'call-3', remote: '2001' });
    TestBed.tick();
    expect(get).not.toHaveBeenCalledWith(
      jasmine.stringMatching(/^conversations\?/),
      jasmine.anything(),
    );
    currentCall.set({ answered: false, uuid: 'call-4', remote: '+5592999990009' });
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(service.callConversation()).toBeNull();
  });

  it('reports an established call to the presence and its end, only with Conversas', async () => {
    const onCall = () =>
      post.calls.allArgs().filter(([path]) => path === 'conversations/presence/on-call');
    currentCall.set({ answered: false });
    TestBed.tick();
    service.setAvailable(true);
    TestBed.tick();
    expect(onCall().length).toBe(0);
    currentCall.set({ answered: true });
    TestBed.tick();
    expect(onCall()).toEqual([
      ['conversations/presence/on-call', { active: true }, { silent: true }],
    ]);
    currentCall.set(null);
    TestBed.tick();
    expect(onCall()[1]).toEqual([
      'conversations/presence/on-call',
      { active: false },
      { silent: true },
    ]);
    service.setAvailable(false);
    currentCall.set({ answered: true });
    TestBed.tick();
    expect(onCall().length).toBe(2);
  });

  it('renews the in-call signal every minute while the call lasts', async () => {
    jasmine.clock().install();
    try {
      service.setAvailable(true);
      currentCall.set({ answered: true });
      TestBed.tick();
      jasmine.clock().tick(60_000);
      jasmine.clock().tick(60_000);
      const actives = post.calls
        .allArgs()
        .filter(([path, body]) => path === 'conversations/presence/on-call' && body.active);
      expect(actives.length).toBe(3);
      currentCall.set(null);
      TestBed.tick();
      jasmine.clock().tick(120_000);
      expect(
        post.calls.allArgs().filter(([path]) => path === 'conversations/presence/on-call').length,
      ).toBe(4);
    } finally {
      service.setAvailable(false);
      jasmine.clock().uninstall();
    }
  });

  it('polls the unread summary into the badge while never opened', async () => {
    service.setAvailable(true);
    await waitFor(() => service.badge() === 5);
    expect(get).toHaveBeenCalledWith('conversations/unread-summary', { silent: true });
    service.setAvailable(false);
    expect(service.badge()).toBe(0);
  });

  it('opens, minimizes without destroying, and closes', async () => {
    service.setAvailable(true);
    await service.open();
    expect(service.state()).toBe('open');
    expect(service.owner()).toBe(true);
    expect(service.mounted()).toBe(true);
    expect(service.busy()).toBe(true);
    service.minimize();
    expect(service.state()).toBe('minimized');
    expect(service.mounted()).toBe(true);
    service.toggle();
    await waitFor(() => service.state() === 'open');
    service.close();
    expect(service.state()).toBe('closed');
    expect(service.owner()).toBe(false);
    expect(service.busy()).toBe(false);
  });

  it('does not open when unavailable', async () => {
    await service.open();
    expect(service.state()).toBe('closed');
  });

  it('shows the dock as elsewhere when another tab holds the lock', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'locks');
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: (_n: string, _o: unknown, cb: (l: unknown) => void) => cb(null) },
    });
    try {
      service.setAvailable(true);
      await service.open();
      expect(service.elsewhere()).toBe(true);
      expect(service.owner()).toBe(false);
    } finally {
      if (original) Object.defineProperty(navigator, 'locks', original);
      else delete (navigator as unknown as Record<string, unknown>)['locks'];
    }
  });

  it('pops out: the iframe closes and the bridge talks to the pop-out window', async () => {
    const popup = frame();
    const openSpy = spyOn(window, 'open').and.returnValue(popup);
    service.setAvailable(true);
    await service.popOut();
    expect(openSpy).toHaveBeenCalledWith(
      '/conversations-app/?embed=popout',
      'mnscloud-conversations',
      'popup=yes,width=420,height=760',
    );
    expect(service.poppedOut()).toBe(true);
    expect(service.mounted()).toBe(false);
    receive(popup, 'ready', { version: '1', environmentUuid: null });
    await service.openConversation('c-1');
    expect(popup.postMessage as jasmine.Spy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        channel: 'mnscloud-conversations',
        type: 'open-conversation',
        payload: { conversationUuid: 'c-1' },
      }),
      origin,
    );
    service.dockBack();
    expect(service.poppedOut()).toBe(false);
  });

  it('warns when the pop-out is blocked', async () => {
    const openSpy = spyOn(window, 'open').and.returnValue(null);
    service.setAvailable(true);
    await service.popOut();
    expect(warning).toHaveBeenCalledWith('conversationsDock.popupBlocked');
    expect(service.poppedOut()).toBe(false);
  });

  it('sends the environment to the client and on ready when it differs', async () => {
    const win = frame();
    service.setAvailable(true);
    await service.open();
    service.attachFrame(win);
    service.environmentChanged('env-1');
    receive(win, 'ready', { version: '1', environmentUuid: 'env-0' });
    expect(win.postMessage as jasmine.Spy).toHaveBeenCalledWith(
      jasmine.objectContaining({ type: 'environment', payload: { environmentUuid: 'env-1' } }),
      origin,
    );
    service.environmentChanged('env-2');
    expect(win.postMessage as jasmine.Spy).toHaveBeenCalledWith(
      jasmine.objectContaining({ type: 'environment', payload: { environmentUuid: 'env-2' } }),
      origin,
    );
  });

  it('takes the unread summary from the client and highlights on assignment', async () => {
    const win = frame();
    service.setAvailable(true);
    await service.open();
    service.attachFrame(win);
    receive(win, 'unread', { assignedUnread: 4, unassignedOpen: 1, assignedOpen: 9 });
    expect(service.badge()).toBe(5);
    receive(win, 'assignment', { conversationUuid: 'c-2' });
    expect(service.highlighted()).toBe(true);
  });

  it('ignores messages from unknown windows, other origins and invalid payloads', async () => {
    const win = frame();
    service.setAvailable(true);
    await waitFor(() => service.badge() === 5);
    await service.open();
    service.attachFrame(win);
    receive(frame(), 'unread', { assignedUnread: 9, unassignedOpen: 9, assignedOpen: 9 });
    service.onMessage({
      origin: 'https://evil.test',
      source: win,
      data: bridge('call', { number: '5511999990000' }),
    } as MessageEvent);
    receive(win, 'call', { number: 'not a number' });
    expect(service.badge()).toBe(5);
    expect(dial).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });

  it('navigates to the record on open-in-app', async () => {
    const win = frame();
    service.setAvailable(true);
    await service.open();
    service.attachFrame(win);
    receive(win, 'open-in-app', { kind: 'crm-lead', uuid: 'lead-1' });
    expect(navigate).toHaveBeenCalledWith(['/crm/relationships/leads', 'lead-1'], {
      queryParams: undefined,
    });
    receive(win, 'open-in-app', { kind: 'customer', uuid: 'cus-1' });
    expect(navigate).toHaveBeenCalledWith(['/registry/customers'], {
      queryParams: { search: 'cus-1' },
    });
  });

  it('forwards calls to the phone dock, or warns without a phone', async () => {
    const win = frame();
    service.setAvailable(true);
    await service.open();
    service.attachFrame(win);
    receive(win, 'call', { number: '+5511999990000' });
    expect(dial).toHaveBeenCalledWith('+5511999990000');
    phoneAvailable.set(false);
    receive(win, 'call', { number: '+5511999990000' });
    expect(dial).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith('conversationsDock.noPhone');
  });

  it('minimizes when the client asks and closes on sign-out', async () => {
    const win = frame();
    service.setAvailable(true);
    await service.open();
    service.attachFrame(win);
    receive(win, 'minimize');
    expect(service.state()).toBe('minimized');
    service.signOut();
    expect(service.state()).toBe('closed');
    expect(service.badge()).toBe(0);
  });
});
