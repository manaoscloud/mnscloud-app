import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DOCK_WIDTH, DockLayoutService } from './dock-layout.service';

describe('DockLayoutService', () => {
  const key = 'mns.dockLayout.v1';
  let service: DockLayoutService;

  function create() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    service = TestBed.inject(DockLayoutService);
  }

  beforeEach(() => {
    localStorage.removeItem(key);
    spyOnProperty(window, 'innerWidth').and.returnValue(1600);
    spyOnProperty(window, 'innerHeight').and.returnValue(900);
  });

  afterEach(() => localStorage.removeItem(key));

  it('places the open docks side by side from the bottom-right corner', () => {
    create();
    service.setVisible('phone', true);
    service.setVisible('conversations', true);

    expect(service.placement('phone')).toEqual(jasmine.objectContaining({ right: 16, bottom: 16 }));
    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ right: 16 + DOCK_WIDTH.phone + 16, bottom: 16 }),
    );
  });

  it('gives the corner back when the other dock is minimized', () => {
    create();
    service.setVisible('phone', true);
    service.setVisible('conversations', true);
    service.setVisible('phone', false);

    expect(service.placement('conversations').right).toBe(16);
  });

  it('draws the dock used last on top', () => {
    create();
    service.setVisible('phone', true);
    service.setVisible('conversations', true);
    expect(service.placement('conversations').zIndex).toBeGreaterThan(
      service.placement('phone').zIndex,
    );

    service.bringToFront('phone');
    expect(service.placement('phone').zIndex).toBeGreaterThan(
      service.placement('conversations').zIndex,
    );
  });

  it('keeps a dragged dock where it was dropped, inside the screen, and remembers it', () => {
    create();
    service.setVisible('phone', true);
    service.setVisible('conversations', true);
    service.move('conversations', { x: 200, y: 100 });
    service.commit();

    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ left: 200, top: 100, right: null, bottom: null }),
    );
    // The phone keeps its slot; the moved dock no longer takes one.
    expect(service.placement('phone').right).toBe(16);
    expect(JSON.parse(localStorage.getItem(key) ?? '{}')).toEqual({
      conversations: { x: 200, y: 100 },
    });

    service.move('conversations', { x: 5000, y: -50 });
    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ left: 1600 - DOCK_WIDTH.conversations, top: 0 }),
    );
  });

  it('restores a saved position and resets it on request', () => {
    localStorage.setItem(key, JSON.stringify({ phone: { x: 40, y: 60 } }));
    create();

    expect(service.isMoved('phone')).toBeTrue();
    expect(service.placement('phone')).toEqual(jasmine.objectContaining({ left: 40, top: 60 }));

    service.reset('phone');
    expect(service.isMoved('phone')).toBeFalse();
    expect(service.placement('phone')).toEqual(jasmine.objectContaining({ right: 16, bottom: 16 }));
    expect(JSON.parse(localStorage.getItem(key) ?? '{}')).toEqual({});
  });

  it('shares the corner when the screen is too narrow for both docks', () => {
    (Object.getOwnPropertyDescriptor(window, 'innerWidth')?.get as jasmine.Spy).and.returnValue(
      700,
    );
    create();
    service.setVisible('phone', true);
    service.setVisible('conversations', true);

    expect(service.placement('phone').right).toBe(16);
    expect(service.placement('conversations').right).toBe(16);
  });

  it('puts the minimized pills beside the open panels, or in the corner', () => {
    create();
    expect(service.pillsRight()).toBe(16);
    service.setVisible('phone', true);
    expect(service.pillsRight()).toBe(16 + DOCK_WIDTH.phone + 16);
    service.setVisible('conversations', true);
    expect(service.pillsRight()).toBe(16 + DOCK_WIDTH.phone + 16 + DOCK_WIDTH.conversations + 16);
  });
});
