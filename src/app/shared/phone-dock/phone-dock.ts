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

import { PhoneDockService } from './phone-dock.service';

/**
 * Persistent phone panel of the App shell (desktop: floating panel; handset: full-screen sheet).
 * Minimizing only hides it: the PhoneWeb frame keeps running, so calls and registration survive
 * navigation.
 */
@Component({
  selector: 'mns-phone-dock',
  imports: [
    DockDragDirective,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
  templateUrl: './phone-dock.html',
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
  styleUrl: './phone-dock.scss',
})
export class PhoneDock {
  readonly dock = inject(PhoneDockService);
  readonly handset = input(false);
  readonly layout = inject(DockLayoutService);
  readonly dockId = 'phone' as const;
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

  readonly statusKey = computed(() => {
    const state = this.dock.state();
    if (this.dock.elsewhere()) return 'phoneDock.status.elsewhere';
    if (this.dock.poppedOut()) return 'phoneDock.status.poppedOut';
    if (!state) return 'phoneDock.status.starting';
    if (state.call?.answerable) return 'phoneDock.status.ringing';
    if (state.call?.established) return 'phoneDock.status.inCall';
    if (state.call) return 'phoneDock.status.calling';
    if (state.registration === 'registered') return 'phoneDock.status.ready';
    if (state.registration === 'registering') return 'phoneDock.status.registering';
    return state.signedIn ? 'phoneDock.status.offline' : 'phoneDock.status.signedOut';
  });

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
