import { computed, inject, Injectable, signal } from '@angular/core';

import { ApiService } from '../../services/api.service';

/** Floating panels of the App shell that share the screen. */
export type DockId = 'phone' | 'conversations';

export interface DockPoint {
  x: number;
  y: number;
}

/** What the layout may ask of a mounted dock (keyboard shortcuts, making room). */
export interface DockControls {
  toggle(): void;
  minimize(): void;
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
/** Set once the browser's cached positions were copied to the user profile. */
const MIGRATED_KEY = 'mns.dockLayout.profile';
const PROFILE_ENDPOINT = 'user/dock-layout';
/** Wait after the last change before saving to the profile (ms). */
const PROFILE_SAVE_DELAY = 800;
/** A dropped panel this close to a screen edge (px) snaps to it. */
const SNAP_DISTANCE = 32;
/** Keyboard move step (px). */
export const DOCK_NUDGE = 24;
/** Alt+Shift shortcuts that open or minimize each dock (`KeyboardEvent.code`). */
const SHORTCUTS: Readonly<Record<string, DockId>> = { KeyP: 'phone', KeyC: 'conversations' };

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
  private readonly controls = new Map<DockId, DockControls>();
  private readonly api = inject(ApiService);
  private profileLoad: Promise<void> | null = null;
  private profileSaveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.viewport.set(this.readViewport()), {
        passive: true,
      });
      window.addEventListener('keydown', (event) => this.onShortcut(event));
    }
  }

  /** A mounted dock registers its controls; returns the unregister function. */
  register(id: DockId, controls: DockControls): () => void {
    this.controls.set(id, controls);
    void this.loadProfile();
    return () => {
      if (this.controls.get(id) === controls) this.controls.delete(id);
    };
  }

  /** Alt+Shift+P (Phone) and Alt+Shift+C (Conversations) open or minimize the dock. */
  onShortcut(event: KeyboardEvent) {
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
    const id = SHORTCUTS[event.code];
    const controls = id ? this.controls.get(id) : undefined;
    if (!controls) return;
    event.preventDefault();
    controls.toggle();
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
    if (!visible) return;
    this.bringToFront(id);
    this.makeRoom(id);
  }

  /**
   * Narrow screens: when the panel just opened does not fit beside the other open auto-placed
   * panels, those are minimized (they stay one click away as pills) instead of being covered.
   */
  private makeRoom(id: DockId) {
    const positions = this.positions();
    if (positions[id]) return;
    const others = ORDER.filter(
      (other) => other !== id && this.visible()[other] && !positions[other],
    );
    if (!others.length) return;
    const total =
      [id, ...others].reduce((sum, dock) => sum + DOCK_WIDTH[dock], 0) + GAP * others.length;
    if (total + MARGIN * 2 <= this.viewport().width) return;
    for (const other of others) this.controls.get(other)?.minimize();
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

  /**
   * End of a drag: snaps the panel to a nearby screen edge; dropped in the bottom-right corner it
   * returns to its automatic slot. Saves the positions.
   */
  commit(id?: DockId) {
    if (id) this.snap(id);
    this.save();
  }

  /** Keyboard move by (dx, dy) px; `from` is the panel's current screen box when auto-placed. */
  nudge(id: DockId, dx: number, dy: number, from: DockPoint) {
    const start = this.positions()[id] ?? from;
    this.move(id, { x: start.x + dx, y: start.y + dy }, true);
  }

  private snap(id: DockId) {
    const point = this.positions()[id];
    if (!point) return;
    const { maxX, maxY } = this.bounds(id);
    let { x, y } = point;
    const right = maxX - x <= SNAP_DISTANCE;
    const bottom = maxY - y <= SNAP_DISTANCE;
    if (right && bottom) {
      this.reset(id);
      return;
    }
    if (x <= SNAP_DISTANCE) x = Math.min(MARGIN, maxX);
    else if (right) x = Math.max(0, maxX - MARGIN);
    if (y <= SNAP_DISTANCE) y = Math.min(MARGIN, maxY);
    else if (bottom) y = Math.max(0, maxY - MARGIN);
    this.positions.update((current) => ({ ...current, [id]: { x, y } }));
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

  /** Largest top-left point that keeps the whole panel inside the viewport. */
  private bounds(id: DockId) {
    const { width, height } = this.viewport();
    const panelHeight = Math.min(PANEL_MAX_HEIGHT, height - PANEL_HEIGHT_INSET);
    return {
      maxX: Math.max(0, width - DOCK_WIDTH[id]),
      maxY: Math.max(0, height - panelHeight),
    };
  }

  /** Keeps the whole panel inside the viewport (panel height follows the dock SCSS). */
  private clamp(id: DockId, point: DockPoint): DockPoint {
    const { maxX, maxY } = this.bounds(id);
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
      return raw ? this.parsePositions(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  }

  /** Known docks with a finite, non-negative integer point; anything else is dropped. */
  private parsePositions(value: unknown): Partial<Record<DockId, DockPoint>> {
    const result: Partial<Record<DockId, DockPoint>> = {};
    if (!value || typeof value !== 'object') return result;
    for (const id of ORDER) {
      const point = (value as Record<string, Partial<DockPoint> | undefined>)[id];
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        result[id] = {
          x: Math.max(0, Math.round(Number(point.x))),
          y: Math.max(0, Math.round(Number(point.y))),
        };
      }
    }
    return result;
  }

  /**
   * Positions follow the user: read from the profile once per page (the browser copy is only a
   * cache). The first time, positions cached by this browser before the profile existed are copied
   * to it. Any failure keeps the cached positions.
   */
  loadProfile(): Promise<void> {
    this.profileLoad ??= (async () => {
      try {
        const response = await this.api.get<{ data?: unknown }>(PROFILE_ENDPOINT, { silent: true });
        const remote = this.parsePositions(response?.data);
        const local = this.positions();
        if (!Object.keys(remote).length && Object.keys(local).length && !this.readFlag()) {
          this.writeFlag();
          this.saveProfile();
          return;
        }
        this.writeFlag();
        this.positions.set(remote);
        this.saveLocal();
      } catch {
        // Offline or older API: keep the browser copy.
      }
    })();
    return this.profileLoad;
  }

  private save() {
    this.saveLocal();
    if (this.profileSaveTimer) clearTimeout(this.profileSaveTimer);
    this.profileSaveTimer = setTimeout(() => this.saveProfile(), PROFILE_SAVE_DELAY);
  }

  private saveProfile() {
    this.profileSaveTimer = null;
    void this.api.put(PROFILE_ENDPOINT, this.positions(), { silent: true }).catch(() => undefined);
  }

  private saveLocal() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.positions()));
    } catch {
      // Storage full or blocked: the position still applies for this page.
    }
  }

  private readFlag(): boolean {
    try {
      return globalThis.localStorage?.getItem(MIGRATED_KEY) === '1';
    } catch {
      return true;
    }
  }

  private writeFlag() {
    try {
      globalThis.localStorage?.setItem(MIGRATED_KEY, '1');
    } catch {
      // Blocked storage: nothing to migrate next time either.
    }
  }
}
