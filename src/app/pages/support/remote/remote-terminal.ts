import { ctrlSequence } from './remote-console-ux';
import { REMOTE_CONTEXT } from './remote-context';
import { Component, DestroyRef, inject, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { TerminalComponent, TerminalNotice } from '../../../shared/terminal/terminal';
import { TerminalSize } from '../../../shared/terminal/terminal-protocol';
import { DeviceConsoleChannel } from '../../network/devices/device-console-channel';
import { deviceConsoleCloseMessage } from '../../network/devices/device-console-session';
import { RemoteTerminalOpened, unwrap } from './remote-session';

/** Pauses (ms) before each automatic reattach (about one minute in all, then "Retomar aqui"). */
export const REATTACH_DELAYS_MS: readonly number[] = [1500, 4000, 8000, 15000, 30000];

/**
 * Closes that reattach by themselves: the browser lost the socket (1006), the device stopped
 * answering (4504) or the gateway failed (4500). Host key, credential, idle, output limit, a newer
 * operator (4410) and a normal close wait for the user.
 */
export const REATTACH_CODES: ReadonlySet<number> = new Set([1006, 4500, 4504]);

/**
 * One device terminal of a support session. Opening always goes through
 * `POST support/remote/sessions/:uuid/devices/:deviceUUID/terminal`: the API either resumes the live
 * connection (operator ticket), starts a new one, or, for a supervisor, attaches read-only. The
 * connection outlives this component (closing the browser detaches); only a session close ends it.
 */
@Component({
  selector: 'mns-support-remote-terminal',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule, TerminalComponent, TranslocoPipe],
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
        flex: 1 1 auto;
      }
      .keys-bar {
        display: flex;
        overflow-x: auto;
        flex: none;
        overscroll-behavior: contain;
        gap: 4px;
      }
      .keys-bar button {
        min-width: 48px;
        min-height: 48px;
        flex: none;
      }
      .keys-bar [aria-pressed='true'] {
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px 12px;
        flex-wrap: wrap;
        padding: 8px 8px 8px 12px;
        border-radius: 12px;
        background: var(--mat-sys-color-surface-container-highest);
      }
      .state {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 0.875rem;
        font-weight: 500;
      }
      .state-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
        background: var(--mns-status-warning);
      }
      .state-dot.ready {
        background: var(--mns-status-success);
      }
      .state-dot.down {
        background: var(--mat-sys-color-error);
      }
      .bar-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .banner {
        display: flex;
        gap: 8px;
        align-items: flex-start;
        padding: 8px 12px;
        border-radius: 10px;
        font-size: 0.875rem;
        border: 1px solid var(--mat-sys-color-outline-variant);
        overflow-wrap: anywhere;
      }
      .banner mat-icon {
        flex: none;
      }
      .banner.error {
        border-color: transparent;
        color: var(--mat-sys-color-on-error-container);
        background: var(--mat-sys-color-error-container);
      }
      .banner.warning,
      .banner.observer {
        border-color: transparent;
        background: var(--mns-note-container);
        color: var(--mns-on-note-container);
      }
      mns-terminal {
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid var(--mat-sys-color-outline-variant);
      }
      .banner code {
        font-family: monospace;
      }
    `,
  ],
  template: `
    <div class="bar">
      <span class="state" role="status">
        <span
          class="state-dot"
          [class.ready]="channel.state() === 'ready'"
          [class.down]="['closed', 'failed', 'disconnected'].includes(channel.state())"
        ></span>
        {{ channel.stateLabel() | transloco }}
      </span>
      <span class="bar-actions">
        <button
          mat-stroked-button
          type="button"
          [disabled]="channel.readOnly()"
          (click)="terminal()?.pasteFromClipboard()"
          [matTooltip]="'Paste (Ctrl+Shift+V)' | transloco"
        >
          <mat-icon>content_paste</mat-icon>
          {{ 'support.remote.paste' | transloco }}
        </button>
        <button mat-flat-button type="button" (click)="reattach()">
          <mat-icon>refresh</mat-icon>
          {{ 'support.remote.reattach' | transloco }}
        </button>
      </span>
    </div>
    @if (reattaching(); as retry) {
      <div class="banner warning" role="status">
        <mat-icon>sync</mat-icon>
        <span
          >{{ retry.reason | transloco }}
          {{
            'support.remote.reattaching' | transloco: { attempt: retry.attempt, total: retry.total }
          }}</span
        >
      </div>
    }
    @if (channel.readOnly()) {
      <div class="banner observer" role="status">
        <mat-icon>visibility</mat-icon>
        <span>{{ 'support.remote.observerBanner' | transloco }}</span>
      </div>
    }
    @if (channel.hostKey(); as key) {
      <div class="banner" [class.error]="key.tone === 'error'">
        <mat-icon>{{ key.tone === 'error' ? 'gpp_bad' : 'verified_user' }}</mat-icon>
        <span>
          {{ key.message | transloco }}
          @if (key.fingerprint) {
            <br /><code>{{ key.fingerprint }}</code>
          }
        </span>
      </div>
    }
    @for (banner of channel.banners(); track $index) {
      <div
        class="banner"
        [class.error]="banner.tone === 'error'"
        [class.warning]="banner.tone === 'warning'"
      >
        <mat-icon>{{
          banner.tone === 'error' ? 'error' : banner.tone === 'warning' ? 'warning' : 'info'
        }}</mat-icon>
        <span>{{ banner.message | transloco: banner.params }}</span>
      </div>
    }
    <mns-terminal
      (ready)="terminalReady($event)"
      [fontScale]="fontScale()"
      [style.min-height]="keysBar() ? '0' : null"
      (terminalInput)="sendInput($event)"
      (resized)="channel.resize($event)"
      (notice)="terminalNotice($event)"
    />
    @if (keysBar()) {
      <div class="keys-bar">
        @for (key of keys; track key.id) {
          <button
            mat-button
            type="button"
            [disabled]="channel.readOnly()"
            (pointerdown)="$event.preventDefault()"
            [attr.aria-pressed]="key.id === 'ctrl' ? ctrlArmed() : null"
            (click)="key.id === 'ctrl' ? ctrlArmed.set(!ctrlArmed()) : sendInput(key.value)"
          >
            {{ 'support.remote.keys.' + key.id | transloco }}
          </button>
        }
      </div>
    }
  `,
})
export class SupportRemoteTerminalComponent {
  readonly fontScale = input(100);
  readonly keysBar = input(false);
  readonly ctrlArmed = signal(false);
  readonly keys = [
    { id: 'esc', value: '\x1b' },
    { id: 'tab', value: '\t' },
    { id: 'ctrl', value: '' },
    { id: 'up', value: '\x1b[A' },
    { id: 'down', value: '\x1b[B' },
    { id: 'left', value: '\x1b[D' },
    { id: 'right', value: '\x1b[C' },
    { id: 'pipe', value: '|' },
    { id: 'question', value: '?' },
    { id: 'c', value: 'c' },
  ];
  sendInput(value: string) {
    if (this.ctrlArmed() && value.length === 1 && value.charCodeAt(0) >= 32) {
      this.ctrlArmed.set(false);
      value = ctrlSequence(value) ?? value;
    }
    this.channel.input(value);
  }
  readonly context = inject(REMOTE_CONTEXT);
  readonly sessionUUID = input.required<string>();
  readonly deviceUUID = input.required<string>();
  readonly deviceName = input('');
  /** Emits when the API opened or resumed a connection (the timeline refreshes by itself). */
  readonly opened = output<RemoteTerminalOpened>();
  /** Lets the session page reconnect every currently open channel after a level change. */
  readonly closed = output<DeviceConsoleChannel>();
  readonly effectiveLevel = signal<string | null>(null);
  readonly credentialSupportLevel = signal<string | null>(null);

  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  readonly terminal = viewChild(TerminalComponent);
  private attempts = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  /** The automatic reattach in progress: why the console dropped and which attempt this is. */
  readonly reattaching = signal<{ reason: string; attempt: number; total: number } | null>(null);
  private destroyed = false;

  readonly channel: DeviceConsoleChannel = new DeviceConsoleChannel({
    dialog: this.dialog,
    terminal: () => this.terminal(),
    deviceName: () => this.deviceName(),
    open: async () => {
      const size = this.terminal()?.size() ?? { cols: 120, rows: 32 };
      const response = await this.api.post<unknown>(
        `${this.context.base}/sessions/${this.sessionUUID()}/devices/${this.deviceUUID()}/terminal`,
        { cols: size.cols, rows: size.rows },
      );
      const opened = unwrap<RemoteTerminalOpened>(response);
      if (!this.destroyed) {
        this.effectiveLevel.set(opened?.effectiveLevel || null);
        this.credentialSupportLevel.set(opened?.credentialSupportLevel || null);
        this.opened.emit(opened);
      }
      return opened;
    },
    // Closing the page never ends the connection: the gateway keeps it for the next attach.
    onClosed: (code) => this.scheduleReattach(code),
    // A successful attach restores the full set of automatic retries for the next drop.
    onReady: () => {
      this.attempts = 0;
      this.reattaching.set(null);
    },
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.retry);
      this.channel.teardown();
      this.closed.emit(this.channel);
    });
  }

  terminalReady(_size: TerminalSize) {
    this.attempts = 0;
    this.channel.terminalReady();
  }

  terminalNotice(notice: TerminalNotice) {
    this.channel.terminalNotice(notice);
  }

  async reattach() {
    clearTimeout(this.retry);
    this.attempts = 0;
    this.reattaching.set(null);
    await this.channel.reconnect();
  }

  /** The technician works in the assistant of this session: the terminal does not close as idle. */
  activity() {
    this.channel.activity();
  }

  /** A dropped socket or device reattaches by itself a few times; other closes wait for the user. */
  private scheduleReattach(code: number) {
    if (this.destroyed || !REATTACH_CODES.has(code)) {
      this.reattaching.set(null);
      return;
    }
    const delay = REATTACH_DELAYS_MS[this.attempts];
    if (delay === undefined) {
      // Out of automatic attempts: the close banner stays and "Retomar aqui" is the way back.
      this.reattaching.set(null);
      this.channel.addBanner({ tone: 'error', message: 'support.remote.reattachGaveUp' });
      return;
    }
    this.attempts += 1;
    this.reattaching.set({
      reason: code === 1006 ? 'support.remote.reattachNetwork' : deviceConsoleCloseMessage(code),
      attempt: this.attempts,
      total: REATTACH_DELAYS_MS.length,
    });
    this.retry = setTimeout(() => void this.channel.reconnect(), delay);
  }
}
