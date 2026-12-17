import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BehaviorSubject, of } from 'rxjs';

import { ApiService } from '../../../../services/api.service';
import { AuthService } from '../../../../services/auth.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { CONFIGURABLE_CRUD_EMBEDDED } from '../../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { VoipPabxAccountPage } from './account';
import {
  VoipPabxAnomaliesDialog,
  accountAnomaliesConfig,
} from './account-anomalies';
import { VoipPabxAccountAnomalySettingsTab } from './account-anomaly-settings-tab';

async function settle(fixture: ComponentFixture<unknown>) {
  TestBed.tick();
  await fixture.whenStable();
  TestBed.tick();
}

describe('VoipPabxAccountAnomalySettingsTab', () => {
  it('loads settings, saves updates, and translates AI feature unavailable 400', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: {
        item: {
          enabled: true,
          aiReview: false,
          callSummary: false,
          businessStart: '08:00:00',
          businessEnd: '18:30:00',
          businessDays: '1,2,3,4,5',
          internationalMax: 2,
          offHoursMax: 5,
          failureMinCalls: 20,
          failurePercent: 60,
          burstMinCalls: 30,
          burstMultiplier: 5,
        },
      },
    });
    const put = jasmine.createSpy('put').and.resolveTo({ data: { item: {} } });
    const snackSuccess = jasmine.createSpy('success');
    const snackError = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      imports: [
        VoipPabxAccountAnomalySettingsTab,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              'voipPabx.anomalyAiUnavailable': 'AI feature unavailable for this tenant.',
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: CONFIGURABLE_CRUD_EMBEDDED,
          useValue: {
            config: {
              endpoint: 'voip/pabx/accounts/acc-1/anomaly-settings',
              requestApi: { get, put },
            },
          },
        },
        { provide: ApiService, useValue: { get, put } },
        { provide: SnackbarService, useValue: { success: snackSuccess, error: snackError } },
      ],
    });

    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxAccountAnomalySettingsTab);
    const component = fixture.componentInstance;
    await settle(fixture);

    expect(get).toHaveBeenCalledWith('voip/pabx/accounts/acc-1/anomaly-settings');
    expect(component.form().enabled).toBeTrue();
    expect(component.form().callSummary).toBeFalse();
    expect(component.form().businessStart).toBe('08:00');
    expect(component.form().businessEnd).toBe('18:30');
    expect(component.form().businessDays).toEqual([1, 2, 3, 4, 5]);

    component.patchForm({ aiReview: true, callSummary: true, internationalMax: 4 });
    component.toggleDay(6, true);
    await component.save();

    expect(put).toHaveBeenCalledWith(
      'voip/pabx/accounts/acc-1/anomaly-settings',
      jasmine.objectContaining({
        enabled: true,
        aiReview: true,
        callSummary: true,
        businessStart: '08:00',
        businessEnd: '18:30',
        businessDays: [1, 2, 3, 4, 5, 6],
        internationalMax: 4,
      }),
      { handledErrors: true },
    );
    expect(snackSuccess).toHaveBeenCalledWith('voipPabx.anomalySettingsSaved');

    put.and.rejectWith({ status: 400, error: { message: 'AI feature unavailable' } });
    await component.save();

    expect(component.saveError()).toBe('AI feature unavailable for this tenant.');
    expect(snackError).toHaveBeenCalledWith('AI feature unavailable for this tenant.');
  });

  it('toggles callSummary via the Alertas slide-toggle', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: { item: { enabled: true, aiReview: false, callSummary: true } },
    });
    const put = jasmine.createSpy('put').and.resolveTo({
      data: { item: { enabled: true, aiReview: false, callSummary: false } },
    });

    TestBed.configureTestingModule({
      imports: [
        VoipPabxAccountAnomalySettingsTab,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ApiService, useValue: { get, put } },
        {
          provide: SnackbarService,
          useValue: { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') },
        },
      ],
    });

    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxAccountAnomalySettingsTab);
    fixture.componentRef.setInput('accountUUID', 'acc-1');
    await settle(fixture);

    expect(fixture.componentInstance.form().callSummary).toBeTrue();
    const toggle = fixture.nativeElement.querySelector('[data-field-key="callSummary"]');
    expect(toggle).not.toBeNull();
    fixture.componentInstance.patchForm({ callSummary: false });
    await fixture.componentInstance.save();

    expect(put).toHaveBeenCalledWith(
      'voip/pabx/accounts/acc-1/anomaly-settings',
      jasmine.objectContaining({ callSummary: false }),
      { handledErrors: true },
    );
  });
});

