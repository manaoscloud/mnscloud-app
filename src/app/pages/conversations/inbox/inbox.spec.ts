import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { PhoneDialer } from '../../../shared/phone-dock/phone-dialer';
import { TenantService } from '../../../services/tenant.service';
import {
  apiErrorCode,
  attachmentErrorKey,
  ConversationsInboxPage,
  ConversationItem,
  fillQuickReply,
  firstName,
  formatFileSize,
  inboxLayoutFor,
  messageMedia,
  normalizeMediaScanState,
  offerRemaining,
  proxyScanState,
  readApiErrorCode,
  slashTokenAt,
} from './inbox';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';

const QUICK_REPLIES = [
  {
    CqrUUID: 'Q1',
    CqrShortcut: 'saudacao',
    CqrTitle: 'SAUDAÇÃO INICIAL',
    CqrBody: 'Olá, {{contato.nome}}! Sou {{atendente.nome}}, da {{empresa.nome}}.',
    CqrStatus: 1,
    ConversationAccountCvaUUID: null,
  },
  {
    CqrUUID: 'Q2',
    CqrShortcut: 'encerrar',
    CqrTitle: 'ENCERRAMENTO CORDIAL',
    CqrBody: 'Foi um prazer!',
    CqrStatus: 1,
    ConversationAccountCvaUUID: null,
  },
  {
    CqrUUID: 'Q3',
    CqrShortcut: 'pix',
    CqrTitle: 'CHAVE PIX',
    CqrBody: 'Chave PIX da conta B',
    CqrStatus: 1,
    ConversationAccountCvaUUID: 'ACC-B',
  },
];

class FakeDestroyRef implements DestroyRef {
  private callbacks: (() => void)[] = [];
  destroyed = false;
  onDestroy(callback: () => void) {
    this.callbacks.push(callback);
    return () => undefined;
  }
}

