import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ApiService } from '../../services/api.service';
import { DockHost } from './dock-host';
import { DockLayoutService } from './dock-layout.service';

const panel = {
  visible: signal(true),
  toggle: jasmine.createSpy('toggle'),
  minimize: jasmine.createSpy('minimize'),
};

@Component({ selector: 'mns-test-dock', template: '<header>dock</header>' })
class TestDock extends DockHost {
  readonly dockId = 'phone' as const;
  readonly dock = panel;
}

describe('DockHost', () => {
  beforeEach(() => {
    localStorage.removeItem('mns.dockLayout.v1');
    panel.visible.set(true);
    panel.toggle.calls.reset();
    panel.minimize.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: ApiService,
          useValue: { get: () => Promise.resolve({ data: {} }), put: () => Promise.resolve({}) },
        },
      ],
    });
  });

  it('places the host, registers shortcuts and minimizes on Esc', async () => {
    const fixture = TestBed.createComponent(TestDock);
    fixture.detectChanges();
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.style.right).toBe('16px');
    expect(host.style.bottom).toBe('16px');

    TestBed.inject(DockLayoutService).onShortcut(
      new KeyboardEvent('keydown', { code: 'KeyP', altKey: true, shiftKey: true }),
    );
    expect(panel.toggle).toHaveBeenCalledTimes(1);

    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.minimize).toHaveBeenCalledTimes(1);

    fixture.destroy();
    TestBed.inject(DockLayoutService).onShortcut(
      new KeyboardEvent('keydown', { code: 'KeyP', altKey: true, shiftKey: true }),
    );
    expect(panel.toggle).toHaveBeenCalledTimes(1);
  });

  it('leaves the position to the full-screen sheet on handsets', async () => {
    const fixture = TestBed.createComponent(TestDock);
    fixture.componentRef.setInput('handset', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).style.right).toBe('');
  });
});
