import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '../../../services/api.service';
import { openPrivateFile } from '../../../shared/file-preview-dialog/private-file';
export { openPrivateFile } from '../../../shared/file-preview-dialog/private-file';
import { openDataViewerDialog } from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import {
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

/**
 * One Support model, two desks: the tenant desk (/support, a tenant answers its own customers)
 * and the platform desk (/system/support, the MNSCloud team answers tenants). Pages read the
 * desk from the route (`data.supportDesk`). Quick-create fields pass this scope explicitly
 * because the shared dialog host is outside the routed page's injector.
 */
export type SupportDesk = 'tenant' | 'platform';

export type SupportTicketRecord = ConfigurableCrudRecord & {
  ChannelCode?: string | null;
  channelCode?: string | null;
  ChannelName?: string | null;
  IspSubscriptionUUID?: string | null;
  ispSubscriptionUUID?: string | null;
  IspSubscriptionID?: string | null;
  ispSubscriptionID?: string | null;
  ResolutionSnapshotAt?: string | null;
  ResolutionSnapshotAvailable?: boolean | number | null;
  ConversationSnapshotAt?: string | null;
  ConversationSnapshotAvailable?: boolean | number | null;
};

export function ticketChannelCode(row: ConfigurableCrudRecord): string {
  return String(row['ChannelCode'] ?? row['channelCode'] ?? '').trim();
}

export function isCustomerPortalTicket(row: ConfigurableCrudRecord): boolean {
  return ticketChannelCode(row) === 'customer_portal';
}

export function ticketSubscriptionUUID(row: ConfigurableCrudRecord): string {
  return String(row['IspSubscriptionUUID'] ?? row['ispSubscriptionUUID'] ?? '').trim();
}

export function ticketSubscriptionID(row: ConfigurableCrudRecord): string {
  return String(row['IspSubscriptionID'] ?? row['ispSubscriptionID'] ?? '').trim();
}

export function ticketSubscriptionLink(
  row: ConfigurableCrudRecord,
): { path: string[]; queryParams: Record<string, string> } | null {
  const id = ticketSubscriptionID(row);
  if (!id) return null;
  return { path: ['/isp/subscriptions'], queryParams: { search: id } };
}

export function supportDesk(route: ActivatedRoute): SupportDesk {
  const desk = route.snapshot.data['supportDesk'];
  if (desk !== 'platform' && desk !== 'tenant') throw new Error('Support context is required');
  return desk;
}

export function supportBase(desk: SupportDesk): string {
  return desk === 'platform' ? 'system/support' : 'support';
}

export const TICKET_STATUS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'open', label: 'conversations.ticketStatus.open' },
  { value: 'in_progress', label: 'conversations.ticketStatus.in_progress' },
  { value: 'pending', label: 'conversations.ticketStatus.pending' },
  { value: 'resolved', label: 'conversations.ticketStatus.resolved' },
  { value: 'closed', label: 'conversations.ticketStatus.closed' },
  { value: 'canceled', label: 'conversations.ticketStatus.canceled' },
];

/** T3 lifecycle: closed and canceled are terminal, and every other move is explicit. */
export const TICKET_STATUS_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  open: ['in_progress', 'pending', 'resolved', 'canceled'],
  in_progress: ['open', 'pending', 'resolved', 'canceled'],
  pending: ['open', 'in_progress', 'resolved', 'canceled'],
  resolved: ['open', 'closed'],
  closed: [],
  canceled: [],
};

export function ticketStatusOptionsFor(status: unknown): readonly ConfigurableCrudOption[] {
  const current = String(status ?? '');
  const allowed = new Set(TICKET_STATUS_TRANSITIONS[current] ?? []);
  return [
    { value: '', label: 'support.ticketLifecycle.keepCurrent' },
    ...TICKET_STATUS_OPTIONS.filter((option) => allowed.has(String(option.value))),
  ];
}

export function ticketSnapshotInfo(row: ConfigurableCrudRecord): {
  available: boolean;
  at: string | null;
} {
  const at = String(row['ResolutionSnapshotAt'] ?? row['ConversationSnapshotAt'] ?? '').trim();
  const explicit = row['ResolutionSnapshotAvailable'] ?? row['ConversationSnapshotAvailable'];
  return { available: explicit === undefined ? Boolean(at) : Boolean(Number(explicit) || explicit === true), at: at || null };
}

export const ACTIVE_TICKET_STATUSES = ['open', 'in_progress', 'pending'];

