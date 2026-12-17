import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BehaviorSubject, of } from 'rxjs';

import { ApiService } from '../../../../../services/api.service';
import { AuthService } from '../../../../../services/auth.service';
import { DateTimeFormatService } from '../../../../../services/date-time-format.service';
import { NavAccessService } from '../../../../../services/nav-access.service';
import { SnackbarService } from '../../../../../services/snackbar.service';
import { VoipPabxCdrPage } from '../cdr';
import {
  SUMMARY_POLL_INTERVAL_MS,
  VoipPabxCdrSummaryDialogComponent,
} from './summary-dialog';

async function settle(fixture: ComponentFixture<unknown>) {
  TestBed.tick();
  await fixture.whenStable();
  TestBed.tick();
}

describe('VoipPabxCdrSummaryDialogComponent', () => {
  afterEach(() => {
    try {
      jasmine.clock().uninstall();
    } catch {
      // not installed
    }
  });

  function setup(apiMock: {
    get: jasmine.Spy;
    post: jasmine.Spy;
    delete: jasmine.Spy;
  }) {
    const dialogClose = jasmine.createSpy('close');
    const dialogOpen = jasmine.createSpy('open').and.returnValue({
      afterClosed: () => of(true),
    });
    const snackSuccess = jasmine.createSpy('success');
    const snackError = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      imports: [
        VoipPabxCdrSummaryDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              'voipPabx.callSummaryDisabled':
                'AI call summary is disabled for this PABX account. Enable it in the account "Alertas" tab.',
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ApiService, useValue: apiMock },
        { provide: MatDialogRef, useValue: { close: dialogClose } },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        { provide: SnackbarService, useValue: { success: snackSuccess, error: snackError } },
        {
          provide: DateTimeFormatService,
          useValue: { formatDateTime: (v: string) => v || '-' },
        },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            cdrUUID: 'cdr-123',
            pabxName: 'Matriz',
            callerNumber: '1001',
            destinationNumber: '1002',
            startedAt: '2026-12-17T10:00:00Z',
          },
        },
      ],
    }).overrideProvider(MatDialog, { useValue: { open: dialogOpen } });

    return { dialogOpen, snackSuccess, snackError };
  }

  it('transitions from none -> request -> poll -> done and toggles transcript', async () => {
    const get = jasmine
      .createSpy('get')
      .and.returnValues(
        Promise.resolve({ data: { item: { Status: 'none' } } }),
        Promise.resolve({
          data: {
            item: {
              Status: 'done',
              Outcome: 'Cliente solicitou retorno.',
              Summary: 'Chamada tratou de renovação.',
              FollowUps: ['Enviar proposta', 'Agendar retorno'],
              Transcript: 'Olá, gostaria de renovar.',
              AudioSeconds: 42,
            },
          },
        }),
      );
    const post = jasmine
      .createSpy('post')
      .and.resolveTo({ data: { item: { Status: 'pending' } } });
    const del = jasmine.createSpy('delete').and.resolveTo({});

    setup({ get, post, delete: del });
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxCdrSummaryDialogComponent);
    await settle(fixture);

    expect(get).toHaveBeenCalledWith('voip/pabx/cdrs/cdr-123/summary', { silent: true });
    expect(fixture.componentInstance.summaryData().status).toBe('none');

    const generateBtn = fixture.nativeElement.querySelector(
      '[data-action="generate-summary"]',
    ) as HTMLButtonElement;
    expect(generateBtn).not.toBeNull();
    jasmine.clock().install();
    generateBtn.click();
    await settle(fixture);

    expect(post).toHaveBeenCalledWith(
      'voip/pabx/cdrs/cdr-123/summary',
      {},
      { handledErrors: true },
    );
    expect(fixture.componentInstance.summaryData().status).toBe('pending');

    jasmine.clock().tick(SUMMARY_POLL_INTERVAL_MS);
    jasmine.clock().uninstall();
    await settle(fixture);

    expect(get).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.summaryData().status).toBe('done');
    expect(fixture.componentInstance.summaryData().outcome).toBe('Cliente solicitou retorno.');
    expect(fixture.componentInstance.summaryData().followUps).toEqual([
      'Enviar proposta',
      'Agendar retorno',
    ]);

    expect(fixture.nativeElement.querySelector('.summary-transcript')).toBeNull();
    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-action="toggle-transcript"]',
    ) as HTMLButtonElement;
    toggleBtn.click();
    await settle(fixture);
    expect(fixture.nativeElement.querySelector('.summary-transcript')?.textContent).toContain(
      'Olá, gostaria de renovar.',
    );
  });

  it('shows Alertas tab message on 409 VOIP_CALL_SUMMARY_DISABLED', async () => {
    const get = jasmine
      .createSpy('get')
      .and.resolveTo({ data: { item: { Status: 'none' } } });
    const post = jasmine.createSpy('post').and.rejectWith({
      status: 409,
      error: { code: 'VOIP_CALL_SUMMARY_DISABLED', message: 'Disabled' },
    });
    const del = jasmine.createSpy('delete').and.resolveTo({});

    setup({ get, post, delete: del });
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxCdrSummaryDialogComponent);
    await settle(fixture);

    await fixture.componentInstance.generate();
    await settle(fixture);

    expect(fixture.componentInstance.errorMessage()).toContain('Alertas');
  });

  it('deletes the summary after confirmation and resets to none', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: {
        item: {
          Status: 'done',
          Outcome: 'Resolvido',
          Summary: 'Resumo',
          FollowUps: [],
          Transcript: 'Texto',
        },
      },
    });
    const post = jasmine.createSpy('post').and.resolveTo({});
    const del = jasmine.createSpy('delete').and.resolveTo({});

    const { dialogOpen, snackSuccess } = setup({ get, post, delete: del });
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxCdrSummaryDialogComponent);
    await settle(fixture);

    await fixture.componentInstance.remove();
    await settle(fixture);

    expect(dialogOpen).toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith('voip/pabx/cdrs/cdr-123/summary', { handledErrors: true });
    expect(fixture.componentInstance.summaryData().status).toBe('none');
    expect(snackSuccess).toHaveBeenCalledWith('voipPabx.callSummaryDeleted');
  });
});

