import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ApiService } from '../../services/api.service';
import { DOCK_WIDTH, DockLayoutService } from './dock-layout.service';

describe('DockLayoutService', () => {
  const key = 'mns.dockLayout.v1';
  let service: DockLayoutService;
  let api: { get: jasmine.Spy; put: jasmine.Spy };

  function create() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: ApiService, useValue: api }],
    });
    service = TestBed.inject(DockLayoutService);
  }

  beforeEach(() => {
    localStorage.removeItem(key);
    localStorage.removeItem('mns.dockLayout.profile');
    api = {
      get: jasmine.createSpy('get').and.resolveTo({ data: {} }),
      put: jasmine.createSpy('put').and.resolveTo({}),
    };
    spyOnProperty(window, 'innerWidth').and.returnValue(1600);
    spyOnProperty(window, 'innerHeight').and.returnValue(900);
  });

  afterEach(() => {
    localStorage.removeItem(key);
    localStorage.removeItem('mns.dockLayout.profile');
  });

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

  it('takes the positions from the user profile', async () => {
    localStorage.setItem('mns.dockLayout.profile', '1');
    localStorage.setItem(key, JSON.stringify({ phone: { x: 5, y: 5 } }));
    api.get.and.resolveTo({ data: { conversations: { x: 300, y: 40 } } });
    create();
    await service.loadProfile();

    expect(api.get).toHaveBeenCalledWith('user/dock-layout', { silent: true });
    expect(service.isMoved('phone')).toBeFalse();
    expect(service.placement('conversations')).toEqual(
      jasmine.objectContaining({ left: 300, top: 40 }),
    );
    expect(JSON.parse(localStorage.getItem(key) ?? '{}')).toEqual({
      conversations: { x: 300, y: 40 },
    });
  });

  it('copies the browser positions to an empty profile once', async () => {
    localStorage.setItem(key, JSON.stringify({ phone: { x: 40, y: 60 } }));
    create();
    await service.loadProfile();

    expect(api.put).toHaveBeenCalledWith(
      'user/dock-layout',
      { phone: { x: 40, y: 60 } },
      { silent: true },
    );
    expect(localStorage.getItem('mns.dockLayout.profile')).toBe('1');
  });

  it('keeps the browser positions when the profile cannot be read', async () => {
    localStorage.setItem(key, JSON.stringify({ phone: { x: 40, y: 60 } }));
    api.get.and.rejectWith(new Error('offline'));
    create();
    await service.loadProfile();

    expect(service.placement('phone')).toEqual(jasmine.objectContaining({ left: 40, top: 60 }));
  });

  it('saves to the profile shortly after the last change', () => {
    jasmine.clock().install();
    try {
      create();
      service.nudge('phone', 24, 0, { x: 100, y: 100 });
      service.nudge('phone', 24, 0, { x: 100, y: 100 });
      expect(api.put).not.toHaveBeenCalled();
      jasmine.clock().tick(1000);
      expect(api.put).toHaveBeenCalledOnceWith(
        'user/dock-layout',
        { phone: { x: 148, y: 100 } },
        { silent: true },
      );
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