export const TICKET_STATUS_FILTER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'active', label: 'Active tickets' },
  { value: '', label: 'All' },
  ...TICKET_STATUS_OPTIONS,
];

export function ticketStatusChip(value: unknown): string {
  if (value === 'resolved' || value === 'closed') return 'chip-success';
  if (value === 'canceled') return 'chip-skipped';
  if (value === 'pending') return 'chip-running';
  return 'chip-failed';
}

export const YES_NO_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 0, label: 'No' },
  { value: 1, label: 'Yes' },
];

const AUTHOR_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'agent', label: 'Support team' },
  { value: 'requester', label: 'Requester' },
  // AI triage replies and automatic status changes.
  { value: 'system', label: 'Support assistant' },
];

const EVENT_TYPE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'created', label: 'Ticket opened' },
  { value: 'reply', label: 'Reply' },
  { value: 'note', label: 'Internal note' },
  { value: 'status', label: 'Status changed' },
  { value: 'priority', label: 'Priority changed' },
  { value: 'assignment', label: 'Assignment changed' },
  { value: 'transfer', label: 'support.ticketTimeline.transfer' },
  { value: 'transfer_public', label: 'support.ticketTimeline.transferPublic' },
];

const ATTACHMENT_KIND_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'file', label: 'File' },
  { value: 'screenshot', label: 'Screen capture' },
  { value: 'diagnostics', label: 'Diagnostics' },
];

export const ATTACHMENT_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.log,.csv,.json';

function statusLabel(value: unknown, translate: (key: string) => string): string {
  const option = TICKET_STATUS_OPTIONS.find((item) => item.value === value);
  return option ? translate(option.label) : '';
}

export function ticketTimelineMessage(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  if (String(row['Type'] ?? '') === 'transfer_public') {
    const sector = String(row['DestinationTeamName'] ?? row['TeamName'] ?? row['DestinationName'] ?? '').trim();
    return translate('support.ticketTimeline.transferPublicMessage')
      .replace('{{setor}}', sector)
      .replace('{{sector}}', sector);
  }
  return String(row['Message'] ?? '') || statusLabel(row['StatusTo'], translate);
}

const optionLabel = (options: readonly ConfigurableCrudOption[], value: unknown) =>
  options.find((item) => item.value === value)?.label ?? String(value ?? '');

/**
 * Read-only view of one conversation entry: the whole message laid out in paragraphs and
 * lists, with who wrote it and when. Bound to the message cell and the row actions menu.
 */
function viewMessageAction(
  dialog: () => MatDialog,
  ticket: ConfigurableCrudRecord,
  team: boolean,
): ConfigurableCrudRowAction {
  return {
    key: 'view-message',
    label: 'View message',
    icon: 'visibility',
    run: (row) => {
      const status = TICKET_STATUS_OPTIONS.find((item) => item.value === row['StatusTo']);
      openDataViewerDialog(dialog(), {
        title: 'Message',
        description: `#${String(ticket['SupportTicketID'] ?? '')} · ${String(ticket['Subject'] ?? '')}`,
        details: [
          { label: 'Date', value: row['DateCreated'], kind: 'datetime' },
          {
            label: 'Author',
            value: optionLabel(AUTHOR_OPTIONS, row['AuthorKind']),
            translate: true,
          },
          { label: 'Name', value: row['CreatedByName'] },
          ...(team
            ? [
                {
                  label: 'Event',
                  value: optionLabel(EVENT_TYPE_OPTIONS, row['Type']),
                  translate: true,
                },
                {
                  label: 'Internal',
                  value: Number(row['IsInternal']) ? 'Yes' : 'No',
                  translate: true,
                },
              ]
            : []),
          { label: 'Status', value: status?.label, translate: true },
        ],
        sections: [{ title: 'Message', message: row['Message'] }],
      });
    },
  };
}

