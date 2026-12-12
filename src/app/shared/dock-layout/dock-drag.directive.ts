import { Directive, ElementRef, inject, input, signal } from '@angular/core';

import { DockId, DockLayoutService } from './dock-layout.service';

/**
 * Drag handle of a floating dock (put on its header). Dragging moves the whole panel; pointer
 * capture keeps the drag going while the pointer crosses the panel's iframe. A double click returns
 * the panel to its automatic slot. Buttons inside the header keep working as before.
 */
@Directive({
  selector: '[mnsDockDrag]',
  host: {
    class: 'mns-dock-drag',
    '[class.is-dragging]': 'dragging()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerEnd($event)',
    '(pointercancel)': 'onPointerEnd($event)',
    '(dblclick)': 'onDoubleClick($event)',
  },
})
export class DockDragDirective {
  readonly dockId = input.required<DockId>({ alias: 'mnsDockDrag' });
  /** Off on handsets, where the dock is a full-screen sheet. */
  readonly dockDragDisabled = input(false);
  readonly dragging = signal(false);

  private readonly layout = inject(DockLayoutService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private offset: { x: number; y: number } | null = null;
  private pointerId: number | null = null;

  onPointerDown(event: PointerEvent) {
    this.layout.bringToFront(this.dockId());
    if (this.dockDragDisabled() || event.button !== 0 || this.fromControl(event)) return;
    const panel = this.host.nativeElement.parentElement;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    this.offset = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    this.pointerId = event.pointerId;
    this.host.nativeElement.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent) {
    if (!this.offset || event.pointerId !== this.pointerId) return;
    this.dragging.set(true);
    this.layout.move(this.dockId(), {
      x: event.clientX - this.offset.x,
      y: event.clientY - this.offset.y,
    });
  }

  onPointerEnd(event: PointerEvent) {
    if (event.pointerId !== this.pointerId) return;
    if (this.host.nativeElement.hasPointerCapture?.(event.pointerId)) {
      this.host.nativeElement.releasePointerCapture(event.pointerId);
    }
    if (this.dragging()) this.layout.commit();
    this.offset = null;
    this.pointerId = null;
    this.dragging.set(false);
  }

  onDoubleClick(event: MouseEvent) {
    if (this.dockDragDisabled() || this.fromControl(event)) return;
    this.layout.reset(this.dockId());
  }

  private fromControl(event: Event): boolean {
    const target = event.target as HTMLElement | null;
    return !!target?.closest('button, a, input, select, textarea');
  }
}
