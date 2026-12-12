import { computed, Directive, effect, inject, input, Signal, untracked } from '@angular/core';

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
export abstract class DockHost {
  abstract readonly dockId: DockId;
  abstract readonly dock: DockPanelState;
  readonly handset = input(false);
  readonly layout = inject(DockLayoutService);
  readonly placement = computed(() => (this.handset() ? null : this.layout.placement(this.dockId)));
  constructor() {
    effect(() => this.layout.setVisible(this.dockId, this.dock.visible()));
    // Effects first run after construction, when the subclass fields (dockId, dock) are set.
    effect((onCleanup) => {
      const unregister = untracked(() =>
        this.layout.register(this.dockId, {
          toggle: () => this.dock.toggle(),
          minimize: () => this.dock.minimize(),
        }),
      );
      onCleanup(unregister);
    });
  }

  /** Esc inside the panel (outside the frame) minimizes it. */
  onEscape(event: Event) {
    if (!this.dock.visible()) return;
    event.preventDefault();
    this.dock.minimize();
  }
}
