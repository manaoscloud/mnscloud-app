import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { ApiService } from '../../services/api.service';
import { AppUpdateService } from '../../services/app-update.service';
import { SnackbarService } from '../../services/snackbar.service';
import { PhoneDockService } from '../phone-dock/phone-dock.service';
import {
  CONVERSATIONS_POPOUT_PATH,
  ConversationsClientEvent,
  ConversationsCommandType,
  conversationsCommand,
  openInAppTarget,
  readConversationsMessage,
  UnreadSummary,
} from './conversations-bridge';

const LOCK_NAME = 'mnscloud-conversations-dock';
const CHANNEL_NAME = 'mnscloud-conversations-dock';
const POPOUT_NAME = 'mnscloud-conversations';
const POLL_MS = 60_000;
const POPOUT_WATCH_MS = 1_000;
const HIGHLIGHT_MS = 4_000;
/** Renewal of the in-call presence signal; the server expires it after 120 s without one. */
const ON_CALL_RENEW_MS = 60_000;

/**
 * Digits a contact phone must end with to match a caller (last 10, or all when shorter); null
 * below 8 digits (extensions and short codes never pop a conversation).
 */
export function callerKey(remote: string): string | null {
  const digits = remote.replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-Math.min(digits.length, 10)) : null;
}

export type ConversationsDockState = 'closed' | 'open' | 'minimized';

type DockChannelMessage = { type: 'takeover' } | { type: 'released' };

interface LockManagerLike {
  request(
    name: string,
    options: { ifAvailable: boolean },
    callback: (lock: unknown) => Promise<void> | void,
  ): Promise<unknown>;
}

/**
 * App Conversations dock: the Conversations client in a same-origin frame that survives
 * navigation (it lives in the layout, outside the router outlet). The client uses the App's
 * HttpOnly session, so nothing secret crosses the bridge. One browser keeps a single client: the
 * tab holding the Web Lock owns it; other tabs show where it is and can take it over.
 */