describe('ConversationsInboxPage', () => {
  let apiMock: {
    get: jasmine.Spy;
    post: jasmine.Spy;
    put: jasmine.Spy;
    postFormWithProgress?: jasmine.Spy;
    getBlob?: jasmine.Spy;
  };
  let authMock: {
    user: jasmine.Spy;
  };
  let phoneDialerMock: {
    canDial: jasmine.Spy;
    dial: jasmine.Spy;
  };
  let dialogMock: {
    open: jasmine.Spy;
  };
  let snackBarMock: {
    open: jasmine.Spy;
  };

  const sampleConversations: ConversationItem[] = [
    {
      CnvUUID: 'C1',
      ContactName: 'Maria Silva',
      ContactPhone: '+5511999991111',
      ChannelKind: 'webchat',
      ChannelName: 'Chat do Site',
      CnvState: 'open',
      CnvPriority: 'normal',
      CnvUnreadCount: 2,
      AssignedUserUsrUUID: null,
      AssignedName: null,
      LastMessage: 'Olá, preciso de ajuda com PABX',
      CnvLastMessageAt: '2026-11-10T12:00:00Z',
    },
    {
      CnvUUID: 'C2',
      ContactName: 'João Santos',
      ContactPhone: '+5511999992222',
      ChannelKind: 'whatsapp-cloud',
      ChannelName: 'WhatsApp Vendas',
      CnvState: 'open',
      CnvPriority: 'high',
      CnvUnreadCount: 0,
      AssignedUserUsrUUID: 'user-123',
      AssignedName: 'Elton Bahia',
      LastMessage: 'Contrato enviado por e-mail',
      CnvLastMessageAt: '2026-11-10T12:10:00Z',
    },
    {
      CnvUUID: 'C3',
      ContactName: 'Carlos Lima',
      ChannelKind: 'webchat',
      CnvState: 'pending',
      CnvPriority: 'low',
      CnvUnreadCount: 0,
      AssignedUserUsrUUID: 'user-123',
      AssignedName: 'Elton Bahia',
      LastMessage: 'Aguardando retorno do cliente',
      CnvLastMessageAt: '2026-11-10T11:00:00Z',
    },
    {
      CnvUUID: 'C4',
      ContactName: 'Ana Souza',
      ChannelKind: 'webchat',
      CnvState: 'resolved',
      CnvPriority: 'normal',
      CnvUnreadCount: 0,
      AssignedUserUsrUUID: 'user-123',
      AssignedName: 'Elton Bahia',
      LastMessage: 'Atendimento finalizado com sucesso',
      CnvLastMessageAt: '2026-11-10T10:00:00Z',
    },
  ];

  beforeEach(() => {
    apiMock = {
      get: jasmine.createSpy('get').and.callFake((endpoint: string) => {
        if (endpoint.startsWith('conversations?')) {
          return Promise.resolve({
            data: {
              items: structuredClone(sampleConversations),
              total: sampleConversations.length,
            },
          });
        }
        if (endpoint.includes('/messages')) {
          return Promise.resolve({
            data: {
              items: [
                {
                  CnmUUID: 'M1',
                  CnmSentAt: '2026-11-10T12:00:00Z',
                  CnmAuthorType: 'contact',
                  CnmDirection: 'inbound',
                  CnmBody: 'Olá, preciso de ajuda com PABX',
                  CnmDelivery: 'delivered',
                },
              ],
            },
          });
        }
        if (endpoint.startsWith('conversations/quick-replies')) {
          return Promise.resolve({ data: { items: QUICK_REPLIES } });
        }
        if (endpoint.startsWith('conversations/events')) {
          // A real long-poll waits; an instantly resolved one would spin the watcher forever.
          return new Promise(() => undefined);
        }
        return Promise.resolve({ data: {} });
      }),
      post: jasmine.createSpy('post').and.returnValue(Promise.resolve({ data: {} })),
      put: jasmine.createSpy('put').and.returnValue(Promise.resolve({ data: {} })),
    };

    authMock = {
      user: jasmine
        .createSpy('user')
        .and.returnValue({ uuid: 'user-123', firstName: 'ELTON', lastName: 'BAHIA' }),
    };

    phoneDialerMock = {
      canDial: jasmine.createSpy('canDial').and.returnValue(true),
      dial: jasmine.createSpy('dial'),
    };

    dialogMock = {
      open: jasmine.createSpy('open').and.returnValue({ afterClosed: () => of(true) }),
    };

    snackBarMock = {
      open: jasmine.createSpy('open'),
    };

    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: TenantService,
          useValue: { selectedTenant: signal({ EnvironmentName: 'Manaos Telecom' }) },
        },
        { provide: ApiService, useValue: apiMock },
        { provide: AuthService, useValue: authMock },
        { provide: PhoneDialer, useValue: phoneDialerMock },
        { provide: MatDialog, useValue: dialogMock },
        { provide: MatSnackBar, useValue: snackBarMock },
        { provide: DestroyRef, useClass: FakeDestroyRef },
      ],
    });
  });

  function createPage(): ConversationsInboxPage {
    return TestBed.createComponent(ConversationsInboxPage).componentInstance;
  }

  it('initializes and loads conversations', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(page.conversations()).toHaveSize(4);
    expect(page.unreadCount()).toBe(2);
  });

  it('filters active conversations by default (excluding resolved)', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Default filter is 'active' (excludes resolved C4)
    expect(page.filteredConversations()).toHaveSize(3);
    expect(page.filteredConversations().map((c) => c.CnvUUID)).toEqual(['C1', 'C2', 'C3']);
  });

  it('filters by search query', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    page.searchQuery.set('Maria');
    expect(page.filteredConversations()).toHaveSize(1);
    expect(page.filteredConversations()[0].ContactName).toBe('Maria Silva');
  });

  it('groups conversations into kanban columns properly', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const cols = page.kanbanColumns();
    // C1 is open and unassigned -> waiting
    expect(cols.waiting.map((c) => c.CnvUUID)).toEqual(['C1']);
    // C2 is open and assigned -> active
    expect(cols.active.map((c) => c.CnvUUID)).toEqual(['C2']);
    // C3 is pending -> pending
    expect(cols.pending.map((c) => c.CnvUUID)).toEqual(['C3']);
    // C4 is resolved (when stateFilter is 'all')
    page.stateFilter.set('all');
    expect(page.kanbanColumns().resolved.map((c) => c.CnvUUID)).toEqual(['C4']);
  });

  it('selects a conversation, loads messages and marks as read', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const conv = page.conversations()[0]; // C1 with unreadCount = 2
    await page.selectConversation(conv);

    expect(page.selectedConversation()).toBe(conv);
    expect(apiMock.get).toHaveBeenCalledWith('conversations/C1/messages?limit=100');
    expect(apiMock.post).toHaveBeenCalledWith('conversations/C1/read', {});
    expect(page.messages()).toHaveSize(1);
    expect(page.messages()[0].CnmBody).toBe('Olá, preciso de ajuda com PABX');
  });

  it('sends a reply message and refreshes messages', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    await page.selectConversation(page.conversations()[0]);
    page.replyText.set('Olá! Como posso ajudar você?');
    page.replyKind.set('text');

    await page.sendMessage();

    expect(apiMock.post).toHaveBeenCalledWith('conversations/C1/messages', {
      kind: 'text',
      body: 'Olá! Como posso ajudar você?',
      clientMessageId: jasmine.any(String),
    });
    expect(page.replyText()).toBe('');
  });

  it('reloads the lists and open conversation when the event cursor expires', async () => {
    let resolveEvents!: (response: unknown) => void;
    // Preserve the normal list/message responses while controlling the first poll.
    apiMock.get
      .withArgs('conversations/events', jasmine.anything())
      .and.returnValue(new Promise((resolve) => (resolveEvents = resolve)));
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[1]);
    apiMock.get.calls.reset();
    resolveEvents({ data: { cursor: '50', items: [], resync: true } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apiMock.get).toHaveBeenCalledWith('conversations?limit=100');
    expect(apiMock.get).toHaveBeenCalledWith('conversations/C2/messages?limit=100');
    expect(apiMock.get).toHaveBeenCalledWith(
      'conversations/events?after=50&wait=25',
      jasmine.anything(),
    );
  });

  it('reuses the client message ID after failure and renews it after success', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[1]);
    page.replyText.set('Retry this reply');
    apiMock.post.and.rejectWith(new Error('Network failure'));
    await page.sendMessage();
    const firstPayload = apiMock.post.calls.mostRecent().args[1];
    expect(firstPayload.clientMessageId).toMatch(/^[0-9a-f-]{36}$/);
    expect(page.replyText()).toBe('Retry this reply');
    apiMock.post.and.resolveTo({ data: {} });
    await page.sendMessage();
    expect(apiMock.post.calls.mostRecent().args[1]).toEqual(firstPayload);
    page.replyText.set('Retry this reply');
    await page.sendMessage();
    expect(apiMock.post.calls.mostRecent().args[1].clientMessageId).not.toBe(
      firstPayload.clientMessageId,
    );
  });

  it('renews the client message ID when the failed draft changes', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[1]);
    apiMock.post.and.rejectWith(new Error('Network failure'));
    page.replyText.set('First reply');
    await page.sendMessage();
    const firstId = apiMock.post.calls.mostRecent().args[1].clientMessageId;
    page.replyText.set('Edited reply');
    await page.sendMessage();
    const editedId = apiMock.post.calls.mostRecent().args[1].clientMessageId;
    expect(editedId).not.toBe(firstId);
    page.replyKind.set('note');
    await page.sendMessage();
    expect(apiMock.post.calls.mostRecent().args[1].clientMessageId).not.toBe(editedId);
  });

  it('takes a conversation assigning to current user', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const conv = page.conversations()[0]; // unassigned
    await page.takeConversation(conv);

    expect(apiMock.put).toHaveBeenCalledWith('conversations/C1', {
      CnvRevision: undefined,
      AssignedUserUsrUUID: 'user-123',
      CnvState: 'open',
    });
  });

  it('closes the chat when the selected conversation is resolved and leaves the list', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[1]); // C2, open
    expect(page.messages()).toHaveSize(1);

    // The API leaves resolved conversations out of the default list.
    const stillOpen = sampleConversations.filter((c) => c.CnvUUID !== 'C2' && c.CnvUUID !== 'C4');
    apiMock.get.and.callFake((endpoint: string) =>
      Promise.resolve(
        endpoint.startsWith('conversations?')
          ? { data: { items: structuredClone(stillOpen), total: stillOpen.length } }
          : { data: {} },
      ),
    );

    await page.resolveConversation(page.selectedConversation()!);

    expect(apiMock.put).toHaveBeenCalledWith('conversations/C2', {
      CnvRevision: undefined,
      CnvState: 'resolved',
    });
    expect(page.selectedConversation()).toBeNull();
    expect(page.messages()).toEqual([]);
    expect(page.mobilePane()).toBe('list');
  });

  it('the refresh also drops a selection that is no longer listed', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[0]); // C1
    apiMock.get.and.returnValue(Promise.resolve({ data: { items: [], total: 0 } }));

    await page.loadConversations();

    expect(page.selectedConversation()).toBeNull();
    expect(page.loadingConversations()).toBeFalse();
  });

  it('asks the API for resolved conversations when the filter shows them', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    apiMock.get.calls.reset();

    page.setStateFilter('resolved');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apiMock.get).toHaveBeenCalledWith('conversations?state=resolved&limit=100');

    apiMock.get.calls.reset();
    page.setStateFilter('all');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apiMock.get).toHaveBeenCalledWith('conversations?limit=100');
    expect(apiMock.get).toHaveBeenCalledWith('conversations?state=resolved&limit=100');
  });

  it('switches between cockpit and kanban views', () => {
    const page = createPage();
    expect(page.viewMode()).toBe('cockpit');

    page.setViewMode('kanban');
    expect(page.viewMode()).toBe('kanban');

    page.setViewMode('cockpit');
    expect(page.viewMode()).toBe('cockpit');
  });
  it('rearranges the panes by workspace width', () => {
    expect(inboxLayoutFor(1400)).toBe('wide');
    expect(inboxLayoutFor(1180)).toBe('medium');
    expect(inboxLayoutFor(761)).toBe('medium');
    expect(inboxLayoutFor(760)).toBe('phone');
    expect(inboxLayoutFor(360)).toBe('phone');
  });

  it('finds the slash token only right before the caret', () => {
    expect(slashTokenAt('/enc', 4)).toEqual({ start: 0, query: 'enc' });
    expect(slashTokenAt('Olá /', 5)).toEqual({ start: 4, query: '' });
    expect(slashTokenAt('ver http://x', 12)).toBeNull();
    expect(slashTokenAt('a/b', 3)).toBeNull();
    expect(slashTokenAt('/enc texto', 10)).toBeNull();
  });

  it('fills quick reply variables and keeps the text readable without values', () => {
    expect(firstName('ELTON BAHIA')).toBe('Elton');
    expect(
      fillQuickReply('Olá, {{contato.nome}}! Sou {{atendente.nome}}.', {
        contact: 'Maria',
        agent: 'Elton',
      }),
    ).toBe('Olá, Maria! Sou Elton.');
    expect(fillQuickReply('Olá, {{contato.nome}}! Tudo bem?', {})).toBe('Olá! Tudo bem?');
  });

  it('loads quick replies from the API and offers only those of the conversation account', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(apiMock.get).toHaveBeenCalledWith('conversations/quick-replies?status=1&limit=500');
    page.selectedConversation.set({
      ...sampleConversations[0],
      ConversationAccountCvaUUID: 'ACC-A',
    });
    expect(page.availableQuickReplies().map((r) => r.CqrUUID)).toEqual(['Q1', 'Q2']);
    page.selectedConversation.set({
      ...sampleConversations[0],
      ConversationAccountCvaUUID: 'ACC-B',
    });
    expect(page.availableQuickReplies().map((r) => r.CqrUUID)).toEqual(['Q1', 'Q2', 'Q3']);
  });

  it('typing /enc filters the quick replies and Enter inserts the filled text', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    page.selectedConversation.set(sampleConversations[0]);

    const input = document.createElement('textarea');
    input.value = '/enc';
    input.setSelectionRange(4, 4);
    page.onTextInput({ target: input } as unknown as Event);
    expect(page.quickRepliesOpen()).toBeTrue();
    expect(page.quickReplyMatches().map((r) => r.CqrShortcut)).toEqual(['encerrar']);

    page.onKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(page.replyText()).toBe('Foi um prazer!');
    expect(page.quickRepliesOpen()).toBeFalse();
    expect(apiMock.post).not.toHaveBeenCalledWith('conversations/C1/messages', jasmine.anything());
  });

  it('the quick replies button appends the filled reply to the typed text', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    page.selectedConversation.set(sampleConversations[0]);
    page.replyText.set('Bom dia.');

    page.toggleQuickReplies();
    expect(page.quickRepliesOpen()).toBeTrue();
    page.insertQuickReply(page.quickReplyMatches()[0]);
    expect(page.replyText()).toBe('Bom dia. Olá, Maria! Sou Elton, da Manaos Telecom.');
  });

  it('shows the delivery state of each reply (read is not queued)', () => {
    const page = createPage();
    expect(page.deliveryIcon('queued')).toBe('schedule');
    expect(page.deliveryIcon('sent')).toBe('check');
    expect(page.deliveryIcon('delivered')).toBe('done_all');
    expect(page.deliveryIcon('read')).toBe('done_all');
    expect(page.deliveryIcon('failed')).toBe('error');
  });

  it('uses the channel kind the API returns for icon, family and theme color', () => {
    const page = createPage();
    expect(page.getChannelIcon('whatsapp-cloud')).toBe('chat');
    expect(page.channelGroup('whatsapp-twilio')).toBe('whatsapp');
    expect(page.getChannelColor('webchat')).toBe('var(--mns-channel-webchat)');
    expect(page.getChannelColor(undefined)).toBe('var(--mat-sys-color-primary)');
  });

  it('opens the chat pane on phones when a conversation is selected and goes back to the list', async () => {
    const page = createPage();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.selectConversation(page.conversations()[1]);
    expect(page.mobilePane()).toBe('chat');
    page.backToList();
    expect(page.mobilePane()).toBe('list');
  });

  describe('presence and offers', () => {
    const PRESENCE = {
      CvpStatus: 'available',
      CvpMobileDuty: 1,
      CvpCapacity: 7,
      CvpShiftEndsAt: null,
    };

    it('formats the offer countdown as m:ss and clamps at zero', () => {
      const now = Date.parse('2026-12-04T12:00:00Z');
      expect(offerRemaining('2026-12-04T12:01:45Z', now)).toBe('1:45');
      expect(offerRemaining('2026-12-04T11:59:00Z', now)).toBe('0:00');
      expect(offerRemaining(null, now)).toBeNull();
      expect(offerRemaining('garbage', now)).toBeNull();
    });

    it('loads the caller presence and defaults to offline without a row', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(apiMock.get).toHaveBeenCalledWith('conversations/presence');
      expect(page.presenceStatus()).toBe('offline');
    });

    it('changes the status through PUT keeping duty, capacity and shift', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.presence.set({ ...PRESENCE, CvpStatus: 'offline' } as never);
      apiMock.put.and.returnValue(Promise.resolve({ data: { ...PRESENCE, CvpStatus: 'busy' } }));
      await page.setPresenceStatus('busy');
      expect(apiMock.put).toHaveBeenCalledWith('conversations/presence', {
        status: 'busy',
        mobileDuty: true,
        capacity: 7,
        shiftEndsAt: null,
      });
      expect(page.presenceStatus()).toBe('busy');
    });

    it('sends the heartbeat through POST', async () => {
      const page = createPage();
      await page.sendHeartbeat();
      expect(apiMock.post).toHaveBeenCalledWith('conversations/presence/heartbeat', {});
    });

    it('sends a heartbeat when the inbox opens and when the tab becomes visible again', async () => {
      createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const beats = () =>
        apiMock.post.calls.allArgs().filter((a) => a[0] === 'conversations/presence/heartbeat')
          .length;
      expect(beats()).toBe(1);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(beats()).toBe(2);
    });

    it('does not re-send a shift end that already passed', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.presence.set({
        ...PRESENCE,
        CvpShiftEndsAt: '2020-01-01T10:00:00Z',
      } as never);
      apiMock.put.and.returnValue(Promise.resolve({ data: PRESENCE }));
      await page.setPresenceStatus('busy');
      expect(apiMock.put.calls.mostRecent().args[1]).toEqual(
        jasmine.objectContaining({ shiftEndsAt: null }),
      );
      const future = new Date(Date.now() + 3_600_000).toISOString();
      page.presence.set({ ...PRESENCE, CvpShiftEndsAt: future } as never);
      await page.setPresenceStatus('busy');
      expect(apiMock.put.calls.mostRecent().args[1]).toEqual(
        jasmine.objectContaining({ shiftEndsAt: future }),
      );
    });

    it('loads the team for the conversation account and transfers with a revision', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      apiMock.get.and.returnValue(
        Promise.resolve({
          data: { items: [{ AgentUserUUID: 'u2', Name: 'Ana', CvpStatus: 'available' }] },
        }),
      );
      await page.loadTeam('ACC-1');
      expect(apiMock.get).toHaveBeenCalledWith('conversations/presence/team?accountUUID=ACC-1');
      expect(page.team()).toHaveSize(1);
      await page.transferTo({ ...sampleConversations[1], CnvRevision: 3 }, page.team()[0]);
      expect(apiMock.put).toHaveBeenCalledWith('conversations/C2', {
        CnvRevision: 3,
        AssignedUserUsrUUID: 'u2',
        CnvState: 'open',
      });
    });

    it('recognizes my offer and accepts it through POST', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const offer: ConversationItem = {
        ...sampleConversations[1],
        OfferExpiresAt: '2099-01-01T00:00:00Z',
      };
      expect(page.isMyOffer(offer)).toBeTrue();
      expect(page.isMyOffer({ ...offer, AssignedUserUsrUUID: 'other' })).toBeFalse();
      expect(page.isMyOffer({ ...offer, OfferExpiresAt: null })).toBeFalse();
      await page.acceptOffer(offer);
      expect(apiMock.post).toHaveBeenCalledWith('conversations/C2/accept', {});
    });
  });

  describe('media and attachments', () => {
    const media = {
      storageBucketUUID: 'B1',
      key: 'tenants/T/conversations/messages/attachments/2026/12/u-v1.png',
      fileName: 'foto.png',
      contentType: 'image/png',
      size: 2048,
      sha256: 'x',
      durationMs: null,
      voice: 0,
    };

    it('parses CnmMediaJson (object or text) and classifies the kind', async () => {
      const page = createPage();
      const base = {
        CnmUUID: 'M9',
        CnmSentAt: '2026-11-10T12:00:00Z',
        CnmAuthorType: 'contact',
        CnmDirection: 'inbound',
        CnmBody: '[imagem]',
        CnmDelivery: 'received',
      } as const;
      expect(messageMedia({ CnmMediaJson: JSON.stringify(media) })?.fileName).toBe('foto.png');
      expect(messageMedia({ CnmMediaJson: '{bad' })).toBeNull();
      expect(messageMedia({ CnmMediaJson: null })).toBeNull();
      expect(page.mediaKind({ ...base, CnmKind: 'image', CnmMediaJson: media })).toBe('image');
      expect(
        page.mediaKind({
          ...base,
          CnmKind: 'audio',
          CnmMediaJson: { ...media, contentType: 'audio/ogg' },
        }),
      ).toBe('audio');
      expect(
        page.mediaKind({
          ...base,
          CnmKind: 'document',
          CnmMediaJson: { ...media, contentType: 'application/pdf' },
        }),
      ).toBe('file');
      expect(page.mediaKind({ ...base, CnmKind: 'image', CnmMediaJson: null })).toBeNull();
      expect(formatFileSize(512)).toBe('512 B');
      expect(formatFileSize(2048)).toBe('2.0 KB');
    });

    it('loads image bytes through the authenticated proxy endpoint', async () => {
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'], { type: 'image/png' })));
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.selectConversation(page.conversations()[0]);
      await page.ensureMediaUrl({
        CnmUUID: 'M9',
        CnmSentAt: '2026-11-10T12:00:00Z',
        CnmAuthorType: 'contact',
        CnmDirection: 'inbound',
        CnmBody: '[imagem]',
        CnmKind: 'image',
        CnmDelivery: 'received',
        CnmMediaJson: media,
      });
      expect(apiMock.getBlob).toHaveBeenCalledWith('conversations/C1/messages/M9/attachment', {
        silent: true,
      });
      expect(page.mediaUrls()['M9']).toMatch(/^blob:/);
    });

    it('refuses files over 16 MiB and keeps a valid pick as the attachment', async () => {
      const page = createPage();
      const big = new File([new Uint8Array(1)], 'big.bin');
      Object.defineProperty(big, 'size', { value: 17 * 1024 * 1024 });
      page.onFilePicked({ target: { files: [big], value: '' } } as unknown as Event);
      expect(page.attachment()).toBeNull();
      expect(snackBarMock.open).toHaveBeenCalled();
      const ok = new File(['abc'], 'a.pdf', { type: 'application/pdf' });
      page.onFilePicked({ target: { files: [ok], value: '' } } as unknown as Event);
      expect(page.attachment()?.file.name).toBe('a.pdf');
      expect(page.mediaKindOfFile(ok)).toBe('document');
    });

    it('uploads then sends the media message with the same clientMessageId on retry', async () => {
      apiMock.postFormWithProgress = jasmine.createSpy('postFormWithProgress').and.returnValue(
        of({
          phase: 'completed',
          percent: 100,
          loadedBytes: 1,
          totalBytes: 1,
          speedBytesPerSecond: null,
          remainingSeconds: null,
          response: { data: { media } },
        }),
      );
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.selectConversation(page.conversations()[0]);
      page.attachment.set({
        file: new File(['abc'], 'foto.png', { type: 'image/png' }),
        progress: 0,
      });
      page.replyText.set('legenda');
      await page.sendMessage();
      expect(apiMock.postFormWithProgress).toHaveBeenCalled();
      const call = apiMock.post.calls
        .allArgs()
        .find((a: unknown[]) => a[0] === 'conversations/C1/messages');
      expect(call?.[1]).toEqual(
        jasmine.objectContaining({ kind: 'image', media, body: 'legenda' }),
      );
      expect(page.attachment()).toBeNull();
    });

    it('never sends media.scan back in the message body', async () => {
      apiMock.postFormWithProgress = jasmine.createSpy('postFormWithProgress').and.returnValue(
        of({
          phase: 'completed',
          percent: 100,
          loadedBytes: 1,
          totalBytes: 1,
          speedBytesPerSecond: null,
          remainingSeconds: null,
          response: { data: { media: { ...media, scan: 'pending' } } },
        }),
      );
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.selectConversation(page.conversations()[0]);
      page.attachment.set({
        file: new File(['abc'], 'foto.png', { type: 'image/png' }),
        progress: 0,
      });
      await page.sendMessage();
      const call = apiMock.post.calls
        .allArgs()
        .find((a: unknown[]) => a[0] === 'conversations/C1/messages');
      const sent = (call?.[1] as { media: Record<string, unknown> }).media;
      expect('scan' in sent).toBeFalse();
      expect(sent['key']).toBe(media.key);
    });

    it('renders the final unavailable state without preview or download', async () => {
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'])));
      const fixture = TestBed.createComponent(ConversationsInboxPage);
      const page = fixture.componentInstance;
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.selectedConversation.set(sampleConversations[0]);
      page.messages.set([
        {
          CnmUUID: 'M-UNAV',
          CnmSentAt: '2026-12-06T12:00:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'image',
          CnmDelivery: 'received',
          CnmMediaJson: media,
          CnmMediaScanState: 'unavailable',
        },
      ]);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const blocks = host.querySelectorAll('[data-scan-state="unavailable"]');
      expect(blocks.length).toBe(1);
      expect(blocks[0].classList.contains('is-scan-infected')).toBeTrue();
      expect(blocks[0].textContent).toContain('conversations.mediaScanUnavailable');
      expect(host.querySelector('.inbox-media-image')).toBeNull();
      await page.ensureMediaUrl(page.messages()[0], 'C1');
      await page.downloadMedia(page.messages()[0]);
      expect(apiMock.getBlob).not.toHaveBeenCalled();
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('mediaScanUnavailable');
    });

    it('clears the local override when the server scan state is NULL', async () => {
      const page = createPage();
      const msg = {
        CnmUUID: 'M-OV',
        CnmSentAt: '2026-12-06T12:00:00Z',
        CnmAuthorType: 'contact' as const,
        CnmDirection: 'inbound' as const,
        CnmBody: '',
        CnmKind: 'image' as const,
        CnmDelivery: 'received' as const,
        CnmMediaJson: media,
        CnmMediaScanState: null,
      };
      page.mediaScanOverrides.set({ 'M-OV': 'infected' });
      (page as unknown as { reconcileMediaScanState(l: unknown[]): void }).reconcileMediaScanState([
        msg,
      ]);
      expect(page.mediaScanOverrides()['M-OV']).toBeUndefined();
      expect(page.mediaScanState(msg)).toBe('clean');
    });

    it('uses the kind of the upload response, not File.type', async () => {
      const audioMedia = { ...media, contentType: 'audio/ogg' };
      apiMock.postFormWithProgress = jasmine.createSpy('postFormWithProgress').and.returnValue(
        of({
          phase: 'completed',
          percent: 100,
          loadedBytes: 1,
          totalBytes: 1,
          speedBytesPerSecond: null,
          remainingSeconds: null,
          response: { data: { media: audioMedia } },
        }),
      );
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.selectConversation(page.conversations()[0]);
      page.attachment.set({ file: new File(['abc'], 'x.bin', { type: '' }), progress: 0 });
      await page.sendMessage();
      const call = apiMock.post.calls
        .allArgs()
        .find((a: unknown[]) => a[0] === 'conversations/C1/messages');
      expect((call?.[1] as { kind: string }).kind).toBe('audio');
      expect(call?.[2]).toEqual({ silent: true });
    });

    it('shows one contract message for a real HttpErrorResponse of the upload', async () => {
      apiMock.postFormWithProgress = jasmine
        .createSpy('postFormWithProgress')
        .and.returnValue(
          throwError(
            () => new HttpErrorResponse({ status: 422, error: { code: 'FILE_SCAN_INFECTED' } }),
          ),
        );
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.selectConversation(page.conversations()[0]);
      page.attachment.set({ file: new File(['abc'], 'a.pdf'), progress: 0 });
      snackBarMock.open.calls.reset();
      await page.sendMessage();
      expect(snackBarMock.open).toHaveBeenCalledTimes(1);
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('fileInfected');
    });

    it('maps failed media errors and revokes object URLs on conversation change', async () => {
      const page = createPage();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const key = (e: string) => page.mediaFailedKey({ CnmError: e } as never);
      expect(key('file_too_large')).toBe('conversations.fileTooLarge');
      expect(key('media_too_large')).toBe('conversations.fileTooLarge');
      expect(key('infected')).toBe('conversations.fileInfected');
      expect(key('media_infected')).toBe('conversations.fileInfected');
      expect(key('rejected')).toBe('conversations.fileRejected');
      expect(key('media_invalid')).toBe('conversations.fileRejected');
      expect(key('other')).toBe('conversations.mediaUnavailable');
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'], { type: 'image/png' })));
      const revoke = spyOn(URL, 'revokeObjectURL');
      await page.selectConversation(page.conversations()[0]);
      await page.ensureMediaUrl(
        {
          CnmUUID: 'M9',
          CnmKind: 'image',
          CnmMediaJson: { ...media, contentType: 'image/png' },
        } as never,
        'C1',
      );
      const url = page.mediaUrls()['M9'];
      expect(url).toMatch(/^blob:/);
      (page as unknown as { clearSelection(): void }).clearSelection();
      expect(revoke).toHaveBeenCalledWith(url);
      expect(page.mediaUrls()['M9']).toBeUndefined();
    });

    it('renders spinner without preview or download when scan state is pending', async () => {
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'], { type: 'image/png' })));
      const fixture = TestBed.createComponent(ConversationsInboxPage);
      const page = fixture.componentInstance;
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.selectedConversation.set(sampleConversations[0]);
      page.messages.set([
        {
          CnmUUID: 'M-PEND-IMG',
          CnmSentAt: '2026-12-06T12:00:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'image',
          CnmDelivery: 'received',
          CnmMediaJson: media,
          CnmMediaScanState: 'pending',
        },
        {
          CnmUUID: 'M-PEND-DOC',
          CnmSentAt: '2026-12-06T12:01:00Z',
          CnmAuthorType: 'agent',
          CnmDirection: 'outbound',
          CnmBody: '',
          CnmKind: 'document',
          CnmDelivery: 'queued',
          CnmMediaJson: { ...media, fileName: 'contrato.pdf', contentType: 'application/pdf' },
          CnmMediaScanState: 'pending',
        },
      ]);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const pendingBlocks = host.querySelectorAll('[data-scan-state="pending"]');
      expect(pendingBlocks.length).toBe(2);
      expect(host.querySelectorAll('mat-spinner').length).toBe(2);
      expect(pendingBlocks[0].textContent).toContain('conversations.mediaScanPending');
      expect(host.querySelector('.inbox-media-image')).toBeNull();
      expect(host.querySelector('.inbox-media-chip')).toBeNull();

      await page.ensureMediaUrl(page.messages()[0], 'C1');
      expect(apiMock.getBlob).not.toHaveBeenCalled();

      snackBarMock.open.calls.reset();
      await page.downloadMedia(page.messages()[1]);
      expect(apiMock.getBlob).not.toHaveBeenCalled();
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('mediaScanPending');
    });

    it('renders warning without preview or download when scan state is infected', async () => {
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'], { type: 'image/png' })));
      const fixture = TestBed.createComponent(ConversationsInboxPage);
      const page = fixture.componentInstance;
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.selectedConversation.set(sampleConversations[0]);
      page.messages.set([
        {
          CnmUUID: 'M-INF-IMG',
          CnmSentAt: '2026-12-06T12:00:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'image',
          CnmDelivery: 'received',
          CnmMediaJson: media,
          CnmMediaScanState: 'infected',
        },
        {
          CnmUUID: 'M-INF-DOC',
          CnmSentAt: '2026-12-06T12:01:00Z',
          CnmAuthorType: 'agent',
          CnmDirection: 'outbound',
          CnmBody: '',
          CnmKind: 'document',
          CnmDelivery: 'failed',
          CnmError: 'media_infected',
          CnmMediaJson: { ...media, fileName: 'malware.pdf', contentType: 'application/pdf' },
          CnmMediaScanState: 'infected',
        },
      ]);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const infectedBlocks = host.querySelectorAll('[data-scan-state="infected"]');
      expect(infectedBlocks.length).toBe(2);
      expect(infectedBlocks[0].classList.contains('is-scan-infected')).toBeTrue();
      expect(infectedBlocks[0].textContent).toContain('conversations.fileInfected');
      expect(host.querySelector('.inbox-media-image')).toBeNull();
      expect(host.querySelector('.inbox-media-chip')).toBeNull();

      await page.ensureMediaUrl(page.messages()[0], 'C1');
      expect(apiMock.getBlob).not.toHaveBeenCalled();

      snackBarMock.open.calls.reset();
      await page.downloadMedia(page.messages()[1]);
      expect(apiMock.getBlob).not.toHaveBeenCalled();
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('fileInfected');
    });

    it('renders clean, skipped and NULL scan states with normal preview and download', async () => {
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.resolve(new Blob(['x'], { type: 'image/png' })));
      const fixture = TestBed.createComponent(ConversationsInboxPage);
      const page = fixture.componentInstance;
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.selectedConversation.set(sampleConversations[0]);
      page.messages.set([
        {
          CnmUUID: 'M-CLEAN',
          CnmSentAt: '2026-12-06T12:00:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'image',
          CnmDelivery: 'received',
          CnmMediaJson: media,
          CnmMediaScanState: 'clean',
        },
        {
          CnmUUID: 'M-SKIP',
          CnmSentAt: '2026-12-06T12:01:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'document',
          CnmDelivery: 'received',
          CnmMediaJson: { ...media, fileName: 'ok.pdf', contentType: 'application/pdf' },
          CnmMediaScanState: 'skipped',
        },
        {
          CnmUUID: 'M-LEGACY',
          CnmSentAt: '2026-12-06T12:02:00Z',
          CnmAuthorType: 'contact',
          CnmDirection: 'inbound',
          CnmBody: '',
          CnmKind: 'document',
          CnmDelivery: 'received',
          CnmMediaJson: { ...media, fileName: 'legacy.pdf', contentType: 'application/pdf' },
          CnmMediaScanState: null,
        },
      ]);
      await page.ensureMediaUrl(page.messages()[0], 'C1');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-scan-state]')).toBeNull();
      expect(host.querySelector('.inbox-media-image')).not.toBeNull();
      expect(host.querySelectorAll('.inbox-media-chip').length).toBe(2);
    });

    it('maps proxy 409 FILE_SCAN_PENDING and 422 FILE_SCAN_INFECTED to scan states', async () => {
      const fixture = TestBed.createComponent(ConversationsInboxPage);
      const page = fixture.componentInstance;
      await new Promise((resolve) => setTimeout(resolve, 0));
      page.selectedConversation.set(sampleConversations[0]);

      const imgMsg = {
        CnmUUID: 'M-RACE-IMG',
        CnmSentAt: '2026-12-06T12:00:00Z',
        CnmAuthorType: 'contact' as const,
        CnmDirection: 'inbound' as const,
        CnmBody: '',
        CnmKind: 'image' as const,
        CnmDelivery: 'received' as const,
        CnmMediaJson: media,
        CnmMediaScanState: null,
      };
      const docMsg = {
        ...imgMsg,
        CnmUUID: 'M-RACE-DOC',
        CnmKind: 'document' as const,
        CnmMediaJson: { ...media, fileName: 'doc.pdf', contentType: 'application/pdf' },
      };
      page.messages.set([imgMsg, docMsg]);

      // 409 FILE_SCAN_PENDING as Blob error (real HttpClient responseType:'blob')
      const pendingBlobErr = new HttpErrorResponse({
        status: 409,
        error: new Blob([JSON.stringify({ code: 'FILE_SCAN_PENDING' })], {
          type: 'application/json',
        }),
      });
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.reject(pendingBlobErr));
      await page.ensureMediaUrl(imgMsg, 'C1');
      fixture.detectChanges();
      expect(page.mediaScanState(imgMsg)).toBe('pending');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-scan-state="pending"]'),
      ).not.toBeNull();

      // When realtime refresh brings CnmMediaScanState='clean', override clears and blob loads
      apiMock.getBlob.and.returnValue(Promise.resolve(new Blob(['ok'], { type: 'image/png' })));
      apiMock.get.and.callFake((endpoint: string) => {
        if (endpoint.includes('/messages')) {
          return Promise.resolve({
            data: { items: [{ ...imgMsg, CnmMediaScanState: 'clean' }] },
          });
        }
        return Promise.resolve({ data: {} });
      });
      await page.loadMessages('C1', true);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(page.mediaScanState({ ...imgMsg, CnmMediaScanState: 'clean' })).toBe('clean');
      expect(page.mediaUrls()['M-RACE-IMG']).toMatch(/^blob:/);

      // 422 FILE_SCAN_INFECTED on downloadMedia shows conversations.fileInfected and blocks bubble
      const infectedBlobErr = new HttpErrorResponse({
        status: 422,
        error: new Blob([JSON.stringify({ code: 'FILE_SCAN_INFECTED' })], {
          type: 'application/json',
        }),
      });
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(Promise.reject(infectedBlobErr));
      snackBarMock.open.calls.reset();
      await page.downloadMedia(docMsg);
      expect(page.mediaScanState(docMsg)).toBe('infected');
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('fileInfected');

      // 409 FILE_SCAN_PENDING on downloadMedia shows conversations.mediaScanPending
      const docMsg2 = { ...docMsg, CnmUUID: 'M-RACE-DOC-2' };
      apiMock.getBlob = jasmine
        .createSpy('getBlob')
        .and.returnValue(
          Promise.reject(
            new HttpErrorResponse({ status: 409, error: { code: 'FILE_SCAN_PENDING' } }),
          ),
        );
      snackBarMock.open.calls.reset();
      await page.downloadMedia(docMsg2);
      expect(page.mediaScanState(docMsg2)).toBe('pending');
      expect(snackBarMock.open.calls.mostRecent().args[0]).toContain('mediaScanPending');
    });
  });
});