/** Agent timeline: public replies, internal notes and status moves in one place. */
export function agentTimelineCollection(
  desk: SupportDesk,
  ticket: ConfigurableCrudRecord,
  dialog: () => MatDialog,
): ConfigurableCrudConfig {
  const uuid = String(ticket['SupportTicketUUID'] ?? '');
  return defineCrud({
    endpoint: `${supportBase(desk)}/tickets/${uuid}/events`,
    uuidField: 'SupportTicketEventUUID',
    pageTitle: 'Ticket conversation',
    pageDescription: `#${String(ticket['SupportTicketID'] ?? '')} · ${String(ticket['Subject'] ?? '')}`,
    createTitle: 'Reply or add a note',
    dialogDescription:
      'Public replies are emailed to the requester; internal notes stay with the team.',
    emptyLabel: 'No messages yet.',
    savedMessage: 'Message recorded.',
    canEdit: false,
    canDelete: false,
    statusFilter: false,
    rowActions: [viewMessageAction(dialog, ticket, true)],
    initialValues: { message: '', isInternal: 0, status: '' },
    fields: [
      { key: 'message', label: 'Message', type: 'textarea', span: 4, required: true },
      {
        key: 'isInternal',
        label: 'Message visibility',
        type: 'search-select',
        options: [
          { value: 0, label: 'Public reply' },
          { value: 1, label: 'Internal note' },
        ],
        translateOptions: true,
        help: 'Internal notes are never shown to the requester.',
      },
      {
        key: 'status',
        label: 'Move ticket to',
        type: 'search-select',
        options: ticketStatusOptionsFor(ticket['Status']),
        translateOptions: true,
        help: ['closed', 'canceled'].includes(String(ticket['Status'] ?? ''))
          ? 'support.ticketLifecycle.terminal'
          : 'Use “Waiting for requester” when you asked for information.',
      },
    ],
    payload: (values) => ({
      message: values['message'],
      isInternal: Number(values['isInternal'] ?? 0),
      status: values['status'] || null,
    }),
    columns: [
      { id: 'date', field: 'DateCreated', label: 'Date', kind: 'datetime' },
      {
        id: 'author',
        field: 'AuthorKind',
        label: 'Author',
        kind: 'status',
        options: AUTHOR_OPTIONS,
        chipClass: (value) =>
          value === 'agent'
            ? 'chip-running'
            : value === 'requester'
              ? 'chip-success'
              : 'chip-skipped',
        detail: (row) => String(row['CreatedByName'] ?? ''),
      },
      {
        id: 'type',
        field: 'Type',
        label: 'Event',
        kind: 'status',
        options: EVENT_TYPE_OPTIONS,
        chipClass: () => 'chip-skipped',
      },
      {
        id: 'message',
        field: 'Message',
        label: 'Message',
        width: 'lg',
        rowAction: 'view-message',
        value: (row, translate) =>
          ticketTimelineMessage(row, translate),
      },
      { id: 'internal', field: 'IsInternal', label: 'Internal', kind: 'boolean' },
    ],
  });
}

/** Conversation messages linked to a ticket; the API keeps the cursor for a future load-more. */
export function conversationMessagesCollection(
  desk: SupportDesk,
  ticket: ConfigurableCrudRecord,
): ConfigurableCrudConfig {
  const uuid = String(ticket['SupportTicketUUID'] ?? '');
  return defineCrud({
    endpoint: `${supportBase(desk)}/tickets/${uuid}/conversation-messages`,
    uuidField: 'MessageUUID',
    pageTitle: 'conversations.ticketHistory.title',
    pageDescription: `#${String(ticket['SupportTicketID'] ?? '')} · ${String(ticket['Subject'] ?? '')}`,
    emptyLabel: 'conversations.ticketHistory.empty',
    canCreate: false,
    canEdit: false,
    canDelete: false,
    statusFilter: false,
    initialValues: {},
    fields: [],
    columns: [
      {
        id: 'date',
        field: 'CreatedAt',
        label: 'support.ticketConversation.date',
        kind: 'datetime',
      },
      {
        id: 'conversation',
        field: 'ConversationUUID',
        label: 'support.ticketConversation.conversation',
      },
      {
        id: 'author',
        field: 'AuthorName',
        label: 'support.ticketConversation.author',
        value: (row) => String(row['AuthorName'] ?? row['AuthorKind'] ?? ''),
      },
      {
        id: 'message',
        field: 'Body',
        label: 'support.ticketConversation.message',
        width: 'lg',
        value: (row) => String(row['Body'] ?? row['Media'] ?? row['AttachmentReference'] ?? ''),
      },
      {
        id: 'internal',
        field: 'IsInternal',
        label: 'support.ticketConversation.visibility',
        kind: 'status',
        options: [
          { value: 0, label: 'support.ticketConversation.publicReply' },
          { value: 1, label: 'support.ticketConversation.internalNote' },
        ],
        chipClass: (value) => (Number(value) ? 'chip-warning' : 'chip-success'),
      },
    ],
  });
}

