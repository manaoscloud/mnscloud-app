import { NO_ERRORS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import { ConfigurableCrudCollectionDialog } from '../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import { GlobalTableComponent } from '../../../shared/crud/configurable-crud/global-table';
import {
  aiErrorKey,
  assistRequestErrorKey,
  assistThinking,
  sessionCreateErrorText,
  settingsOf,
} from './remote-assistant';
import { SupportRemoteAssistantComponent } from './remote-assistant-panel';
import { SupportRemoteSettingsDialogComponent } from './remote-assistant-dialogs';
import { REMOTE_CONTEXT, remoteContext } from './remote-context';
import { SupportRemoteNewDialogComponent } from './remote-dialogs';
import {
  DEFAULT_SCOPE_BUDGET,
  aiAttachedCount,
  aiMeter,
  groupFitsCustomer,
  ineligibleReasonKey,
  perimeterDialogData,
  perimeterDialogSync,
  perimeterTableConfig,
  perimeterTableOf,
  scopeKindsFor,
  sessionScope,
  skippedReasonKey,
  skippedReasonKeys,
} from './remote-scope';
import { REMOTE_EVENT_KINDS, RemoteEvent } from './remote-session';

const ev = (seq: number, kind: string, data: Record<string, unknown> = {}): RemoteEvent => ({
  SreSeq: seq,
  SreKind: kind,
  SreData: data,
  SreDateCreated: '2026-12-07T12:00:00Z',
});

const TRANSLOCO = TranslocoTestingModule.forRoot({
  langs: { 'pt-BR': {} },
  translocoConfig: {
    availableLangs: ['pt-BR'],
    defaultLang: 'pt-BR',
    missingHandler: { logMissingKey: false },
  },
  preloadLangs: true,
});

describe('remote scope helpers', () => {
  it('offers the kinds that fit the chosen customer', () => {
    expect(scopeKindsFor(false)).toEqual(['devices', 'group', 'tenant_internal']);
    expect(scopeKindsFor(true)).toEqual(['devices', 'customer', 'group']);
  });

  it('keeps a group only inside the customer boundary', () => {
    const own = { NdgUUID: 'g1', RegCustomerRcuUUID: null };
    const customer = { NdgUUID: 'g2', RegCustomerRcuUUID: 'AAAA-BBBB' };
    expect(groupFitsCustomer(own, null)).toBeTrue();
    expect(groupFitsCustomer(own, 'aaaabbbb')).toBeFalse();
    expect(groupFitsCustomer(customer, 'aaaa-bbbb')).toBeTrue();
    expect(groupFitsCustomer(customer, null)).toBeFalse();
  });

  it('reads the session scope and the live AI meter', () => {
    const session = {
      SrsScopeKind: 'customer',
      SrsAiAutonomy: 'read',
      SrsAiBudgetCredits: '100.0000',
      SrsAiCreditsUsed: '40',
      SrsScopeSnapshotAt: '2026-12-07 10:00:00',
    };
    expect(sessionScope(session)).toEqual(
      jasmine.objectContaining({ kind: 'customer', scoped: true, budget: 100, used: 40 }),
    );
    expect(sessionScope({}).scoped).toBeFalse();
    expect(aiMeter(session, [])).toEqual({ used: 40, budget: 100, exhausted: false, percent: 40 });
    const exhausted = aiMeter(session, [
      ev(1, 'ai_reply', { aiCreditsUsed: 90, aiBudgetCredits: 100 }),
      ev(2, 'ai_budget_exhausted', { creditsUsed: 101, budgetCredits: 100 }),
    ]);
    expect(exhausted.exhausted).toBeTrue();
    expect(exhausted.percent).toBe(100);
    // A raise newer than the session record lifts the budget at once.
    const raised = aiMeter(session, [
      ev(2, 'ai_budget_exhausted', { creditsUsed: 101, budgetCredits: 100 }),
      ev(3, 'ai_budget_raised', { from: 100, to: 600 }),
    ]);
    expect(raised).toEqual(jasmine.objectContaining({ budget: 600, exhausted: false }));
    expect(aiMeter({}, []).budget).toBeNull();
    expect(
      aiAttachedCount([
        { SrdAttachedByAi: 1 },
        { SrdAttachedByAi: 0 },
        { SrdAttachedByAi: 1, SrdRemovedAt: '2026-12-07' },
      ]),
    ).toBe(1);
  });

  it('translates ineligibility and skipped device reasons', () => {
    expect(ineligibleReasonKey(null)).toBe('');
    expect(ineligibleReasonKey('created_after_snapshot')).toBe(
      'support.remote.scope.reason.created_after_snapshot',
    );
    expect(ineligibleReasonKey('other_owner')).toBe('support.remote.scope.reason.not_in_scope');
    expect(ineligibleReasonKey('strange')).toBe('support.remote.scope.reason.unknown');
    expect(
      skippedReasonKey({
        code: 'SUPPORT_REMOTE_DEVICE_OUT_OF_SCOPE',
        message: 'Network device is outside the session scope: remote_support_disabled',
      }),
    ).toBe('support.remote.scope.error.outOfScope.remote_support_disabled');
    expect(skippedReasonKey({ code: 'SUPPORT_REMOTE_SCOPE_LIMIT' })).toBe(
      'support.remote.scope.error.limit',
    );
    expect(
      skippedReasonKeys([
        { code: 'SUPPORT_REMOTE_DEVICE_NOT_FOUND' },
        { code: 'SUPPORT_REMOTE_DEVICE_NOT_FOUND' },
        { code: 'X' },
      ]),
    ).toEqual(['support.remote.scope.skipped.notFound', 'support.remote.scope.skipped.unknown']);
    expect(skippedReasonKeys(undefined)).toEqual([]);
  });

  it('knows the scope events and translates the scope error codes', () => {
    for (const kind of [
      'scope_set',
      'scope_refreshed',
      'ai_device_attached',
      'ai_budget_raised',
      'ai_budget_exhausted',
      'ai_stopped',
    ]) {
      expect(REMOTE_EVENT_KINDS as readonly string[]).toContain(kind);
    }
    expect(aiErrorKey('AI_STOPPED')).toBe('support.remote.ai.error.AI_STOPPED');
    expect(aiErrorKey('AI_SESSION_BUDGET_EXHAUSTED')).toBe(
      'support.remote.ai.error.AI_SESSION_BUDGET_EXHAUSTED',
    );
    expect(aiErrorKey('SUPPORT_REMOTE_SCOPE_DISABLED')).toBe('support.remote.scope.error.disabled');
    const failure = (code: string, status = 409, reason?: string) => ({
      status,
      error: { code, ...(reason ? { reason } : {}) },
    });
    const cases: [unknown, string][] = [
      [failure('AI_STOPPED'), 'support.remote.ai.error.AI_STOPPED'],
      [
        failure('AI_SESSION_BUDGET_EXHAUSTED'),
        'support.remote.ai.error.AI_SESSION_BUDGET_EXHAUSTED',
      ],
      [failure('SUPPORT_REMOTE_SCOPE_DISABLED', 403), 'support.remote.scope.error.disabled'],
      [failure('SUPPORT_REMOTE_ASSIST_BUSY'), 'support.remote.ai.busy'],
      [
        failure('SUPPORT_REMOTE_DEVICE_OUT_OF_SCOPE', 409, 'created_after_snapshot'),
        'support.remote.scope.error.outOfScope.created_after_snapshot',
      ],
      [failure('SUPPORT_REMOTE_DEVICE_OUT_OF_SCOPE'), 'support.remote.scope.error.outOfScope'],
      [
        failure('SUPPORT_REMOTE_CUSTOMER_REQUIRED', 422),
        'support.remote.scope.error.customerRequired',
      ],
      [failure('SUPPORT_REMOTE_SCOPE_LIMIT'), 'support.remote.scope.error.limit'],
      [failure('SUPPORT_REMOTE_SCOPE_IMMUTABLE'), 'support.remote.scope.error.immutable'],
      [failure('SUPPORT_REMOTE_SCOPE_NONE'), 'support.remote.scope.error.none'],
      [failure('NETWORK_DEVICE_GROUP_BOUNDARY', 422), 'support.remote.scope.error.groupBoundary'],
      [
        failure('NETWORK_DEVICE_GROUP_BOUNDARY_IMMUTABLE'),
        'support.remote.scope.error.groupBoundaryImmutable',
      ],
    ];
    for (const [error, key] of cases) expect(assistRequestErrorKey(error)).toBe(key);
  });

  it('ends "thinking" when the run is stopped', () => {
    const request = ev(5, 'ai_request', { runUUID: 'r1' });
    const session = { AssistRunUUID: 'r1', SrsLastEventSeq: 5 };
    expect(assistThinking(session, [request])).toBeTrue();
    expect(assistThinking(session, [request, ev(6, 'ai_stopped', { runUUID: 'r1' })])).toBeFalse();
  });

  it('reads the scope settings with safe defaults', () => {
    expect(settingsOf({})).toEqual(
      jasmine.objectContaining({
        scopeEnabled: false,
        scopeDefaultBudgetCredits: null,
        scopeMaxDevices: 50,
      }),
    );
    expect(
      settingsOf({ scopeEnabled: true, scopeDefaultBudgetCredits: 800, scopeMaxDevices: 120 }),
    ).toEqual(
      jasmine.objectContaining({
        scopeEnabled: true,
        scopeDefaultBudgetCredits: 800,
        scopeMaxDevices: 120,
      }),
    );
  });
});

type DialogSetup = {
  platform?: boolean;
  permissions?: string[];
  settings?: Record<string, unknown>;
  groups?: Record<string, unknown>[];
};

describe('remote new session AI scope', () => {
  let close: jasmine.Spy;
  let api: jasmine.SpyObj<ApiService>;

  async function open(setup: DialogSetup = {}) {
    const platform = setup.platform === true;
    const context = remoteContext(platform);
    close = jasmine.createSpy('close');
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.callFake(((url: string) => {
      if (url.endsWith('/settings')) return Promise.resolve({ data: setup.settings ?? {} });
      if (url.includes('/device-groups')) {
        return Promise.resolve({ data: { items: setup.groups ?? [] } });
      }
      return Promise.resolve({ data: { items: [], total: 0 } });
    }) as never);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SupportRemoteNewDialogComponent, TRANSLOCO],
      providers: [
        provideZonelessChangeDetection(),
        { provide: REMOTE_CONTEXT, useValue: context },
        { provide: MAT_DIALOG_DATA, useValue: { context, launch: { title: 'Rede lenta' } } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: ApiService, useValue: api },
        {
          provide: AuthService,
          useValue: {
            user: () => ({
              permissions:
                setup.permissions ??
                (platform ? ['platform.master.access'] : ['tenant.support.remote.sessions.write']),
            }),
          },
        },
      ],
    });
    TestBed.overrideComponent(SupportRemoteNewDialogComponent, {
      remove: { imports: [ReportProblemButtonComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
    const fixture = TestBed.createComponent(SupportRemoteNewDialogComponent);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return fixture;
  }

  const settingsCalls = () =>
    api.get.calls.allArgs().filter(([url]) => String(url).endsWith('/settings')).length;

  it('stays hidden without the scope permission and does not read the settings', async () => {
    const fixture = await open({ settings: { scopeEnabled: true } });
    expect(fixture.nativeElement.querySelector('.scope')).toBeNull();
    expect(settingsCalls()).toBe(0);
    fixture.componentInstance.submit();
    expect(close).toHaveBeenCalledWith({
      title: 'Rede lenta',
      level: 'n1',
      customerUUID: null,
      ticketUUID: null,
      deviceUUIDs: [],
    });
  });

  it('stays hidden while the tenant switch is off', async () => {
    const fixture = await open({
      permissions: ['tenant.support.remote.sessions.write', 'tenant.support.remote.scope'],
      settings: { scopeEnabled: false },
    });
    expect(settingsCalls()).toBe(1);
    expect(fixture.nativeElement.querySelector('.scope')).toBeNull();
  });

  it('asks for the warning confirmation and sends the scope with the default budget', async () => {
    const fixture = await open({
      permissions: ['tenant.support.remote.sessions.write', 'tenant.support.remote.scope'],
      settings: { scopeEnabled: true, scopeDefaultBudgetCredits: null, scopeMaxDevices: 30 },
    });
    const dialog = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('.scope')).not.toBeNull();
    // devices (default) keeps today's session: no warning and Create enabled.
    expect(fixture.nativeElement.querySelector('.scope-warning')).toBeNull();
    expect(dialog.kindOptions().map((option) => option.value)).toEqual([
      'devices',
      'group',
      'tenant_internal',
    ]);
    dialog.setKind('tenant_internal');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.scope-warning')).not.toBeNull();
    const create = fixture.nativeElement.querySelector('button.create') as HTMLButtonElement;
    expect(create.disabled).toBeTrue();
    dialog.submit();
    expect(close).not.toHaveBeenCalled();
    dialog.acknowledged.set(true);
    await fixture.whenStable();
    expect(create.disabled).toBeFalse();
    expect(dialog.budget()).toBe(DEFAULT_SCOPE_BUDGET);
    dialog.submit();
    expect(close).toHaveBeenCalledWith({
      title: 'Rede lenta',
      level: 'n1',
      customerUUID: null,
      ticketUUID: null,
      deviceUUIDs: [],
      scopeKind: 'tenant_internal',
      groupUUID: null,
      aiAutonomy: 'read',
      aiBudgetCredits: 500,
      scopeMaxDevices: 30,
    });
  });

  it('follows the customer: customer kind needs one, tenant_internal needs none', async () => {
    const fixture = await open({
      permissions: ['tenant.support.remote.sessions.write', 'tenant.support.remote.scope'],
      settings: { scopeEnabled: true, scopeDefaultBudgetCredits: 900 },
    });
    const dialog = fixture.componentInstance;
    expect(dialog.budget()).toBe(900);
    dialog.setKind('customer');
    expect(dialog.scopeKind()).toBe('devices');
    dialog.setCustomer('customer-a');
    expect(dialog.kindOptions().map((option) => option.value)).toEqual([
      'devices',
      'customer',
      'group',
    ]);
    dialog.setKind('customer');
    dialog.acknowledged.set(true);
    dialog.maxDevices.set(500);
    dialog.submit();
    expect(close).not.toHaveBeenCalled();
    dialog.maxDevices.set(10);
    dialog.autonomy.set('off');
    dialog.submit();
    expect(close).toHaveBeenCalledWith(
      jasmine.objectContaining({
        customerUUID: 'customer-a',
        scopeKind: 'customer',
        aiAutonomy: 'off',
        aiBudgetCredits: 900,
        scopeMaxDevices: 10,
      }),
    );
    // Removing the customer drops a customer scope back to the device list.
    dialog.setCustomer('');
    expect(dialog.scopeKind()).toBe('devices');
    expect(dialog.acknowledged()).toBeFalse();
  });

  it('lists only the groups of the customer boundary and requires one', async () => {
    const groupName = 'Core A';
    const fixture = await open({
      permissions: ['tenant.support.remote.sessions.write', 'tenant.support.remote.scope'],
      settings: { scopeEnabled: true },
      groups: [
        { NdgUUID: 'g-own', NdgName: 'POP Centro', RegCustomerRcuUUID: null },
        { NdgUUID: 'g-a', NdgName: groupName, RegCustomerRcuUUID: 'customer-a' },
      ],
    });
    const dialog = fixture.componentInstance;
    dialog.setCustomer('customer-a');
    dialog.setKind('group');
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    const groupCall = api.get.calls
      .allArgs()
      .map(([url]) => String(url))
      .find((url) => url.includes('/device-groups'));
    expect(groupCall).toContain('network/device-groups?');
    expect(groupCall).toContain('customerUUID=customer-a');
    expect(dialog.groupOptions().map((option) => option.value)).toEqual(['g-a']);
    expect(dialog.groupOptions()[0].label).toBe(groupName);
    dialog.acknowledged.set(true);
    dialog.submit();
    expect(close).not.toHaveBeenCalled();
    dialog.group.set('g-a');
    dialog.submit();
    expect(close).toHaveBeenCalledWith(
      jasmine.objectContaining({
        scopeKind: 'group',
        groupUUID: 'g-a',
        customerUUID: 'customer-a',
      }),
    );
  });

  it('is always available on the platform desk (no tenant switch)', async () => {
    const fixture = await open({ platform: true, settings: { scopeEnabled: false } });
    const dialog = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('.scope')).not.toBeNull();
    expect(dialog.kindOptions().map((option) => option.value)).toEqual([
      'devices',
      'group',
      'tenant_internal',
    ]);
    expect(
      api.get.calls
        .allArgs()
        .some(([url]) => String(url).startsWith('system/support/remote/settings')),
    ).toBeTrue();
  });
});