@Injectable({ providedIn: 'root' })
export class ConversationsDockService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly snackbar = inject(SnackbarService);
  private readonly phoneDock = inject(PhoneDockService);

  /** The user may use Conversas in this tenant (set by the layout). */
  readonly available = signal(false);
  readonly state = signal<ConversationsDockState>('closed');
  /** This tab holds the client (frame, or the pop-out it opened). */
  readonly owner = signal(false);
  /** Another tab of this browser holds the client. */
  readonly elsewhere = signal(false);
  readonly poppedOut = signal(false);
  readonly opening = signal(false);
  readonly frameReady = signal(false);
  readonly unread = signal<UnreadSummary | null>(null);
  /** Brief highlight of the topbar button after a new assignment. */
  readonly highlighted = signal(false);
  /** Open conversation of the current caller (screen pop, dock-ux-u7a). */
  readonly callConversation = signal<string | null>(null);

  readonly visible = computed(() => this.state() === 'open');
  /** Topbar badge: assigned unread plus unassigned open. */
  readonly badge = computed(() => {
    const summary = this.unread();
    return summary ? summary.assignedUnread + summary.unassignedOpen : 0;
  });
  /** The client is running in this tab; reloading the App would drop it. */
  readonly busy = computed(() => this.owner() && this.state() !== 'closed');
  /** The frame is in the DOM (not while popped out). */
  readonly mounted = computed(() => this.owner() && !this.poppedOut());

  private frame: Window | null = null;
  private popout: Window | null = null;
  private popoutReady = false;
  private environmentId: string | null | undefined = undefined;
  private releaseLock: (() => void) | null = null;
  private pending: Array<{ type: ConversationsCommandType; payload: Record<string, unknown> }> = [];
  private sequence = 0;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private watchTimer: ReturnType<typeof setInterval> | null = null;
  private highlightTimer: ReturnType<typeof setTimeout> | null = null;
  private onCallTimer: ReturnType<typeof setInterval> | null = null;
  private readonly channel: BroadcastChannel | null =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

  constructor() {
    inject(AppUpdateService).registerBusySource('conversationsDock.updateOpenWork', () =>
      this.busy(),
    );
    if (typeof window !== 'undefined') {
      window.addEventListener('message', (event) => this.onMessage(event));
      window.addEventListener('pagehide', () => this.release());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void this.poll();
      });
    }
    this.channel?.addEventListener('message', (event) =>
      this.onChannelMessage(event.data as DockChannelMessage),
    );
    // Screen pop: find the open conversation of whoever is calling (dock-ux-u7a).
    effect(() => {
      const call = this.phoneDock.currentCall();
      const key = this.available() && call ? `${call.uuid}|${call.remote}` : null;
      untracked(() => this.lookupCaller(key, call?.uuid ?? null, call?.remote ?? ''));
    });
    // An established phone call keeps the agent out of the automatic distribution (dock-ux-u6a).
    effect(() => {
      const inCall = this.available() && Boolean(this.phoneDock.currentCall()?.answered);
      untracked(() => this.reportCall(inCall));
    });
  }

  /** Opens the conversation found for the current caller in the dock. */
  async openCallConversation() {
    const uuid = this.callConversation();
    if (uuid) await this.openConversation(uuid);
  }

  private callerLookupKey: string | null = null;

  private async lookupCaller(key: string | null, callUuid: string | null, remote: string) {
    if (key === this.callerLookupKey) return;
    this.callerLookupKey = key;
    this.callConversation.set(null);
    const digits = key ? callerKey(remote) : null;
    if (!digits) return;
    try {
      // The list applies the caller's conversation visibility and leaves resolved ones out.
      const response = await this.api.get<{ data?: { items?: Array<Record<string, unknown>> } }>(
        `conversations?${new URLSearchParams({ search: digits.slice(-8), limit: '10' })}`,
        { silent: true },
      );
      const match = (response?.data?.items ?? []).find((item) =>
        String(item['ContactPhone'] ?? '')
          .replace(/\D/g, '')
          .endsWith(digits),
      );
      if (this.phoneDock.currentCall()?.uuid !== callUuid) return;
      this.callConversation.set(typeof match?.['CnvUUID'] === 'string' ? match['CnvUUID'] : null);
    } catch {
      // Without Conversas or offline: the call goes on without the shortcut.
    }
  }

  /** Sends the in-call signal (renewed while the call lasts) and its end (server wrap-up). */
  private reportCall(inCall: boolean) {
    if (inCall === Boolean(this.onCallTimer)) return;
    if (inCall) {
      this.onCallTimer = setInterval(() => this.postOnCall(true), ON_CALL_RENEW_MS);
    } else {
      clearInterval(this.onCallTimer!);
      this.onCallTimer = null;
    }
    this.postOnCall(inCall);
  }

  private postOnCall(active: boolean) {
    // Best effort: without the signal the server simply keeps the agent's chosen status.
    this.api.post('conversations/presence/on-call', { active }, { silent: true }).catch(() => {});
  }

  /** Layout hook: starts the unread poll while available and the client is not reporting. */
  setAvailable(available: boolean) {
    this.available.set(available);
    if (!available) {
      this.stopPolling();
      this.unread.set(null);
      this.release();
      this.state.set('closed');
      return;
    }
    if (!this.pollTimer) {
      void this.poll();
      this.pollTimer = setInterval(() => void this.poll(), POLL_MS);
    }
  }

  toggle() {
    if (this.state() === 'open') this.minimize();
    else void this.open();
  }

  async open() {
    if (!this.available()) return;
    if (this.poppedOut() && this.popout && !this.popout.closed) {
      this.popout.focus();
      return;
    }
    this.state.set('open');
    if (this.owner() || this.opening()) {
      this.send('focus', {});
      return;
    }
    this.opening.set(true);
    try {
      if (!(await this.acquire())) {
        this.elsewhere.set(true);
        return;
      }
      this.elsewhere.set(false);
      this.owner.set(true);
    } finally {
      this.opening.set(false);
    }
  }

  minimize() {
    if (this.state() === 'open') this.state.set('minimized');
  }

  /** Turns the client off in this tab. */
  close() {
    if (this.popout && !this.popout.closed) this.popout.close();
    this.release();
    this.state.set('closed');
  }

  /** Moves the client to its own window; the iframe closes and the bridge talks to the window. */
  async popOut() {
    if (!this.available()) return;
    if (!this.owner() && !(await this.acquire())) {
      this.elsewhere.set(true);
      this.state.set('open');
      return;
    }
    this.owner.set(true);
    this.elsewhere.set(false);
    this.frame = null;
    this.frameReady.set(false);
    const popup = window.open(
      CONVERSATIONS_POPOUT_PATH,
      POPOUT_NAME,
      'popup=yes,width=420,height=760',
    );
    if (!popup) {
      this.snackbar.warning('conversationsDock.popupBlocked');
      this.state.set('open');
      return;
    }
    this.popout = popup;
    this.popoutReady = false;
    this.poppedOut.set(true);
    this.state.set('open');
    this.watchPopout();
  }

  /** Brings the client back from its own window into the dock. */
  dockBack() {
    if (this.popout && !this.popout.closed) this.popout.close();
    this.onPopoutClosed();
    this.state.set('open');
  }

  /** Another tenant: the client switches environment through the bridge. */
  environmentChanged(environmentId: string | null) {
    const changed = this.environmentId !== undefined && environmentId !== this.environmentId;
    this.environmentId = environmentId;
    if (changed && environmentId) this.send('environment', { environmentUuid: environmentId });
    if (changed) this.unread.set(null);
  }

  /** Asks the tab that holds the client to release it, then takes it here. */
  takeOver() {
    this.channel?.postMessage({ type: 'takeover' } satisfies DockChannelMessage);
  }

  /** Opens a conversation in the dock (the client selects it). */
  async openConversation(conversationUuid: string) {
    await this.open();
    this.send('open-conversation', { conversationUuid });
  }

  /** App sign-out: the dock closes (the client's session ends with the App session). */
  signOut() {
    if (this.popout && !this.popout.closed) this.popout.close();
    this.onPopoutClosed();
    this.release();
    this.state.set('closed');
    this.unread.set(null);
    this.stopPolling();
  }

  /** Called by the dock component when the frame (re)loads or is destroyed. */
  attachFrame(frame: Window | null) {
    this.frame = frame;
    this.frameReady.set(false);
  }

  /** Handles a window `message` event; public so the rules are unit-testable. */
  onMessage(event: Pick<MessageEvent, 'origin' | 'source' | 'data'>) {
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const allowed = [this.frame, this.popout];
    const message = readConversationsMessage(event, allowed, origin);
    if (message) this.handle(message, event.source === this.popout && !!this.popout);
  }

  private handle(message: ConversationsClientEvent, fromPopout: boolean) {
    switch (message.type) {
      case 'ready': {
        if (fromPopout) this.popoutReady = true;
        else this.frameReady.set(true);
        const current = this.environmentId;
        if (current && message.environmentUuid && message.environmentUuid !== current) {
          this.send('environment', { environmentUuid: current });
        }
        const queued = this.pending;
        this.pending = [];
        for (const command of queued) this.send(command.type, command.payload);
        break;
      }
      case 'unread':
        this.unread.set(message.summary);
        break;
      case 'assignment':
        this.highlight();
        break;
      case 'open-in-app': {
        const target = openInAppTarget(message.kind, message.uuid);
        void this.router.navigate(target.commands, { queryParams: target.queryParams });
        break;
      }
      case 'call':
        if (!this.phoneDock.available()) {
          this.snackbar.warning('conversationsDock.noPhone');
          break;
        }
        void this.phoneDock.dial(message.number);
        break;
      case 'minimize':
        this.minimize();
        break;
    }
  }

  private highlight() {
    this.highlighted.set(true);
    if (this.highlightTimer) clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.highlighted.set(false), HIGHLIGHT_MS);
  }

  private send(type: ConversationsCommandType, payload: Record<string, unknown>) {
    const target = this.poppedOut() ? this.popout : this.frame;
    const ready = this.poppedOut() ? this.popoutReady : this.frameReady();
    if (!this.owner() || !target || !ready) {
      if (this.owner()) this.pending.push({ type, payload });
      return;
    }
    target.postMessage(
      conversationsCommand(`app-${++this.sequence}`, type, payload),
      window.location.origin,
    );
  }

  private onChannelMessage(message: DockChannelMessage) {
    switch (message?.type) {
      case 'takeover':
        if (!this.owner()) return;
        this.release();
        this.state.set('closed');
        this.channel?.postMessage({ type: 'released' } satisfies DockChannelMessage);
        break;
      case 'released':
        if (this.elsewhere()) {
          this.elsewhere.set(false);
          void this.open();
        }
        break;
    }
  }

  private watchPopout() {
    if (this.watchTimer) clearInterval(this.watchTimer);
    this.watchTimer = setInterval(() => {
      if (!this.popout || this.popout.closed) this.onPopoutClosed();
    }, POPOUT_WATCH_MS);
  }

  private onPopoutClosed() {
    if (this.watchTimer) clearInterval(this.watchTimer);
    this.watchTimer = null;
    this.popout = null;
    this.popoutReady = false;
    this.poppedOut.set(false);
  }

  /** Drops ownership of the client (and its pop-out reference) and frees the lock. */
  private release() {
    this.owner.set(false);
    this.frame = null;
    this.frameReady.set(false);
    this.pending = [];
    this.releaseLock?.();
    this.releaseLock = null;
    if (this.poppedOut()) this.onPopoutClosed();
  }

  /** Unread poll while the client is not reporting (never opened, or owned by another tab). */
  private async poll() {
    if (!this.available() || this.owner()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      const response = await this.api.get<{ data?: Partial<UnreadSummary> }>(
        'conversations/unread-summary',
        { silent: true },
      );
      const data = response?.data ?? {};
      this.unread.set({
        assignedUnread: Number(data.assignedUnread ?? 0) || 0,
        unassignedOpen: Number(data.unassignedOpen ?? 0) || 0,
        assignedOpen: Number(data.assignedOpen ?? 0) || 0,
      });
    } catch {
      // Keep the last known badge; the next tick tries again.
    }
  }

  private stopPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  /** Web Lock held while this tab owns the client; browsers without it act as a single tab. */
  private acquire(): Promise<boolean> {
    const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
    if (!locks) return Promise.resolve(true);
    return new Promise((resolve) => {
      void locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(false);
          return;
        }
        resolve(true);
        return new Promise<void>((release) => (this.releaseLock = release));
      });
    });
  }
}
