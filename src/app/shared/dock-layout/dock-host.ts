import {
  computed,
  DestroyRef,
  Directive,
  effect,
  inject,
  input,
  OnInit,
  Signal,
} from '@angular/core';

import { DockId, DockLayoutService } from './dock-layout.service';

/** What a floating dock exposes to its host component. */
export interface DockPanelState {
  visible: Signal<boolean>;
  toggle(): void;
  minimize(): void;
}

/**
 * Shared host behaviour of the floating docks (Phone, Conversations): position beside the other
 * panels (none on handsets, where the dock is a full-screen sheet), drawn on top when used,
 * keyboard shortcuts through DockLayoutService, and Esc inside the panel minimizes it.
 */
@Directive({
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
})
export abstract class DockHost implements OnInit {
  abstract readonly dockId: DockId;
  abstract readonly dock: DockPanelState;
  readonly handset = input(false);
  readonly layout = inject(DockLayoutService);
  readonly placement = computed(() => (this.handset() ? null : this.layout.placement(this.dockId)));
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => this.layout.setVisible(this.dockId, this.dock.visible()));
  }

  ngOnInit() {
    const unregister = this.layout.register(this.dockId, {
      toggle: () => this.dock.toggle(),
      minimize: () => this.dock.minimize(),
    });
    this.destroyRef.onDestroy(unregister);
  }

  /** Esc inside the panel (outside the frame) minimizes it. */
  onEscape(event: Event) {
    if (!this.dock.visible()) return;
    event.preventDefault();
    this.dock.minimize();
  }
}
