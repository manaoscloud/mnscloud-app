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

  it('minimizes the other panel when both do not fit side by side', () => {
    (Object.getOwnPropertyDescriptor(window, 'innerWidth')?.get as jasmine.Spy).and.returnValue(
      700,
    );
    create();
    const phone = { toggle: jasmine.createSpy('toggle'), minimize: jasmine.createSpy('minimize') };
    service.register('phone', phone);
    service.setVisible('phone', true);
    service.setVisible('conversations', true);

    expect(phone.minimize).toHaveBeenCalledTimes(1);
  });

  it('keeps both panels when they fit side by side', () => {
    create();
    const phone = { toggle: jasmine.createSpy('toggle'), minimize: jasmine.createSpy('minimize') };
    service.register('phone', phone);
    service.setVisible('phone', true);
    service.setVisible('conversations', true);

    expect(phone.minimize).not.toHaveBeenCalled();
  });

  it('snaps a dropped panel to a near edge and back to its slot in the corner', () => {
    create();
    service.move('phone', { x: 20, y: 100 });
    service.commit('phone');
    expect(service.placement('phone')).toEqual(jasmine.objectContaining({ left: 16, top: 100 }));

    const maxX = 1600 - DOCK_WIDTH.phone;
    const maxY = 900 - Math.min(640, 900 - 96);
    service.move('phone', { x: maxX - 10, y: maxY - 10 });
    service.commit('phone');
    expect(service.isMoved('phone')).toBeFalse();
  });

  it('moves a panel from the keyboard, starting at its automatic position', () => {
    create();
    service.nudge('conversations', -24, 0, { x: 800, y: 200 });
    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ left: 776, top: 200 }),
    );
    service.nudge('conversations', 0, 24, { x: 0, y: 0 });
    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ left: 776, top: 224 }),
    );
  });

  it('opens or minimizes a dock with Alt+Shift+P and Alt+Shift+C', () => {
    create();
    const phone = { toggle: jasmine.createSpy('phone'), minimize: jasmine.createSpy() };
    const conversations = {
      toggle: jasmine.createSpy('conversations'),
      minimize: jasmine.createSpy(),
    };
    const unregister = service.register('phone', phone);
    service.register('conversations', conversations);

    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyP', altKey: true, shiftKey: true }),
    );
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyC', altKey: true, shiftKey: true }),
    );
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', altKey: true }));
    unregister();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyP', altKey: true, shiftKey: true }),
    );

    expect(phone.toggle).toHaveBeenCalledTimes(1);
    expect(conversations.toggle).toHaveBeenCalledTimes(1);
  });
});