describe('remote assistant AI meter and stop', () => {
  let api: jasmine.SpyObj<ApiService>;

  async function render(inputs: Record<string, unknown>) {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [] } });
    api.post.and.resolveTo({ data: {} });
    api.put.and.resolveTo({ data: {} });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SupportRemoteAssistantComponent, TRANSLOCO],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: REMOTE_CONTEXT, useValue: remoteContext(false) },
        { provide: ApiService, useValue: api },
        {
          provide: AuthService,
          useValue: { user: () => ({ permissions: [] }), sessionGeneration: () => 1 },
        },
        {
          provide: SnackbarService,
          useValue: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning']),
        },
      ],
    });
    const fixture = TestBed.createComponent(SupportRemoteAssistantComponent);
    fixture.componentRef.setInput('sessionUUID', 's1');
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    await fixture.whenStable();
    return fixture;
  }

  const scopedSession = {
    SrsUUID: 's1',
    SrsScopeKind: 'customer',
    SrsAiAutonomy: 'read',
    SrsAiBudgetCredits: 100,
    SrsAiCreditsUsed: 30,
    SrsRevision: 4,
    SrsLastEventSeq: 5,
    AssistRunUUID: 'r1',
    SrsMode: 'copilot',
  };

  it('shows used / budget, the AI-attached count and stops a running AI', async () => {
    const fixture = await render({
      session: scopedSession,
      events: [ev(5, 'ai_request', { runUUID: 'r1' })],
      devices: [{ SrdAttachedByAi: 1 }, { SrdAttachedByAi: 0 }],
      technician: true,
      canStop: true,
    });
    const element = fixture.nativeElement as HTMLElement;
    const meter = element.querySelector('.ai-meter');
    expect(meter).not.toBeNull();
    expect(fixture.componentInstance.meter()).toEqual(
      jasmine.objectContaining({ used: 30, budget: 100, exhausted: false }),
    );
    expect(fixture.componentInstance.attachedCount()).toBe(1);
    expect(element.querySelector('.raise-budget')).toBeNull();
    const stop = element.querySelector('button.stop-ai') as HTMLButtonElement;
    expect(stop).not.toBeNull();
    stop.click();
    await fixture.whenStable();
    expect(api.post).toHaveBeenCalledWith(
      'support/remote/sessions/s1/assist/stop',
      {},
      {
        silent: true,
      },
    );
    // The ai_stopped event ends "thinking": the stop button goes away.
    fixture.componentRef.setInput('events', [
      ev(5, 'ai_request', { runUUID: 'r1' }),
      ev(6, 'ai_stopped', { runUUID: 'r1' }),
    ]);
    await fixture.whenStable();
    expect(element.querySelector('button.stop-ai')).toBeNull();
  });

  it('hides stop without the right and offers raising an exhausted budget', async () => {
    const fixture = await render({
      session: { ...scopedSession, SrsAiCreditsUsed: 100, AssistRunUUID: null },
      events: [ev(6, 'ai_request', { runUUID: 'r2' })],
      technician: false,
      canStop: false,
      canRaiseBudget: true,
    });
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.thinking()).toBeTrue();
    expect(element.querySelector('button.stop-ai')).toBeNull();
    expect(fixture.componentInstance.meter().exhausted).toBeTrue();
    expect(element.querySelector('.ai-meter.exhausted')).not.toBeNull();
    expect(element.querySelector('button.raise-budget')).not.toBeNull();
  });

  it('hides the meter on a plain session without budget', async () => {
    const fixture = await render({ session: { SrsUUID: 's1', SrsMode: 'copilot' }, events: [] });
    expect((fixture.nativeElement as HTMLElement).querySelector('.ai-meter')).toBeNull();
  });

  it('keeps Stop AI available for an autonomous session even when it is idle', async () => {
    const fixture = await render({
      session: { ...scopedSession, SrsMode: 'autonomous', AssistRunUUID: null },
      events: [],
      technician: true,
      canStop: true,
    });
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.thinking()).toBeFalse();
    const stop = element.querySelector('button.stop-ai') as HTMLButtonElement;
    expect(stop).not.toBeNull();
    stop.click();
    await fixture.whenStable();
    expect(api.post).toHaveBeenCalledWith(
      'support/remote/sessions/s1/assist/stop',
      {},
      { silent: true },
    );
  });

  it('renders the autonomous selector, counter and autonomous proposal badge', async () => {
    const fixture = await render({
      session: { ...scopedSession, SrsMode: 'autonomous', SrsAutoChanges: 4 },
      technician: true,
    });
    fixture.componentInstance.proposals.set([
      {
        SrpUUID: 'proposal-a',
        SrpTitle: 'Reversible change',
        SrpCommands: [],
        SrpVerify: [],
        SrpRollback: [],
        SrpSafeChange: 'routeros_safe_mode',
        SrpRisk: 'low',
        SrpStatus: 'applied',
        SrpRevision: 1,
        SrpAutonomous: 1,
      },
    ]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.autonomous-counter')?.textContent).toContain('support.remote.ai.autonomousCounter');
    expect(fixture.componentInstance.autonomousChanges()).toBe(4);
    expect(element.textContent).toContain('support.remote.proposal.autonomous');
  });

  it('disables autonomous mode when the tenant policy is off', async () => {
    const fixture = await render({
      session: { ...scopedSession, SrsMode: 'copilot' },
      technician: true,
    });
    fixture.componentInstance.autonomyEnabled.set(false);
    await fixture.whenStable();
    const toggle = fixture.nativeElement.querySelector(
      'mat-button-toggle[value="autonomous"]',
    ) as HTMLElement;
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('support.remote.ai.autonomyDisabled');
  });

  it('confirms autonomous mode with the console effective level for N2 and N3', async () => {
    for (const level of ['n2', 'n3']) {
      const fixture = await render({
        session: { ...scopedSession, SrsMode: 'copilot', SrsRevision: 8 },
        technician: true,
        effectiveLevel: level,
      });
      const component = fixture.componentInstance as any;
      const ask = spyOn(component, 'ask').and.resolveTo(true);
      await component.changeMode('autonomous');
      expect(ask).toHaveBeenCalledWith(
        jasmine.anything(),
        jasmine.objectContaining({
          message: jasmine.stringMatching(`support.remote.level.${level}`),
        }),
      );
    }
  });
});

