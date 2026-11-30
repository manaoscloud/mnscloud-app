import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { DeviceConsoleConfirmDialogComponent } from './device-console-confirm-dialog';
import { DeviceConsoleVerdict } from './device-console-session';

describe('DeviceConsoleConfirmDialogComponent', () => {
  const dict: Record<string, string> = {
    'network.console.screenLine': 'Linha na tela',
    'network.console.typedKeys': 'Teclas digitadas',
  };

  async function render(verdict: Partial<DeviceConsoleVerdict>): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [
        DeviceConsoleConfirmDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { pt: dict },
          translocoConfig: { availableLangs: ['pt'], defaultLang: 'pt' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            deviceName: 'RB-TESTE',
            verdict: {
              id: 'v1',
              line: '/system/identity/set name=X',
              commandClass: 'write_low',
              unknown: false,
              requires: 'confirm',
              step: 1,
              expiresInSeconds: 120,
              ...verdict,
            },
          },
        },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
      ],
    })
      .overrideComponent(DeviceConsoleConfirmDialogComponent, {
        remove: { imports: [ReportProblemButtonComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();
    const fixture = TestBed.createComponent(DeviceConsoleConfirmDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows the screen line and the typed keys when they differ', async () => {
    const el = await render({ typed: '/sysidentset name=X' });
    const blocks = Array.from(el.querySelectorAll('pre.command')).map((p) => p.textContent?.trim());
    expect(blocks).toEqual(['/system/identity/set name=X', '/sysidentset name=X']);
    expect(el.textContent).toContain('Linha na tela');
    expect(el.textContent).toContain('Teclas digitadas');
  });

  it('shows only the line when no typed keys are sent', async () => {
    const el = await render({});
    expect(el.querySelectorAll('pre.command').length).toBe(1);
    expect(el.textContent).not.toContain('Teclas digitadas');
  });
});