describe('apiErrorCode / mediaFailedKey / mediaScanState', () => {
  it('reads the code from JSON, string and Blob HttpErrorResponses', async () => {
    const err = new HttpErrorResponse({ status: 422, error: { code: 'FILE_SCAN_REJECTED' } });
    expect(apiErrorCode(err)).toBe('FILE_SCAN_REJECTED');
    expect(attachmentErrorKey(apiErrorCode(err))).toBe('conversations.fileRejected');
    expect(apiErrorCode(new HttpErrorResponse({ status: 500 }))).toBeNull();
    expect(
      apiErrorCode(new HttpErrorResponse({ status: 409, error: '{"code":"FILE_SCAN_PENDING"}' })),
    ).toBe('FILE_SCAN_PENDING');

    const blobErr = new HttpErrorResponse({
      status: 422,
      error: new Blob([JSON.stringify({ code: 'FILE_SCAN_INFECTED' })], {
        type: 'application/json',
      }),
    });
    expect(await readApiErrorCode(blobErr)).toBe('FILE_SCAN_INFECTED');
    expect(proxyScanState(blobErr, await readApiErrorCode(blobErr))).toBe('infected');
    expect(proxyScanState(null, 'FILE_SCAN_PENDING')).toBe('pending');
    expect(proxyScanState(null, 'FILE_SCAN_UNAVAILABLE')).toBe('unavailable');
    expect(attachmentErrorKey('FILE_SCAN_UNAVAILABLE')).toBe('conversations.mediaScanUnavailable');
    expect(proxyScanState(null, 'OTHER')).toBeNull();

    expect(normalizeMediaScanState('pending')).toBe('pending');
    expect(normalizeMediaScanState('infected')).toBe('infected');
    expect(normalizeMediaScanState('unavailable')).toBe('unavailable');
    expect(normalizeMediaScanState('clean')).toBe('clean');
    expect(normalizeMediaScanState('skipped')).toBe('clean');
    expect(normalizeMediaScanState(null)).toBe('clean');
    expect(normalizeMediaScanState(undefined)).toBe('clean');
  });
});

describe('attachmentErrorKey', () => {
  it('maps the media and file protection error codes to translation keys', () => {
    expect(attachmentErrorKey('FILE_SCAN_PENDING')).toBe('conversations.mediaScanPending');
    expect(attachmentErrorKey('FILE_SCAN_INFECTED')).toBe('conversations.fileInfected');
    expect(attachmentErrorKey('FILE_SCAN_TOO_LARGE')).toBe('conversations.fileTooLarge');
    expect(attachmentErrorKey('DOCUMENT_SCAN_UNAVAILABLE')).toBe('conversations.scanUnavailable');
    expect(attachmentErrorKey('CONVERSATION_STORAGE_UNAVAILABLE')).toBe(
      'conversations.storageUnavailable',
    );
    expect(attachmentErrorKey('OTHER')).toBeNull();
  });
});
