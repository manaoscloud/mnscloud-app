import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject } from 'rxjs';

import { DateTimeFormatService } from '../../services/date-time-format.service';
import { SnackbarService } from '../../services/snackbar.service';
import {
  DataViewerDialogComponent,
  DataViewerDialogData,
  openDataViewerWhileLoading,
} from './data-viewer-dialog';

describe('DataViewerDialogComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DataViewerDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { 'viewer.loading': 'Loading data…', 'Section': 'Section' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: null },
        { provide: SnackbarService, useValue: { success: () => {}, error: () => {} } },
        { provide: DateTimeFormatService, useValue: { formatDateTime: () => '' } },
      ],
    }).compileComponents();
  });

  it('shows only the loading status until result data replaces the placeholder', async () => {
    const fixture = TestBed.createComponent(DataViewerDialogComponent);
    const component = fixture.componentInstance;
    component.setData({
      title: 'Title',
      loading: 'viewer.loading',
      sections: [{ title: 'Section', message: 'Ready' }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Loading data',
    );
    expect(fixture.nativeElement.querySelector('.data-viewer-section')).toBeNull();

    component.setData({ title: 'Title', sections: [{ title: 'Section', message: 'Ready' }] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.data-viewer-section')).not.toBeNull();
  });
});

describe('openDataViewerWhileLoading', () => {
  type FakeRef = MatDialogRef<unknown> & {
    closed: Subject<void>;
    componentInstance: { setData: jasmine.Spy };
  };

  function fakeDialog() {
    const closed = new Subject<void>();
    const ref = {
      afterClosed: () => closed.asObservable(),
      keydownEvents: () => new Subject<KeyboardEvent>().asObservable(),
      close: jasmine.createSpy('close').and.callFake(() => closed.next()),
      componentInstance: { setData: jasmine.createSpy('setData') },
      updateSize: () => {},
      updatePosition: () => {},
      closed,
    } as unknown as FakeRef;
    return { dialog: { open: () => ref } as unknown as MatDialog, ref };
  }

  const placeholder: DataViewerDialogData = { title: 'Loading', loading: 'viewer.loading' };
  const result: DataViewerDialogData = { title: 'Ready', sections: [] };

  it('sets result data and resolves true', async () => {
    const { dialog, ref } = fakeDialog();
    const resolved = await openDataViewerWhileLoading(dialog, placeholder, async () => result);
    expect(ref.componentInstance.setData).toHaveBeenCalledWith(result);
    expect(resolved).toBeTrue();
  });

  it('closes and resolves false for a null result', async () => {
    const { dialog, ref } = fakeDialog();
    expect(await openDataViewerWhileLoading(dialog, placeholder, async () => null)).toBeFalse();
    expect(ref.close).toHaveBeenCalled();
  });

  it('closes and rethrows a rejected load', async () => {
    const { dialog, ref } = fakeDialog();
    const error = new Error('failed');
    await expectAsync(
      openDataViewerWhileLoading(dialog, placeholder, async () => Promise.reject(error)),
    ).toBeRejectedWith(error);
    expect(ref.close).toHaveBeenCalled();
  });

  it('does not set data after the user closes the dialog', async () => {
    const { dialog, ref } = fakeDialog();
    let resolve!: (value: DataViewerDialogData) => void;
    const loading = new Promise<DataViewerDialogData>((done) => (resolve = done));
    const pending = openDataViewerWhileLoading(dialog, placeholder, () => loading);
    ref.closed.next();
    resolve(result);
    expect(await pending).toBeFalse();
    expect(ref.componentInstance.setData).not.toHaveBeenCalled();
  });
});
