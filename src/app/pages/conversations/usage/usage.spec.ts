import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { TenantService } from '../../../services/tenant.service';
import { GlobalTableComponent } from '../../../shared/crud/configurable-crud/global-table';
import { ConversationUsage, ConversationUsageService, usageMonths } from './usage.service';
import { ConversationsUsagePage } from './usage';

@Component({ selector: 'mns-global-table', template: '', standalone: true })
class TableStub {
  readonly config = input<unknown>();
  readonly rows = input<unknown>();
  readonly loading = input(false);
}

const emptyReport: ConversationUsage = {
  month: '2026-12',
  from: '2026-12-01T00:00:00Z',
  to: '2027-01-01T00:00:00Z',
  totals: {
    inboundMessages: 0,
    outboundAgentMessages: 0,
    outboundBotMessages: 0,
    internalNotes: 0,
    conversations: 0,
    newConversations: 0,
    activeMembers: 0,
  },
  rows: [],
  members: [],
};

describe('ConversationUsageService', () => {
  it('sends month and optional account query parameters through ApiService', async () => {
    const api = {
      get: jasmine.createSpy('get').and.callFake(async (path: string) =>
        path.startsWith('conversations/accounts')
          ? {
              data: {
                items: [{ CvaUUID: 'a', CvaName: 'Team' }],
                total: 120,
                limit: 50,
                offset: 50,
              },
            }
          : { data: emptyReport },
      ),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    const service = TestBed.inject(ConversationUsageService);
    expect(await service.summary('2026-12')).toBe(emptyReport);
    expect(api.get).toHaveBeenCalledWith('conversations/usage?month=2026-12', { timeout: 30000 });
    await service.summary('2026-11', '01234567-89ab-cdef-0123-456789abcdef');
    expect(api.get).toHaveBeenCalledWith(
      'conversations/usage?month=2026-11&accountUUID=01234567-89ab-cdef-0123-456789abcdef',
      { timeout: 30000 },
    );
    expect(await service.accounts('Team & support', 50)).toEqual({
      items: [{ CvaUUID: 'a', CvaName: 'Team' }],
      total: 120,
    });
    expect(api.get).toHaveBeenCalledWith(
      'conversations/accounts?search=Team+%26+support&limit=50&offset=50',
      { timeout: 30000 },
    );
  });
  it('offers exactly twelve UTC months across year and local month boundaries', () => {
    const options = usageMonths(new Date('2026-12-31T23:30:00-03:00'), 'pt-BR');
    expect(options.length).toBe(12);
    expect(options[0].value).toBe('2027-01');
    expect(options[11].value).toBe('2026-02');
    expect(options[0].label).toContain('janeiro');
    expect(options.every((option) => option.label.endsWith('(UTC)'))).toBeTrue();
  });
});

describe('ConversationsUsagePage', () => {
  const tenant = signal({ EnvironmentUUID: 'tenant-a' });
  let summary: jasmine.Spy;
  beforeEach(() => {
    tenant.set({ EnvironmentUUID: 'tenant-a' });
    summary = jasmine.createSpy('summary').and.resolveTo(emptyReport);
    TestBed.configureTestingModule({
      imports: [
        ConversationsUsagePage,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': { 'conversationUsage.empty': 'No usage in this month.' } },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: ConversationUsageService,
          useValue: {
            summary,
            accounts: jasmine.createSpy('accounts').and.resolveTo({ items: [], total: 0 }),
          },
        },
        {
          provide: AuthService,
          useValue: { user: signal({ uuid: 'staff' }), sessionGeneration: signal(1) },
        },
        { provide: TenantService, useValue: { selectedTenant: tenant } },
      ],
    }).overrideComponent(ConversationsUsagePage, {
      remove: { imports: [GlobalTableComponent] },
      add: { imports: [TableStub] },
    });
  });
  async function render() {
    const fixture = TestBed.createComponent(ConversationsUsagePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }
  it('renders all seven API totals and retains the members table in an empty month', async () => {
    summary.and.resolveTo({
      ...emptyReport,
      totals: {
        inboundMessages: 12,
        outboundAgentMessages: 8,
        outboundBotMessages: 6,
        internalNotes: 3,
        conversations: 5,
        newConversations: 2,
        activeMembers: 4,
      },
      members: [{ accountUUID: 'a', accountName: 'Team', activeMembers: 4 }],
    });
    const fixture = await render();
    const values = [...fixture.nativeElement.querySelectorAll('.dashboard-metric-value')].map(
      (element: any) => element.textContent.trim(),
    );
    expect(values).toEqual(['12', '8', '6', '3', '5', '2', '4']);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain(
      'No usage in this month.',
    );
    expect(fixture.nativeElement.querySelectorAll('mns-global-table').length).toBe(2);
    expect(fixture.componentInstance.members()[0]['activeMembers']).toBe(4);
  });
  it('renders usage rows and no empty message for a nonempty report', async () => {
    summary.and.resolveTo({
      ...emptyReport,
      rows: [
        {
          ...emptyReport.totals,
          accountUUID: null,
          accountName: null,
          connectionUUID: 'channel',
          connectionName: 'Team',
          connectionKind: 'internal',
        },
      ],
    });
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.componentInstance.rows()[0].key).toBe('internal:channel');
    expect(fixture.componentInstance.usageTable.readOnly).toBeTrue();
    expect(fixture.componentInstance.membersTable.readOnly).toBeTrue();
  });
  it('does not turn a failed read into healthy zero totals', async () => {
    summary.and.rejectWith(new Error('unavailable'));
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.dashboard-metric-value')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
  });
  it('builds options from the account page, follows total and leaks no title attribute', async () => {
    const accounts = TestBed.inject(ConversationUsageService).accounts as jasmine.Spy;
    accounts.and.resolveTo({
      items: [{ CvaUUID: 'a', CvaName: 'Team' }],
      total: 101,
    });
    const fixture = await render();
    const page = fixture.componentInstance;
    expect(page.accountOptions().map((option) => option.value)).toEqual(['', 'a']);
    expect(page.hasNextAccounts()).toBeTrue();
    page.pageAccounts(1);
    page.pageAccounts(1);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.hasNextAccounts()).toBeFalse();
    const host = (fixture.nativeElement as HTMLElement).querySelector('mns-detail-page');
    expect(host?.hasAttribute('title')).toBeFalse();
  });
  it('reloads filters and clears account and stale report when the tenant changes', async () => {
    const fixture = await render();
    fixture.componentInstance.selectAccount('account-a');
    fixture.componentInstance.selectMonth('2026-11');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(summary).toHaveBeenCalledWith('2026-11', 'account-a');
    summary.and.returnValue(new Promise(() => {}));
    tenant.set({ EnvironmentUUID: 'tenant-b' });
    fixture.detectChanges();
    expect(fixture.componentInstance.account()).toBe('');
    expect(fixture.componentInstance.data()).toBeUndefined();
    expect(fixture.nativeElement.querySelector('.dashboard-metric-value')).toBeNull();
  });
});
