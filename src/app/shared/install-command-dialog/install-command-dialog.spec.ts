import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { SnackbarService } from '../../services/snackbar.service';
import { SupportReportService } from '../../services/support-report.service';
import { InstallCommandDialogComponent } from './install-command-dialog';

describe('InstallCommandDialogComponent', () => {
  function setup(data: Record<string, unknown>) {
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);
    const dialogRef = jasmine.createSpyObj<MatDialogRef<unknown>>('MatDialogRef', ['close']);

    TestBed.configureTestingModule({
      imports: [
        InstallCommandDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: SnackbarService, useValue: snack },
        { provide: SupportReportService, useValue: {} },
      ],
    });

    const fixture = TestBed.createComponent(InstallCommandDialogComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, snack };
  }

  it('renders ordered parts with a copy button per part and optional secondary action', () => {
    const onSecondary = jasmine.createSpy('onSecondary');
    const { el } = setup({
      title: 'Enroll script',
      description: 'Paste in order',
      warning: 'Keep secret',
      parts: [
        { title: 'Part 1', command: '{ :put 1 }' },
        { title: 'Part 2', command: '{ :put 2 }' },
      ],
      secondaryAction: { label: 'Removal script', icon: 'delete_sweep', onClick: onSecondary },
    });

    const headers = Array.from(el.querySelectorAll('.install-command-part-header h3')).map(
      (node) => node.textContent?.trim(),
    );
    expect(headers).toEqual(['Part 1', 'Part 2']);
    const shells = Array.from(el.querySelectorAll('pre.install-command-shell')).map((node) =>
      node.textContent?.trim(),
    );
    expect(shells).toEqual(['{ :put 1 }', '{ :put 2 }']);
    expect(el.querySelectorAll('.install-command-part-header button').length).toBe(2);
    expect(el.querySelector('.primary-actions button')).toBeNull();

    const secondaryButtons = Array.from(
      el.querySelectorAll<HTMLButtonElement>('.secondary-actions button'),
    );
    expect(secondaryButtons.length).toBe(2);
    secondaryButtons[1].click();
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });

  it('keeps the single-command layout and primary copy button when parts are not provided', () => {
    const { el } = setup({
      title: 'Install',
      description: 'Run command',
      warning: 'One-time token',
      command: 'curl -fsSL https://example.com/install.sh | sh',
    });

    expect(el.querySelectorAll('.install-command-part-header').length).toBe(0);
    expect(el.querySelector('pre.install-command-shell')?.textContent?.trim()).toBe(
      'curl -fsSL https://example.com/install.sh | sh',
    );
    expect(el.querySelector('.primary-actions button')).not.toBeNull();
  });
});
