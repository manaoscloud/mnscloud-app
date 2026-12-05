import { Component, inject } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { ConversationsDockService } from './conversations-dock.service';

/** Topbar Conversations button: opens or minimizes the dock; the badge shows the unread count. */
@Component({
  selector: 'mns-conversations-dock-button',
  imports: [MatBadgeModule, MatButtonModule, MatIconModule, MatTooltipModule, TranslocoPipe],
  template: `
    <button
      mat-icon-button
      type="button"
      class="conversations-button"
      [class.is-highlighted]="dock.highlighted()"
      (click)="dock.toggle()"
      [matTooltip]="'conversationsDock.title' | transloco"
      [attr.aria-label]="
        dock.badge() > 0
          ? ('conversationsDock.buttonWithUnread' | transloco: { count: dock.badge() })
          : ('conversationsDock.title' | transloco)
      "
      [attr.aria-pressed]="dock.visible()"
    >
      <mat-icon
        aria-hidden="true"
        [matBadge]="dock.badge() > 99 ? '99+' : dock.badge()"
        [matBadgeHidden]="dock.badge() === 0"
        matBadgeSize="small"
        matBadgeColor="warn"
        >forum</mat-icon
      >
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .conversations-button mat-icon {
      font-size: 20px;
      width: 20px;
      height: 20px;
    }

    .conversations-button.is-highlighted mat-icon {
      color: var(--mat-sys-color-primary);
      animation: conversations-pulse 1s ease-in-out 3;
    }

    @keyframes conversations-pulse {
      0%,
      100% {
        transform: scale(1);
      }
      50% {
        transform: scale(1.3);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .conversations-button.is-highlighted mat-icon {
        animation: none;
      }
    }
  `,
})
export class ConversationsDockButton {
  readonly dock = inject(ConversationsDockService);
}
