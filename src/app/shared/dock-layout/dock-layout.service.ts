import { computed, Injectable, signal } from '@angular/core';

/** Floating panels of the App shell that share the screen. */
export type DockId = 'phone' | 'conversations';

export interface DockPoint {
  x: number;
  y: number;
}

/** Inline position of a dock host: either a free point (dragged) or a bottom-right slot. */
export interface DockPlacement {
  left: number | null;
  top: number | null;
  right: number | null;
  bottom: number | null;
  zIndex: number;
}

/** Auto placement order, right to left: the phone keeps the corner, Conversations sits beside it. */
const ORDER: readonly DockId[] = ['phone', 'conversations'];
/** Panel widths (keep in step with each dock's SCSS). */
export const DOCK_WIDTH: Readonly<Record<DockId, number>> = { phone: 380, conversations: 400 };
const MARGIN = 16;
const GAP = 16;
/** Panel height is `min(640px, 100dvh - 96px)` in both dock stylesheets. */
const PANEL_MAX_HEIGHT = 640;
const PANEL_HEIGHT_INSET = 96;
const BASE_Z = 999;
/** Room kept for the minimized-dock pills beside the open panels. */
const PILLS_MIN_WIDTH = 220;
const STORAGE_KEY = 'mns.dockLayout.v1';

/**
 * Screen layout of the floating panels (Phone, Conversations). Open panels without a position of
 * their own are placed side by side from the bottom-right corner, so they never cover each other;
 * a panel dragged by its header keeps that position (saved per browser) until it is reset; the
 * panel last used is drawn on top.
 */
@Injectable({ providedIn: 'root' })
export class DockLayoutService {
  private readonly visible = signal<Record<DockId, boolean>>({
    phone: false,
    conversations: false,
  });
  private readonly positions = signal<Partial<Record<DockId, DockPoint>>>(this.load());
  private readonly front = signal<DockId>('phone');
  private readonly viewport = signal(this.readViewport());

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.viewport.set(this.readViewport()), {
        passive: true,
      });
    }
  }

  /** Right offset (px) of each auto-placed dock; docks that do not fit side by side share the corner. */
  private readonly slots = computed(() => {
    const visible = this.visible();
    const positions = this.positions();
    const auto = ORDER.filter((id) => visible[id] && !positions[id]);
    const total = auto.reduce((sum, id) => sum + DOCK_WIDTH[id], 0) + GAP * (auto.length - 1);
    const fits = total + MARGIN * 2 <= this.viewport().width;
    const slots: Partial<Record<DockId, number>> = {};
    let right = MARGIN;
    for (const id of ORDER) {
      if (positions[id]) continue;
      slots[id] = fits ? right : MARGIN;
      if (fits && visible[id]) right += DOCK_WIDTH[id] + GAP;
    }
    return slots;
  });

  /**
   * Right offset (px) of the minimized-dock pills: beside the open auto-placed docks, or back in
   * the corner (under the panels) when there is no room.
   */
  readonly pillsRight = computed(() => {
    const visible = this.visible();
    const positions = this.positions();
    const widths = ORDER.filter((id) => visible[id] && !positions[id]).map((id) => DOCK_WIDTH[id]);
    if (!widths.length) return MARGIN;
    const sideBySide = widths.reduce((sum, w) => sum + w, 0) + GAP * (widths.length - 1);
    const fits = sideBySide + MARGIN * 2 <= this.viewport().width;
    const right = MARGIN + (fits ? sideBySide : Math.max(...widths)) + GAP;
    return right + PILLS_MIN_WIDTH + MARGIN <= this.viewport().width ? right : MARGIN;
  });

  /** Reports whether a dock is open on screen (minimized or closed docks free their slot). */
  setVisible(id: DockId, visible: boolean) {
    if (this.visible()[id] === visible) return;
    this.visible.update((current) => ({ ...current, [id]: visible }));
    if (visible) this.bringToFront(id);
  }

  bringToFront(id: DockId) {
    this.front.set(id);
  }

  isMoved(id: DockId): boolean {
    return !!this.positions()[id];
  }

  /** Inline position of the dock host. */
  placement(id: DockId): DockPlacement {
    const zIndex = BASE_Z + (this.front() === id ? 1 : 0);
    const point = this.positions()[id];
    if (point) {
      const clamped = this.clamp(id, point);
      return { left: clamped.x, top: clamped.y, right: null, bottom: null, zIndex };
    }
    return { left: null, top: null, right: this.slots()[id] ?? MARGIN, bottom: MARGIN, zIndex };
  }

  /** Moves a dock to a free point (top-left corner, viewport px), kept reachable on screen. */
  move(id: DockId, point: DockPoint, persist = false) {
    const clamped = this.clamp(id, point);
    this.positions.update((current) => ({ ...current, [id]: clamped }));
    if (persist) this.save();
  }

  /** Saves the current positions (end of a drag). */
  commit() {
    this.save();
  }

  /** Returns a dragged dock to its automatic side-by-side slot. */
  reset(id: DockId) {
    if (!this.positions()[id]) return;
    this.positions.update((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    this.save();
  }

  /** Keeps the whole panel inside the viewport (panel height follows the dock SCSS). */
  private clamp(id: DockId, point: DockPoint): DockPoint {
    const { width, height } = this.viewport();
    const panelHeight = Math.min(PANEL_MAX_HEIGHT, height - PANEL_HEIGHT_INSET);
    const maxX = Math.max(0, width - DOCK_WIDTH[id]);
    const maxY = Math.max(0, height - panelHeight);
    return {
      x: Math.round(Math.min(Math.max(point.x, 0), maxX)),
      y: Math.round(Math.min(Math.max(point.y, 0), maxY)),
    };
  }

  private readViewport() {
    if (typeof window === 'undefined') return { width: 1920, height: 1080 };
    return { width: window.innerWidth, height: window.innerHeight };
  }

  private load(): Partial<Record<DockId, DockPoint>> {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const result: Partial<Record<DockId, DockPoint>> = {};
      for (const id of ORDER) {
        const value = parsed[id] as Partial<DockPoint> | undefined;
        if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
          result[id] = { x: Number(value.x), y: Number(value.y) };
        }
      }
      return result;
    } catch {
      return {};
    }
  }

  private save() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.positions()));
    } catch {
      // Storage full or blocked: the position still applies for this page.
    }
  }
}
