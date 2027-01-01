import { supportTicketsConfig } from './tickets';
import {
  ACTIVE_TICKET_STATUSES,
  TICKET_STATUS_FILTER_OPTIONS,
  TICKET_STATUS_TRANSITIONS,
  isCustomerPortalTicket,
  ticketStatusOptionsFor,
  ticketTimelineMessage,
  ticketSnapshotInfo,
  ticketSubscriptionID,
  ticketSubscriptionLink,
} from '../shared/support-desk';
import { conversationMessagesCollection } from '../shared/support-desk';
import {
  buildTicketTransferPayload,
  canSubmitTicketTransfer,
  ticketTransferErrorKey,
} from './ticket-transfer-dialog';

describe('Support tickets page configuration', () => {
  const dummyApi = () => ({}) as any;
  const dummyDialog = () => ({ closeAll: () => {} }) as any;

  it('defaults to active tickets status filter', () => {
    const config = supportTicketsConfig('tenant', dummyApi, dummyDialog);
    expect(config.initialStatus).toBe('active');
    expect(config.activeStatusValues).toEqual(ACTIVE_TICKET_STATUSES);
    expect(config.statusFilterOptions).toEqual(TICKET_STATUS_FILTER_OPTIONS);
    expect(config.statusFilterOptions?.[0].value).toBe('active');
  });

  it('uses the linked conversation history endpoint and distinguishes internal notes', () => {
    const collection = conversationMessagesCollection('tenant', {
      SupportTicketUUID: 'ticket-uuid',
      SupportTicketID: 'TKT-0001',
      Subject: 'Question',
    });
    expect(collection.endpoint).toBe('support/tickets/ticket-uuid/conversation-messages');
    expect(collection.serverSidePagination).toBeUndefined();
    expect(collection.columns.map((column) => column.label)).toEqual([
      'support.ticketConversation.date',
      'support.ticketConversation.conversation',
      'support.ticketConversation.author',
      'support.ticketConversation.message',
      'support.ticketConversation.visibility',
    ]);
    expect(collection.columns.find((column) => column.id === 'internal')?.chipClass?.(1, {})).toBe(
      'chip-warning',
    );
  });

  it('orders columns with Protocol, OpenedAt, and Status consecutively at the start', () => {
    const config = supportTicketsConfig('tenant', dummyApi, dummyDialog);
    const columns = config.columns;
    expect(columns[0].id).toBe('protocol');
    expect(columns[0].field).toBe('SupportTicketID');

    expect(columns[1].id).toBe('openedAt');
    expect(columns[1].field).toBe('OpenedAt');
    expect(columns[1].kind).toBe('datetime');

    expect(columns[2].id).toBe('status');
    expect(columns[2].field).toBe('Status');
    expect(columns[2].kind).toBe('status');
  });

  it('shows customer portal origin chip and subscription link on the tenant desk', () => {
    const navigate = jasmine.createSpy('navigate');
    const closeAll = jasmine.createSpy('closeAll');
    const config = supportTicketsConfig(
      'tenant',
      dummyApi,
      () => ({ closeAll }) as any,
      () => false,
      navigate,
    );

    const originCol = config.columns.find((c) => c.id === 'origin');
    expect(originCol).toBeDefined();
    expect(originCol?.kind).toBe('status');

    const portalRow = { ChannelCode: 'customer_portal', ChannelName: 'Portal do cliente' };
    const emailRow = { ChannelCode: 'email', ChannelName: 'E-mail' };
    expect(isCustomerPortalTicket(portalRow)).toBeTrue();
    expect(isCustomerPortalTicket({ channelCode: 'customer_portal' })).toBeTrue();
    expect(originCol?.value?.(portalRow, (k) => k, {})).toBe('Customer portal');
    expect(originCol?.chipClass?.(portalRow.ChannelCode, portalRow)).toBe('chip-running');
    expect(originCol?.value?.(emailRow, (k) => k, {})).toBe('E-mail');
    expect(originCol?.chipClass?.(emailRow.ChannelCode, emailRow)).toBe('chip-skipped');

    const subCol = config.columns.find((c) => c.id === 'subscription');
    expect(subCol).toBeDefined();
    expect(subCol?.rowAction).toBe('open-subscription');
    expect(subCol?.visibleWhen?.({})).toBeFalse();

    const subRow = {
      IspSubscriptionUUID: '11111111-1111-4111-8111-111111111111',
      IspSubscriptionID: 'ASS-1001',
    };
    expect(ticketSubscriptionID(subRow)).toBe('ASS-1001');
    expect(ticketSubscriptionLink(subRow)).toEqual({
      path: ['/isp/subscriptions'],
      queryParams: { search: 'ASS-1001' },
    });
    expect(subCol?.visibleWhen?.(subRow)).toBeTrue();
    expect(subCol?.value?.(subRow, (k) => (k === 'Subscription' ? 'Assinatura' : k), {})).toBe(
      'Assinatura ASS-1001',
    );

    const openSubAction = config.rowActions?.find((a) => a.key === 'open-subscription');
    expect(openSubAction).toBeDefined();
    expect(openSubAction?.visible?.({})).toBeFalse();
    expect(openSubAction?.visible?.(subRow)).toBeTrue();
    void openSubAction?.run?.(subRow);
    expect(navigate).toHaveBeenCalledWith(['/isp/subscriptions'], {
      queryParams: { search: 'ASS-1001' },
    });

    const subField = config.fields.find((f) => f.key === 'ispSubscriptionDisplay');
    expect(subField).toBeDefined();
    expect(subField?.hiddenWhen?.({ values: {}, editing: true })).toBeTrue();
    expect(
      subField?.hiddenWhen?.({ values: { ispSubscriptionDisplay: 'ASS-1001' }, editing: true }),
    ).toBeFalse();
    expect(subField?.fromRecord?.(undefined, subRow)).toBe('ASS-1001');
    void subField?.suffixButtons?.[0].onClick(
      { values: { ispSubscriptionDisplay: 'ASS-1001' }, editing: true },
      {} as any,
    );
    expect(closeAll).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/isp/subscriptions'], {
      queryParams: { search: 'ASS-1001' },
    });
  });

  it('omits tenant-only origin and subscription columns on the platform desk', () => {
    const config = supportTicketsConfig('platform', dummyApi, dummyDialog);
    expect(config.columns.find((c) => c.id === 'origin')).toBeUndefined();
    expect(config.columns.find((c) => c.id === 'subscription')).toBeUndefined();
    expect(config.rowActions?.find((a) => a.key === 'open-subscription')).toBeUndefined();
    expect(config.fields.find((f) => f.key === 'ispSubscriptionDisplay')).toBeUndefined();
  });

  it('exposes only valid T3 lifecycle actions and keeps terminal states terminal', () => {
    expect(ticketStatusOptionsFor('open').map((option) => option.value)).toEqual([
      '',
      'in_progress',
      'pending',
      'resolved',
      'canceled',
    ]);
    expect(ticketStatusOptionsFor('resolved').map((option) => option.value)).toEqual(['', 'open', 'closed']);
    expect(ticketStatusOptionsFor('closed')).toEqual([
      { value: '', label: 'support.ticketLifecycle.keepCurrent' },
    ]);
    expect(TICKET_STATUS_TRANSITIONS.canceled).toEqual([]);
  });

  it('redacts the internal transfer note from the customer-safe timeline event', () => {
    expect(
      ticketTimelineMessage(
        { Type: 'transfer', IsInternal: 0, Message: 'internal secret', DestinationTeamName: 'Financeiro' },
        (key) => (key === 'support.ticketTimeline.transferPublicMessage' ? 'Seu chamado foi encaminhado ao setor {{setor}}.' : key),
      ),
    ).toBe('Seu chamado foi encaminhado ao setor Financeiro.');
    expect(ticketTimelineMessage({ Type: 'transfer', IsInternal: 1, Message: 'internal secret' }, (key) => key)).toBe(
      'internal secret',
    );
  });

  it('builds a required-note transfer payload with revision and stable idempotency key', () => {
    expect(buildTicketTransferPayload('team', '', '  internal note  ', 7, 'key-1')).toEqual({
      targetTeamUUID: 'team',
      targetAssignedToUserUUID: null,
      note: 'internal note',
      expectedRevision: 7,
      idempotencyKey: 'key-1',
    });
    expect(canSubmitTicketTransfer('team', '', ' note ')).toBeTrue();
    expect(canSubmitTicketTransfer('', 'agent', ' note ')).toBeTrue();
    expect(canSubmitTicketTransfer('team', '', '   ')).toBeFalse();
    expect(canSubmitTicketTransfer('', '', 'note')).toBeFalse();
    expect(canSubmitTicketTransfer('team', '', 'note', false)).toBeFalse();
    expect(ticketTransferErrorKey(404)).toBe('support.ticketTransfer.notFound');
    expect(ticketTransferErrorKey(409)).toBe('support.ticketTransfer.conflict');
  });

  it('shows an immutable snapshot only when the ticket payload says it is available', () => {
    expect(ticketSnapshotInfo({ Status: 'resolved', ResolutionSnapshotAt: '2027-01-01T00:00:00Z' })).toEqual({
      available: true,
      at: '2027-01-01T00:00:00Z',
    });
    expect(ticketSnapshotInfo({ Status: 'resolved' })).toEqual({ available: false, at: null });
  });
});
