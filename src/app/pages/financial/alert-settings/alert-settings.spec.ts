import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FinancialAlertSettingsPage,
  buildAlertSettingsPayload,
  readAlertSettings,
} from './alert-settings';
import {
  FinancialDashboardDigestComponent,
  buildDashboardDigestPayload,
  readDashboardDigest,
} from './dashboard-digest';
import {
  FinancialReminderStepsComponent,
  financialReminderStepsConfig,
  formatReminderOffsetDays,
} from './reminder-steps';

describe('FinancialAlertSettingsPage', () => {
  async function setup(
    getResponse = {
      FasUUID: 'fas-1',
      UserUsrUUID: 'usr-1',
      RegWorkspaceRwkUUID: 'rwk-1',
      FasDelinquencyThresholdPercent: 15,
      FasNegativeBalanceAlertEnabled: 1,
      FasOverdueAlertEnabled: 1,
      FasRemindersEnabled: 1,
      FasSenderReplyTo: 'billing@example.com',
    },
    canReadDashboard = true,
  ) {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'put']);
    api.get.and.callFake((async (url: string) => {
      if (url === 'financial/dashboard-digest') {
        return {
          data: {
            FdsUUID: 'fds-1',
            FdsLocale: 'pt-BR',
            FdsTimeZone: 'America/Sao_Paulo',
            FdsWeekday: 1,
            FdsLocalTime: '08:30:00',
            FdsStatus: 'active',
            FdsNextDueAt: '2026-12-21T11:30:00.000Z',
          },
        };
      }
      return { data: getResponse };
    }) as unknown as ApiService['get']);
    api.put.and.callFake((async (url: string, body: unknown) => {
      if (url === 'financial/dashboard-digest') {
        const b = body as Record<string, unknown>;
        return {
          data: {
            FdsUUID: 'fds-1',
            FdsLocale: b['locale'],
            FdsTimeZone: b['timeZone'],
            FdsWeekday: b['weekday'],
            FdsLocalTime: b['localTime'],
            FdsStatus: b['status'],
            FdsNextDueAt: '2026-12-22T12:00:00.000Z',
          },
        };
      }
      return { data: getResponse };
    }) as unknown as ApiService['put']);
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);

    await TestBed.configureTestingModule({
      imports: [
        FinancialAlertSettingsPage,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: {
            availableLangs: ['en-US'],
            defaultLang: 'en-US',
            missingHandler: { logMissingKey: false },
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        {
          provide: AuthService,
          useValue: {
            user: signal({
              permissions: canReadDashboard ? ['tenant.financial.dashboard.read'] : [],
            }),
            isLoggedIn: () => true,
            sessionGeneration: signal(1),
          },
        },
        { provide: SnackbarService, useValue: snack },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FinancialAlertSettingsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, snack };
  }

  it('loads alert settings and maps form fields cleanly', async () => {
    const { component, api } = await setup();
    expect(api.get).toHaveBeenCalledWith('financial/alert-settings');
    expect(component.dirty()).toBeFalse();
    expect(component.valid()).toBeTrue();
    expect(component.model()).toEqual({
      delinquencyThresholdPercent: 15,
      negativeBalanceAlertEnabled: '1',
      overdueAlertEnabled: '1',
      remindersEnabled: '1',
      senderReplyTo: 'billing@example.com',
    });
  });

  it('validates threshold bounds (0..100) and optional reply-to e-mail', async () => {
    const { component } = await setup();
    component.model.update((m) => ({ ...m, delinquencyThresholdPercent: 105 }));
    expect(component.valid()).toBeFalse();

    component.model.update((m) => ({
      ...m,
      delinquencyThresholdPercent: 20,
      senderReplyTo: 'not-an-email',
    }));
    expect(component.valid()).toBeFalse();

    component.model.update((m) => ({ ...m, senderReplyTo: '   ' }));
    expect(component.valid()).toBeTrue();
  });

  it('supports cancel and saves normalized payload via PUT financial/alert-settings', async () => {
    const { component, api, snack } = await setup();
    component.model.update((m) => ({
      ...m,
      delinquencyThresholdPercent: 25,
      remindersEnabled: '0',
      senderReplyTo: '',
    }));
    expect(component.dirty()).toBeTrue();

    component.cancel();
    expect(component.dirty()).toBeFalse();
    expect(component.model().delinquencyThresholdPercent).toBe(15);

    component.model.update((m) => ({
      ...m,
      delinquencyThresholdPercent: 25,
      remindersEnabled: '0',
      senderReplyTo: '  finance@example.com  ',
    }));
    await component.save();

    expect(api.put).toHaveBeenCalledWith('financial/alert-settings', {
      delinquencyThresholdPercent: 25,
      negativeBalanceAlertEnabled: 1,
      overdueAlertEnabled: 1,
      remindersEnabled: 0,
      senderReplyTo: 'finance@example.com',
    });
    expect(snack.success).toHaveBeenCalled();
  });

  it('maps empty settings and null reply-to in helpers', () => {
    expect(readAlertSettings(null).delinquencyThresholdPercent).toBe(10);
    expect(
      buildAlertSettingsPayload({
        delinquencyThresholdPercent: 0,
        negativeBalanceAlertEnabled: '0',
        overdueAlertEnabled: '1',
        remindersEnabled: '0',
        senderReplyTo: '   ',
      }),
    ).toEqual({
      delinquencyThresholdPercent: 0,
      negativeBalanceAlertEnabled: 0,
      overdueAlertEnabled: 1,
      remindersEnabled: 0,
      senderReplyTo: null,
    });
  });

  it('hides the weekly digest tab when tenant.financial.dashboard.read is missing', async () => {
    const { component } = await setup(undefined, false);
    expect(component.canReadDashboardDigest()).toBeFalse();
    expect(component.digestTab()).toBeUndefined();
  });

  it('loads, validates, cancels and saves the weekly digest tab', async () => {
    const { component, api, snack } = await setup();
    expect(component.canReadDashboardDigest()).toBeTrue();
    const digest = component.digestTab() as FinancialDashboardDigestComponent;
    expect(digest).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('financial/dashboard-digest');
    expect(digest.model()).toEqual({
      enabled: '1',
      weekday: '1',
      localTime: '08:30',
      timeZone: 'America/Sao_Paulo',
      locale: 'pt-BR',
    });
    expect(digest.nextDeliveryDisplay()).not.toBe('—');

    digest.model.update((m) => ({ ...m, localTime: '99:99' }));
    expect(digest.valid()).toBeFalse();
    digest.model.update((m) => ({ ...m, localTime: '09:00', timeZone: 'Invalid/Zone' }));
    expect(digest.valid()).toBeFalse();

    component.cancel();
    expect(digest.dirty()).toBeFalse();
    expect(digest.model().localTime).toBe('08:30');

    digest.model.update((m) => ({ ...m, weekday: '5', localTime: '09:15', locale: 'en' }));
    expect(component.dirty()).toBeTrue();
    await component.save();

    expect(api.put).toHaveBeenCalledWith('financial/dashboard-digest', {
      locale: 'en',
      timeZone: 'America/Sao_Paulo',
      weekday: 5,
      localTime: '09:15',
      status: 'active',
    });
    expect(snack.success).toHaveBeenCalled();

    expect(readDashboardDigest(null, 'es-ES', 'Europe/Madrid')).toEqual({
      enabled: '0',
      weekday: '1',
      localTime: '08:00',
      timeZone: 'Europe/Madrid',
      locale: 'es',
    });
    expect(
      buildDashboardDigestPayload({
        enabled: '0',
        weekday: '3',
        localTime: '07:45',
        timeZone: 'America/Sao_Paulo',
        locale: 'pt-BR',
      }),
    ).toEqual({
      locale: 'pt-BR',
      timeZone: 'America/Sao_Paulo',
      weekday: 3,
      localTime: '07:45',
      status: 'paused',
    });
  });
});

