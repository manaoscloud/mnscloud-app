import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { ConversationsDockService } from '../conversations-dock/conversations-dock.service';
import { PhoneDockService } from '../phone-dock/phone-dock.service';
import { DockLayoutService } from './dock-layout.service';

/** Formats a call duration as m:ss or h:mm:ss. */
export function formatCallDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * Minimized floating panels stay visible as pills in the bottom-right corner (beside the open
 * panels): the phone shows its status, or the caller, call time and answer/mute/hang up while a
 * call is on; Conversations shows the unread count. A click restores the panel.
 */
@Component({
  selector: 'mns-dock-pills',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule, TranslocoPipe],
  templateUrl: './dock-pills.html',
  styleUrl: './dock-pills.scss',
  host: {
    '[style.right.px]': 'layout.pillsRight()',
    '[class.is-empty]': '!showPhone() && !showConversations()',
  },
})
export class DockPills {
  readonly phone = inject(PhoneDockService);
  readonly conversations = inject(ConversationsDockService);
  readonly layout = inject(DockLayoutService);

  readonly showPhone = computed(() => this.phone.mounted() && !this.phone.visible());
  readonly showConversations = computed(
    () => this.conversations.available() && this.conversations.state() === 'minimized',
  );
  readonly call = computed(() => this.phone.state()?.call ?? null);
  readonly caller = computed(() => {
    const current = this.phone.currentCall();
    return current?.matches[0] ?? current?.remote ?? this.call()?.remote ?? '';
  });

  private readonly now = signal(Date.now());
  private readonly establishedAt = signal<number | null>(null);
  readonly duration = computed(() => {
    const since = this.establishedAt();
    return since === null ? '' : formatCallDuration((this.now() - since) / 1000);
  });

  readonly phoneStatusKey = computed(() => {
    const state = this.phone.state();
    if (state?.call?.answerable) return 'phoneDock.status.ringing';
    if (state?.call?.established) return 'phoneDock.status.inCall';
    if (state?.call) return 'phoneDock.status.calling';
    if (state?.registration === 'registered') return 'phoneDock.status.ready';
    return 'phoneDock.status.offline';
  });

  constructor() {
    effect(() => {
      const established = Boolean(this.call()?.established);
      const since = this.establishedAt();
      if (established && since === null) {
        this.now.set(Date.now());
        this.establishedAt.set(Date.now());
      } else if (!established && since !== null) {
        this.establishedAt.set(null);
      }
    });
    const timer = setInterval(() => {
      if (this.establishedAt() !== null) this.now.set(Date.now());
    }, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  toggleMute(event: Event) {
    event.stopPropagation();
    this.phone.mute(!this.call()?.muted);
  }

  answer(event: Event) {
    event.stopPropagation();
    this.phone.answer();
    void this.phone.open();
  }

  hangup(event: Event) {
    event.stopPropagation();
    this.phone.hangup();
  }
}
