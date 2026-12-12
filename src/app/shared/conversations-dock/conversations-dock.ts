import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { DockDragDirective } from '../dock-layout/dock-drag.directive';
import { DockLayoutService } from '../dock-layout/dock-layout.service';

import { ConversationsDockService } from './conversations-dock.service';

/**
 * Persistent Conversations panel of the App shell (desktop: floating panel; handset: full-screen
 * sheet with a focus trap). Minimizing only hides it: the client frame keeps running.
 */
@Component({
  selector: 'mns-conversations-dock',
  imports: [
    DockDragDirective,
    CdkTrapFocus,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
  templateUrl: './conversations-dock.html',
  host: {
    '[style.left.px]': 'placement()?.left',
    '[style.top.px]': 'placement()?.top',
    '[style.right.px]': 'placement()?.right',
    '[style.bottom.px]': 'placement()?.bottom',
    '[style.z-index]': 'layout.placement(dockId).zIndex',
    '(pointerdown)': 'layout.bringToFront(dockId)',
    '(focusin)': 'layout.bringToFront(dockId)',
    '(keydown.escape)': 'onEscape($event)',
  },
  styleUrl: './conversations-dock.scss',
})
export class ConversationsDock {
  readonly dock = inject(ConversationsDockService);
  readonly handset = input(false);
  readonly layout = inject(DockLayoutService);
  readonly dockId = 'conversations' as const;
  /** Desktop position beside the other floating panels (handsets use a full-screen sheet). */
  readonly placement = computed(() => (this.handset() ? null : this.layout.placement(this.dockId)));
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  constructor() {
    effect(() => this.layout.setVisible(this.dockId, this.dock.visible()));
    const unregister = this.layout.register(this.dockId, {
      toggle: () => this.dock.toggle(),
      minimize: () => this.dock.minimize(),
    });
    inject(DestroyRef).onDestroy(unregister);
  }

  /** Esc inside the panel (outside the frame) minimizes it. */
  onEscape(event: Event) {
    if (!this.dock.visible()) return;
    event.preventDefault();
    this.dock.minimize();
  }

  onFrameLoad() {
    this.dock.attachFrame(this.frame()?.nativeElement.contentWindow ?? null);
  }
}