describe('VoipPabxAnomaliesDialog', () => {
  it('lists anomalies and updates status via PATCH on Reconhecer / Descartar / Reabrir', async () => {
    const anomalyRow = {
      VpyUUID: 'anom-1',
      Kind: 'international',
      WindowStart: '2026-12-16T10:00:00Z',
      WindowEnd: '2026-12-16T11:00:00Z',
      CallCount: 12,
      Threshold: 2,
      Baseline: null,
      TopPrefixes: JSON.stringify([{ prefix: '001415', calls: 9 }]),
      Status: 'open',
      AiStatus: 'done',
      AiRisk: 'high',
      AiSummary: 'Pico internacional incomum.',
    };
    const get = jasmine.createSpy('get').and.callFake(async (url: string) =>
      url.startsWith('voip/pabx/anomalies')
        ? { data: { items: [anomalyRow], total: 1 } }
        : { data: { value: 'UTC' } },
    );
    const patch = jasmine.createSpy('patch').and.resolveTo({ data: { ok: true } });
    const snackSuccess = jasmine.createSpy('success');

    TestBed.configureTestingModule({
      imports: [
        VoipPabxAnomaliesDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            ...accountAnomaliesConfig('acc-1', 'Matriz SP'),
            requestApi: { get, patch },
            collectionDialog: true,
            formOnly: false,
          },
        },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
        { provide: ApiService, useValue: { get, patch } },
        { provide: SnackbarService, useValue: { success: snackSuccess, error: jasmine.createSpy('error') } },
      ],
    }).overrideComponent(VoipPabxAnomaliesDialog, { set: { template: '' } });

    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxAnomaliesDialog);
    const dialog = fixture.componentInstance;
    await settle(fixture);

    const anomalyCalls = get.calls
      .allArgs()
      .map((args) => String(args[0]))
      .filter((url) => url.startsWith('voip/pabx/anomalies'));
    expect(anomalyCalls.length).toBeGreaterThan(0);
    expect(anomalyCalls[0]).toContain('accountUUID=acc-1');
    expect(dialog.rows().length).toBe(1);

    const actions = dialog.rowActions(anomalyRow);
    expect(actions.map((a) => a.key)).toEqual(['acknowledge', 'dismiss', 'reopen']);
    expect(actions.find((a) => a.key === 'acknowledge')?.visible?.(anomalyRow)).toBeTrue();
    expect(actions.find((a) => a.key === 'reopen')?.visible?.(anomalyRow)).toBeFalse();

    const cols = accountAnomaliesConfig('acc-1', 'Matriz SP').columns;
    const kindCol = cols.find((c) => c.id === 'kind')!;
    const callsCol = cols.find((c) => c.id === 'calls')!;
    const prefixCol = cols.find((c) => c.id === 'topPrefixes')!;
    const aiCol = cols.find((c) => c.id === 'aiRisk')!;
    const t = (key: string) => key;
    expect(kindCol.value?.(anomalyRow, t, {})).toBe('voipPabx.anomalyKind.international');
    expect(callsCol.value?.(anomalyRow, t, {})).toBe('12 (voipPabx.anomalyThreshold: 2)');
    expect(prefixCol.value?.(anomalyRow, t, {})).toBe('001415 (9)');
    expect(aiCol.value?.(anomalyRow, t, {})).toBe('voipPabx.anomalyAiRisk.high');
    expect(aiCol.detail?.(anomalyRow, t)).toBe('Pico internacional incomum.');

    await dialog.handleRowAction(actions[0], anomalyRow);
    expect(patch).toHaveBeenCalledWith('voip/pabx/anomalies/anom-1', { status: 'acknowledged' });
    expect(snackSuccess).toHaveBeenCalledWith('voipPabx.anomalyStatusUpdated');

    await dialog.handleRowAction(actions[1], anomalyRow);
    expect(patch).toHaveBeenCalledWith('voip/pabx/anomalies/anom-1', { status: 'dismissed' });

    await dialog.handleRowAction(actions[2], { ...anomalyRow, Status: 'acknowledged' });
    expect(patch).toHaveBeenCalledWith('voip/pabx/anomalies/anom-1', { status: 'open' });
  });
});

describe('VoipPabxAccountPage anomalies integration', () => {
  it('auto-opens the anomalies dialog when ?anomalies=<accountUUID> is present', async () => {
    const queryParamMap$ = new BehaviorSubject(convertToParamMap({ anomalies: 'acc-99' }));
    const openDialog = jasmine
      .createSpy('open')
      .and.returnValue({
        afterClosed: () => of(undefined),
        keydownEvents: () => of(),
        backdropClick: () => of(),
      });
    const get = jasmine.createSpy('get').and.resolveTo({ data: { items: [], total: 0 } });

    TestBed.configureTestingModule({
      imports: [
        VoipPabxAccountPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$.asObservable(), snapshot: { queryParamMap: queryParamMap$.value } } },
        { provide: ApiService, useValue: { get } },
        { provide: AuthService, useValue: { isLoggedIn: () => true, sessionGeneration: () => 1, user: () => ({ permissions: ['tenant.voip.pabx.accounts.all'] }) } },
      ],
    })
      .overrideComponent(VoipPabxAccountPage, { set: { template: '' } })
      .overrideProvider(MatDialog, { useValue: { open: openDialog } });

    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(VoipPabxAccountPage);
    const page = fixture.componentInstance;
    await settle(fixture);

    expect(openDialog).toHaveBeenCalledWith(
      VoipPabxAnomaliesDialog,
      jasmine.objectContaining({
        data: jasmine.objectContaining({
          endpoint: 'voip/pabx/anomalies',
          listQuery: { accountUUID: 'acc-99' },
        }),
      }),
    );

    expect(page.rowActions({ VpaUUID: 'acc-1' }).some((a) => a.key === 'anomalies')).toBeTrue();
    expect(page.relatedCollections().some((c) => c.key === 'anomalySettings')).toBeTrue();
  });
});