describe('remote settings AI scope block', () => {
  let api: jasmine.SpyObj<ApiService>;
  let close: jasmine.Spy;

  async function open(settings: Record<string, unknown>) {
    const context = remoteContext(false);
    close = jasmine.createSpy('close');
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: settings });
    api.put.and.callFake(((url: string, body: Record<string, unknown>) =>
      Promise.resolve({
        data: { ...settings, revision: Number(body['revision']) + 1 },
      })) as never);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SupportRemoteSettingsDialogComponent, TRANSLOCO],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: { context } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: ApiService, useValue: api },
        {
          provide: SnackbarService,
          useValue: jasmine.createSpyObj('SnackbarService', ['success', 'error']),
        },
      ],
    });
    TestBed.overrideComponent(SupportRemoteSettingsDialogComponent, {
      remove: { imports: [ReportProblemButtonComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
    const fixture = TestBed.createComponent(SupportRemoteSettingsDialogComponent);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return fixture;
  }

  const base = {
    commentPrefix: null,
    effectivePrefix: 'ACME',
    customerApprovalRequired: false,
    revision: 3,
    scopeEnabled: false,
    scopeDefaultBudgetCredits: null,
    scopeMaxDevices: 50,
  };
  const scopePuts = () =>
    api.put.calls.allArgs().filter(([url]) => String(url).endsWith('/settings/scope'));

  it('proposes 500 credits and leaves the scope alone when nothing changed', async () => {
    const fixture = await open(base);
    const dialog = fixture.componentInstance;
    expect(dialog.scopeBudget()).toBe(500);
    expect(dialog.scopeMaxDevices()).toBe(50);
    expect((fixture.nativeElement as HTMLElement).querySelector('.scope-warning')).not.toBeNull();
    await dialog.save();
    expect(scopePuts().length).toBe(0);
    expect(close).toHaveBeenCalled();
  });

  it('saves the switch, budget and limit with the latest revision', async () => {
    const fixture = await open(base);
    const dialog = fixture.componentInstance;
    dialog.scopeEnabled.set(true);
    dialog.scopeBudget.set(800);
    dialog.scopeMaxDevices.set(300);
    await dialog.save();
    expect(scopePuts().length).toBe(0);
    dialog.scopeMaxDevices.set(120);
    await dialog.save();
    const [call] = scopePuts();
    expect(call[1]).toEqual({
      enabled: true,
      defaultBudgetCredits: 800,
      maxDevices: 120,
      revision: 4,
    });
  });
});

describe('remote session create errors', () => {
  it('shows the translated scope code, else the API message, else the generic failure', () => {
    expect(
      sessionCreateErrorText({ status: 409, error: { code: 'SUPPORT_REMOTE_SCOPE_LIMIT' } }),
    ).toBe('support.remote.scope.error.limit');
    expect(
      sessionCreateErrorText({ status: 422, error: { code: 'OTHER', error: 'Ticket is closed' } }),
    ).toBe('Ticket is closed');
    expect(sessionCreateErrorText({ status: 400, error: { message: 'Invalid level' } })).toBe(
      'Invalid level',
    );
    expect(sessionCreateErrorText({ status: 500, error: 'Bad gateway' })).toBe(
      'support.remote.new.failed',
    );
    expect(sessionCreateErrorText(null)).toBe('support.remote.new.failed');
  });
});

describe('remote perimeter table', () => {
  const SESSION = '55555555-5555-4555-8555-555555555555';
  const scoped = (extra: Record<string, unknown> = {}) => ({
    SrsUUID: SESSION,
    SrsScopeKind: 'customer',
    ...extra,
  });

  it('fits the perimeter in six compact columns with labels instead of codes', () => {
    const labels: Record<string, string> = {
      'network.deviceClass.router': 'Roteador',
      'support.remote.scope.reason.not_in_scope': 'Fora do escopo',
    };
    const t = (key: string) => labels[key] ?? key;
    const typeLabel = (code: unknown) =>
      code === 'mikrotik_routeros' ? 'MikroTik RouterOS' : String(code ?? '');
    const config = perimeterTableConfig('support/remote', SESSION, typeLabel);
    // Site is the device second line; adapter, model and version share one column; no path.
    expect(config.columns.map((column) => column.id)).toEqual([
      'name',
      'role',
      'model',
      'attached',
      'reason',
    ]);
    expect(config.columns.some((column) => column.optional)).toBeFalse();
    const column = (id: string) => config.columns.find((item) => item.id === id)!;
    expect(column('name').width).toBe('md');
    expect(column('role').width).toBe('xs');
    expect(column('model').width).toBe('sm');
    expect(column('reason').width).toBe('md');
    const row = {
      NwdUUID: 'd1',
      NwdName: 'core-1',
      SiteName: 'POP Centro',
      NwdDeviceClass: 'router',
      NwdVendorType: 'mikrotik_routeros',
      NwdModel: 'CCR2004',
      NwdOsVersion: '7.24',
      Attached: 0,
      IneligibleReason: 'not_in_scope',
    };
    expect(column('name').detail!(row, t)).toBe('POP Centro');
    expect(column('role').value!(row, t, {})).toBe('Roteador');
    expect(column('model').value!(row, t, {})).toBe('MikroTik RouterOS · CCR2004 · 7.24');
    expect(column('model').value!({ ...row, NwdVendorType: '', NwdOsVersion: null }, t, {})).toBe(
      'CCR2004',
    );
    expect(column('reason').value!(row, t, {})).toBe('Fora do escopo');
    // Unknown class codes and adapters still show the code until a label exists or loads.
    expect(column('role').value!({ ...row, NwdDeviceClass: 'pdu' }, t, {})).toBe('pdu');
    expect(perimeterTableConfig('support/remote', SESSION).columns[2].value!(row, t, {})).toBe(
      'mikrotik_routeros · CCR2004 · 7.24',
    );
  });

  it('keeps the same table across session reloads and rebuilds only on a perimeter event', () => {
    const session = signal<Record<string, unknown> | null>(scoped());
    const version = signal(0);
    const table = perimeterTableOf('support/remote', session, version);
    const first = table();
    expect(first?.endpoint).toBe(`support/remote/sessions/${SESSION}/scope`);

    // AI reply, budget...: a new session record with the same UUID and scope.
    session.set(scoped({ SrsAiCreditsUsed: 12, AssistRunUUID: 'run' }));
    expect(table()).toBe(first);

    // ai_device_attached bumps the version once: one new table, one fetch.
    version.update((value) => value + 1);
    const second = table();
    expect(second).not.toBe(first);
    session.set(scoped({ SrsAiCreditsUsed: 13 }));
    expect(table()).toBe(second);

    session.set({ SrsUUID: SESSION, SrsScopeKind: 'devices' });
    expect(table()).toBeNull();
  });

  it('opens the perimeter as a read-only collection dialog that follows the console table', () => {
    const session = signal<Record<string, unknown> | null>(scoped());
    const version = signal(0);
    const table = perimeterTableOf('support/remote', session, version);
    const opened = table()!;
    const data = perimeterDialogData(opened);
    expect(data.collectionDialog).toBeTrue();
    expect(data.formOnly).toBeFalse();
    expect(data.readOnly).toBeTrue();
    expect(data.searchEnabled).toBeTrue();
    expect(data.searchParam).toBe('query');
    expect(data.endpoint).toBe(`support/remote/sessions/${SESSION}/scope`);
    expect(data.pageTitle).toBe('support.remote.scope.perimeter');
    expect(data.pageDescription).toBe('support.remote.scope.perimeterHelp');

    // Session reloads keep the dialog; a perimeter event reloads it; another session closes it.
    session.set(scoped({ SrsAiCreditsUsed: 4 }));
    expect(perimeterDialogSync(opened, table())).toBe('keep');
    version.update((value) => value + 1);
    expect(perimeterDialogSync(opened, table())).toBe('reload');
    session.set(scoped({ SrsUUID: '66666666-6666-4666-8666-666666666666' }));
    expect(perimeterDialogSync(opened, table())).toBe('close');
    session.set({ SrsUUID: SESSION, SrsScopeKind: 'devices' });
    expect(perimeterDialogSync(opened, table())).toBe('close');
  });

  it('renders the perimeter dialog with its title, search and report problem', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);
    const close = jasmine.createSpy('close');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: ConfigurableCrudCollectionDialog,
        api,
        snackbar: snack,
        providers: [
          {
            provide: MAT_DIALOG_DATA,
            useValue: perimeterDialogData(perimeterTableConfig('support/remote', SESSION)),
          },
          { provide: MatDialogRef, useValue: { close } },
        ],
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(ConfigurableCrudCollectionDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.dialog-header h2')?.textContent).toContain(
      'support.remote.scope.perimeter',
    );
    expect(root.querySelector('.dialog-header mns-report-problem-button')).not.toBeNull();
    expect(root.querySelector('.read-only-search input')).not.toBeNull();
    const urls = api.get.calls.allArgs().map(([url]) => String(url));
    expect(
      urls.some((url) => url.startsWith(`support/remote/sessions/${SESSION}/scope`)),
    ).toBeTrue();
    (root.querySelector('.form-actions .secondary-actions button') as HTMLButtonElement).click();
    expect(close).toHaveBeenCalled();
  });

  it('searches the perimeter on the server with query', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: GlobalTableComponent, api, snackbar: snack }),
    ).compileComponents();
    const fixture = TestBed.createComponent(GlobalTableComponent);
    fixture.componentRef.setInput('config', perimeterTableConfig('support/remote', SESSION));
    fixture.componentRef.setInput('remote', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      '.read-only-search input',
    ) as HTMLInputElement | null;
    expect(input).withContext('read-only search box').not.toBeNull();
    input!.value = 'olt';
    input!.dispatchEvent(new Event('input'));
    input!.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    fixture.detectChanges();
    await fixture.whenStable();

    const urls = api.get.calls.allArgs().map(([url]) => String(url));
    expect(
      urls.some((url) => url.startsWith(`support/remote/sessions/${SESSION}/scope`)),
    ).toBeTrue();
    expect(urls.some((url) => url.includes('query=olt')))
      .withContext(urls.join('\n'))
      .toBeTrue();
  });

  it('keeps other read-only tables without a search box', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: GlobalTableComponent, api, snackbar: snack }),
    ).compileComponents();
    const fixture = TestBed.createComponent(GlobalTableComponent);
    const { searchEnabled: _search, ...config } = perimeterTableConfig('support/remote', SESSION);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('remote', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.read-only-search')).toBeNull();
    expect(fixture.nativeElement.querySelector('input[matinput]')).toBeNull();
  });
});