describe('FinancialReminderStepsComponent', () => {
  it('defines canonical columns, fields, bulkDelete and payload', () => {
    expect(financialReminderStepsConfig.endpoint).toBe('financial/reminder-steps');
    expect(financialReminderStepsConfig.uuidField).toBe('FrsUUID');
    expect(financialReminderStepsConfig.bulkDelete).toBeTrue();
    expect(financialReminderStepsConfig.columns.map((c) => c.field)).toEqual([
      'FrsOffsetDays',
      'FrsChannel',
      'FrsActive',
    ]);
    expect(
      financialReminderStepsConfig.payload?.({ offsetDays: -3, channel: 'email', active: 1 }, false),
    ).toEqual({
      offsetDays: -3,
      channel: 'email',
      active: 1,
    });
    const t = (key: string, params?: Record<string, unknown>) =>
      params?.['days'] !== undefined ? `${key}:${params['days']}` : key;
    expect(formatReminderOffsetDays(0, t)).toBe('financial.alert_settings.step.on_due_date');
    expect(formatReminderOffsetDays(-5, t)).toBe('financial.alert_settings.step.days_before:5');
    expect(formatReminderOffsetDays(15, t)).toBe('financial.alert_settings.step.days_after:15');
  });

  it('loads reminder steps table rows from financial/reminder-steps', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({
      data: {
        items: [{ FrsUUID: 'step-1', FrsOffsetDays: -3, FrsChannel: 'email', FrsActive: 1 }],
        total: 1,
      },
    });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialReminderStepsComponent,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialReminderStepsComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(api.get).toHaveBeenCalled();
    expect(fixture.componentInstance.rows().length).toBe(1);
  });
});