describe('VoipPabxCdrPage call summary integration', () => {
  it('shows Resumo com IA only on FreeSWITCH rows with recording and permission, and opens on ?summary=', async () => {
    const queryParamMap$ = new BehaviorSubject(convertToParamMap({ summary: 'cdr-auto' }));
    const dialogOpen = jasmine.createSpy('open');
    const get = jasmine
      .createSpy('get')
      .and.resolveTo({ data: { items: [], total: 0 } });

    TestBed.configureTestingModule({
      imports: [
        VoipPabxCdrPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ApiService, useValue: { get } },
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: () => true,
            sessionGeneration: () => 1,
            isMaster: () => false,
            user: () => ({ permissions: ['tenant.voip.pabx.cdr.recording.engine.read'] }),
          },
        },
        {
          provide: NavAccessService,
          useValue: {
            hasPermission: (perm: string) => perm === 'tenant.voip.pabx.cdr.recording.engine.read',
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParamMap: queryParamMap$.value },
          },
        },
      ],
    })
      .overrideComponent(VoipPabxCdrPage, { set: { template: '' } })
      .overrideProvider(MatDialog, { useValue: { open: dialogOpen } });

    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxCdrPage);
    await settle(fixture);

    expect(dialogOpen).toHaveBeenCalledWith(
      VoipPabxCdrSummaryDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ cdrUUID: 'cdr-auto' }),
      }),
    );

    const fsWithRec = { cdrUUID: '1', engine: 'freeswitch', recordingAvailable: true };
    const astWithRec = { cdrUUID: '2', engine: 'asterisk', recordingAvailable: true };
    const fsNoRec = { cdrUUID: '3', engine: 'freeswitch', recordingAvailable: false };

    expect(
      fixture.componentInstance.rowActions(fsWithRec).some((a) => a.key === 'view-call-summary'),
    ).toBeTrue();
    expect(
      fixture.componentInstance.rowActions(astWithRec).some((a) => a.key === 'view-call-summary'),
    ).toBeFalse();
    expect(
      fixture.componentInstance.rowActions(fsNoRec).some((a) => a.key === 'view-call-summary'),
    ).toBeFalse();
  });
});
