import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { DashboardPageComponent } from '../dashboard/dashboard-page';
import { PageShellComponent } from './page-shell';
import { SettingsPageComponent } from './settings-page';

@Component({
  standalone: true,
  imports: [PageShellComponent, SettingsPageComponent, DashboardPageComponent],
  template: `
    <mns-page-shell title="shell.title.key" />
    <mns-settings-page title="settings.title.key" />
    <mns-dashboard-page title="dashboard.title.key" />
  `,
})
class HostComponent {}

describe('page title input', () => {
  it('does not leak the static title input as a native tooltip attribute', () => {
    TestBed.configureTestingModule({
      imports: [
        HostComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    for (const [selector, key] of [
      ['mns-page-shell', 'shell.title.key'],
      ['mns-settings-page', 'settings.title.key'],
      ['mns-dashboard-page', 'dashboard.title.key'],
    ]) {
      const host = root.querySelector(selector) as HTMLElement;
      expect(host.getAttribute('title')).withContext(selector).toBeNull();
      expect(host.querySelector('h1')?.textContent).withContext(selector).toContain(key);
    }
  });
});