/** Requester conversation in the help center: public messages only. */
export function helpConversationCollection(
  ticket: ConfigurableCrudRecord,
  dialog: () => MatDialog,
): ConfigurableCrudConfig {
  const uuid = String(ticket['SupportTicketUUID'] ?? '');
  const open = !['closed', 'canceled'].includes(String(ticket['Status'] ?? ''));
  return defineCrud({
    endpoint: `help/tickets/${uuid}/messages`,
    uuidField: 'SupportTicketEventUUID',
    pageTitle: 'Ticket conversation',
    pageDescription: `#${String(ticket['SupportTicketID'] ?? '')} · ${String(ticket['Subject'] ?? '')}`,
    createTitle: 'Reply to the support team',
    dialogDescription: 'Your answer goes back to the support team queue.',
    emptyLabel: 'No messages yet.',
    savedMessage: 'Message sent.',
    canCreate: open,
    canEdit: false,
    canDelete: false,
    statusFilter: false,
    rowActions: [viewMessageAction(dialog, ticket, false)],
    initialValues: { message: '' },
    fields: [{ key: 'message', label: 'Message', type: 'textarea', span: 4, required: true }],
    columns: [
      { id: 'date', field: 'DateCreated', label: 'Date', kind: 'datetime' },
      {
        id: 'author',
        field: 'AuthorKind',
        label: 'Author',
        kind: 'status',
        options: AUTHOR_OPTIONS,
        chipClass: (value) =>
          value === 'agent'
            ? 'chip-running'
            : value === 'requester'
              ? 'chip-success'
              : 'chip-skipped',
        detail: (row) => String(row['CreatedByName'] ?? ''),
      },
      {
        id: 'message',
        field: 'Message',
        label: 'Message',
        width: 'lg',
        rowAction: 'view-message',
        value: (row, translate) =>
          String(row['Message'] ?? '') || statusLabel(row['StatusTo'], translate),
      },
    ],
  });
}

/** Attachments of a ticket; `base` is support, system/support or help. */
export function attachmentsCollection(
  api: () => ApiService,
  dialog: () => MatDialog,
  base: string,
  ticket: ConfigurableCrudRecord,
  agent: boolean,
): ConfigurableCrudConfig {
  const uuid = String(ticket['SupportTicketUUID'] ?? '');
  const endpoint = `${base}/tickets/${uuid}/attachments`;
  return defineCrud({
    endpoint,
    uuidField: 'SupportTicketAttachmentUUID',
    pageTitle: 'Ticket attachments',
    pageDescription: `#${String(ticket['SupportTicketID'] ?? '')} · ${String(ticket['Subject'] ?? '')}`,
    createTitle: 'Attach a file',
    dialogDescription: 'Images, PDF or text files (txt, log, csv, json) up to 10 MB.',
    emptyLabel: 'No attachments.',
    savedMessage: 'File attached.',
    canEdit: false,
    canDelete: false,
    statusFilter: false,
    createUpload: { fileField: 'file', formField: 'file' },
    initialValues: { file: null },
    fields: [
      {
        key: 'file',
        label: 'File',
        type: 'file',
        accept: ATTACHMENT_ACCEPT,
        required: true,
        span: 4,
      },
    ],
    rowActions: [
      {
        key: 'download',
        label: 'Open file',
        icon: 'open_in_new',
        run: (row) =>
          openPrivateFile(
            api(),
            `${endpoint}/${String(row['SupportTicketAttachmentUUID'])}/content`,
            {
              dialog: dialog(),
              contentType: String(row['ContentType'] ?? ''),
              fileName: String(row['FileName'] ?? 'attachment'),
            },
          ),
      },
    ],
    columns: [
      { id: 'name', field: 'FileName', label: 'File', kind: 'identity' },
      {
        id: 'kind',
        field: 'Kind',
        label: 'Kind',
        kind: 'status',
        options: ATTACHMENT_KIND_OPTIONS,
        chipClass: () => 'chip-skipped',
      },
      {
        id: 'size',
        field: 'SizeBytes',
        label: 'Size',
        value: (row) => `${Math.max(1, Math.round(Number(row['SizeBytes'] ?? 0) / 1024))} KB`,
      },
      ...(agent
        ? [{ id: 'internal', field: 'IsInternal', label: 'Internal', kind: 'boolean' as const }]
        : []),
      { id: 'author', field: 'CreatedByName', label: 'Sent by' },
      { id: 'date', field: 'DateCreated', label: 'Date', kind: 'datetime' },
    ],
  });
}
