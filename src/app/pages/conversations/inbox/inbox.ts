// crud-template-exempt: Dedicated omnichannel cockpit and kanban board workspace for live conversations.
// Full-height workspace (src/styles/_workspace.scss): only the panes scroll, never the page.

import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { filter, firstValueFrom, tap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { PhoneDockService } from '../../../shared/phone-dock/phone-dock.service';
import { AuthService } from '../../../services/auth.service';
import { TenantService } from '../../../services/tenant.service';
import { PhoneDialer } from '../../../shared/phone-dock/phone-dialer';
import { watchConversationChanges } from '../conversation-events';
import {
  CONNECTION_LOOKUP,
  CONVERSATION_PRIORITIES,
  linkContactForm,
} from '../conversation-options';
import { ConfigurableCrudCollectionDialog } from '../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AUTOMATION_PERMISSIONS } from '../../automation/automation-adapter';
import { openRunAutomation } from './run-automation-dialog';
import { openConversationCloseDialog } from '../close-dialog';
import { CONVERSATION_QUICK_REPLIES_CONFIG, QuickReply } from '../quick-replies/quick-replies';
import { MnsComposerInputDirective } from '../../../shared/composer/composer-input.directive';
import {
  attachmentDecision,
  ChannelCapabilities,
  ConversationsChannelCapabilitiesService,
  DeliveryReceiptState,
  deliveryReceiptState,
} from '../channel-capabilities';

export interface ConversationItem {
  CnvUUID: string;
  ChannelConnectionChcUUID?: string;
  ChannelName?: string;
  ChannelKind?: string;
  ConversationAccountCvaUUID?: string | null;
  AccountName?: string;
  ContactName?: string;
  ContactPhone?: string;
  ContactEmail?: string;
  ContactExternalId?: string;
  LastMessage?: string;
  CnvUnreadCount: number;
  CnvState: 'open' | 'pending' | 'snoozed' | 'resolved';
  CnvPriority: 'low' | 'normal' | 'high' | 'urgent';
  AssignedUserUsrUUID?: string | null;
  AssignedName?: string | null;
  CnvLastMessageAt?: string | null;
  CnvSubject?: string | null;
  CnvServiceWindowEndsAt?: string | null;
  CnvSnoozedUntil?: string | null;
  CnvRevision?: number;
  SupportTicketStkUUID?: string | null;
  SupportTicketProtocol?: string | null;
  SupportTicketStatus?: string | null;
  SupportTicketTypeCode?: string | null;
  CnvClosedBy?: 'agent' | 'customer' | 'inactivity' | 'system' | null;
  CloseReasonCode?: string | null;
  CloseReasonName?: string | null;
  CnvCloseNote?: string | null;
  CnvReopenCount?: number;
  RegCustomerRcuUUID?: string | null;
  CustomerName?: string | null;
  CrmContactCcoUUID?: string | null;
  CrmContactName?: string | null;
  CrmLeadCleUUID?: string | null;
  CrmLeadName?: string | null;
  OfferExpiresAt?: string | null;
  AssigneePresence?: PresenceStatus | null;
  channelCapabilities?: ChannelCapabilities | null;
}

export type PresenceStatus = 'available' | 'busy' | 'away' | 'offline';

export const PRESENCE_STATUSES: readonly PresenceStatus[] = [
  'available',
  'busy',
  'away',
  'offline',
];

export interface PresenceItem {
  AgentUserUUID?: string;
  CvpStatus: PresenceStatus;
  CvpMobileDuty: number | boolean;
  CvpCapacity: number;
  CvpShiftEndsAt?: string | null;
  CvpLastHeartbeatAt?: string | null;
  OpenAssigned?: number;
  Eligible?: number | boolean;
  /** UTC: in a phone call (or its wrap-up) until; no automatic offers meanwhile. */
  CvpOnCallUntil?: string | null;
}

export interface PresenceTeamMember {
  AgentUserUUID: string;
  Name: string;
  CvpStatus: PresenceStatus;
  CvpMobileDuty?: number | boolean;
  CvpCapacity?: number;
  OpenAssigned?: number;
  Eligible?: number | boolean;
  CvpOnCallUntil?: string | null;
}

/** Remaining time of an offer as m:ss (0:00 once expired); null when there is no offer. */
export function offerRemaining(expiresAt: string | null | undefined, now: number): string | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return null;
  const total = Math.max(0, Math.ceil((end - now) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const HEARTBEAT_MS = 60_000;

export type MediaScanState = 'pending' | 'clean' | 'infected' | 'skipped' | 'unavailable';

/** Display scan state: `unavailable` is final (scan failed 5 times, file blocked). */
export type DisplayScanState = 'pending' | 'infected' | 'unavailable' | 'clean';

export interface MessageItem {
  CnmUUID: string;
  CnmSentAt: string;
  CnmAuthorType: 'contact' | 'agent' | 'bot' | 'system';
  AuthorName?: string | null;
  CnmDirection: 'inbound' | 'outbound' | 'internal';
  CnmBody: string;
  CnmKind: 'text' | 'note' | 'image' | 'audio' | 'video' | 'document' | 'template';
  CnmDelivery: 'received' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  CnmMediaJson?: MessageMedia | string | null;
  CnmMediaImportState?: 'none' | 'pending' | 'done' | 'failed' | null;
  CnmMediaScanState?: MediaScanState | null;
  CnmError?: string | null;
  /** App phone call recorded on the timeline (dock-ux-u7b-call-timeline); null otherwise. */
  Call?: MessageCall | null;
}

/** Call summary of a timeline message written when an App phone call ended. */
export interface MessageCall {
  Direction: 'incoming' | 'outgoing';
  Result: 'answered' | 'missed' | 'unanswered';
  DurationSeconds?: number | null;
  AgentName?: string | null;
}

/** m:ss (or h:mm:ss) of a call duration in seconds. */
export function callDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const ss = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Shape of `CnmMediaJson` (never a URL; files are read through the authenticated proxy). */
export interface MessageMedia {
  storageBucketUUID: string;
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  sha256?: string;
  durationMs?: number | null;
  voice?: number;
  kind?: string;
  scan?: 'pending' | 'clean' | 'skipped';
}

/** Display scan state of a media message: NULL, `clean` and `skipped` all display as clean. */
export function normalizeMediaScanState(state?: string | null): DisplayScanState {
  if (state === 'pending' || state === 'infected' || state === 'unavailable') return state;
  return 'clean';
}

/** Translation key of the notice shown for a non-clean scan state. */
export function scanNoticeKey(state: DisplayScanState): string {
  if (state === 'pending') return 'conversations.mediaScanPending';
  if (state === 'unavailable') return 'conversations.mediaScanUnavailable';
  return 'conversations.fileInfected';
}

/** Parses `CnmMediaJson` (object or JSON text); null when absent or malformed. */
export function messageMedia(msg: Pick<MessageItem, 'CnmMediaJson'>): MessageMedia | null {
  let raw: unknown = msg.CnmMediaJson;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object') return null;
  const media = raw as MessageMedia;
  return typeof media.key === 'string' && media.key ? media : null;
}

export function formatFileSize(bytes?: number | null): string {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Translation key of an upload/send/proxy error code of the conversations media contract. */
export function attachmentErrorKey(code: unknown): string | null {
  switch (code) {
    case 'CONVERSATION_STORAGE_UNAVAILABLE':
      return 'conversations.storageUnavailable';
    case 'FILE_SCAN_PENDING':
      return 'conversations.mediaScanPending';
    case 'FILE_SCAN_INFECTED':
      return 'conversations.fileInfected';
    case 'FILE_SCAN_UNAVAILABLE':
      return 'conversations.mediaScanUnavailable';
    case 'FILE_SCAN_TOO_LARGE':
      return 'conversations.fileTooLarge';
    case 'DOCUMENT_SCAN_UNAVAILABLE':
      return 'conversations.scanUnavailable';
    case 'FILE_SCAN_REJECTED':
      return 'conversations.fileRejected';
    default:
      return null;
  }
}

/** API error code of an HttpErrorResponse (`error.code`, `error.error.code`, or JSON string). */
export function apiErrorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  let body: unknown = (err as { error?: unknown }).error;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  if (body && typeof body === 'object') {
    const direct = (body as { code?: unknown }).code;
    if (typeof direct === 'string') return direct;
    const nested = (body as { error?: { code?: unknown } }).error;
    if (nested && typeof nested === 'object' && typeof nested.code === 'string') return nested.code;
  }
  const own = (err as { code?: unknown }).code;
  return typeof own === 'string' ? own : null;
}

/** Reads the API error code also when `responseType: 'blob'` wraps a JSON error body in a Blob. */
export async function readApiErrorCode(err: unknown): Promise<string | null> {
  const sync = apiErrorCode(err);
  if (sync) return sync;
  if (!err || typeof err !== 'object') return null;
  const body = (err as { error?: unknown }).error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return apiErrorCode({ error: await body.text() });
    } catch {
      return null;
    }
  }
  return null;
}

/** Maps a proxy error (`409 FILE_SCAN_PENDING` / `422 FILE_SCAN_INFECTED`) to a scan state. */
export function proxyScanState(
  err: unknown,
  code?: string | null,
): 'pending' | 'infected' | 'unavailable' | null {
  const resolved = code !== undefined ? code : apiErrorCode(err);
  if (resolved === 'FILE_SCAN_PENDING') return 'pending';
  if (resolved === 'FILE_SCAN_INFECTED') return 'infected';
  if (resolved === 'FILE_SCAN_UNAVAILABLE') return 'unavailable';
  return null;
}

export type InboxLayout = 'wide' | 'medium' | 'phone';

/** Width of the workspace (not of the window) at which the panes rearrange. */
export function inboxLayoutFor(width: number): InboxLayout {
  if (width <= 760) return 'phone';
  if (width <= 1180) return 'medium';
  return 'wide';
}

const DELIVERY_ICONS: Record<string, string> = {
  queued: 'schedule',
  sent: 'check',
  delivered: 'done_all',
  read: 'done_all',
  failed: 'error',
};

/** First word of a name in title case ("ELTON BAHIA" -> "Elton"). */
export function firstName(name?: string | null): string {
  const first =
    String(name || '')
      .trim()
      .split(/\s+/)[0] || '';
  return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : '';
}

/** Fills the quick reply variables; an unknown value leaves the text readable (no braces). */
export function fillQuickReply(
  body: string,
  values: { contact?: string; agent?: string; company?: string },
): string {
  return body
    .replace(/\{\{\s*contato\.nome\s*\}\}/gi, values.contact || '')
    .replace(/\{\{\s*atendente\.nome\s*\}\}/gi, values.agent || '')
    .replace(/\{\{\s*empresa\.nome\s*\}\}/gi, values.company || '')
    .replace(/ +([,.!?])/g, '$1')
    .replace(/,([!?.])/g, '$1')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** The `/query` token right before the caret, or null when the caret is not on one. */
export function slashTokenAt(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = /(^|\s)\/([^\s/]*)$/.exec(before);
  if (!match) return null;
  return { start: before.length - match[2].length - 1, query: match[2] };
}

function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Audio context may be restricted before first user gesture
  }
}

function newConversationConfig() {
  return defineCrud({
    endpoint: 'conversations',
    uuidField: 'CnvUUID',
    pageTitle: 'Start conversation',
    pageDescription:
      'Conversations with customers and contacts from every connected channel, in one place: reply, add internal notes, assign and resolve.',
    createTitle: 'Start conversation',
    canDelete: false,
    canEdit: false,
    serverSidePagination: false,
    columns: [],
    initialValues: {
      connection: '',
      name: '',
      phone: '',
      email: '',
      subject: '',
      priority: 'normal',
    },
    fields: [
      {
        key: 'connection',
        source: 'ChannelConnectionChcUUID',
        label: 'Channel',
        type: 'search-select',
        required: true,
        remoteLookup: CONNECTION_LOOKUP,
      },
      {
        key: 'name',
        source: 'ContactName',
        label: 'Contact name',
      },
      {
        key: 'phone',
        source: 'ContactPhone',
        label: 'Contact phone',
        placeholder: '+5592999990000',
        help: 'International format with country code.',
      },
      {
        key: 'email',
        source: 'ContactEmail',
        label: 'Contact e-mail',
        type: 'email',
      },
      {
        key: 'subject',
        source: 'CnvSubject',
        label: 'Subject',
      },
      {
        key: 'priority',
        source: 'CnvPriority',
        label: 'Priority',
        type: 'search-select',
        options: CONVERSATION_PRIORITIES,
        translateOptions: true,
      },
    ],
    payload: (values) => ({
      ChannelConnectionChcUUID: values['connection'],
      contact: {
        name: values['name'] || undefined,
        phone: values['phone'] || undefined,
        email: values['email'] || undefined,
      },
      CnvSubject: values['subject'] || undefined,
      CnvPriority: values['priority'] || 'normal',
    }),
  });
}

@Component({
  selector: 'app-conversations-inbox',
  standalone: true,
  imports: [
    CommonModule,
    MnsComposerInputDirective,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    MNS_MENU,
  ],
  templateUrl: './inbox.html',
  styleUrls: ['./inbox.scss'],
})
export class ConversationsInboxPage {
  private readonly api = inject(ApiService);
  private readonly channelCapabilitiesService = inject(ConversationsChannelCapabilitiesService);
  private readonly auth = inject(AuthService);
  private readonly tenants = inject(TenantService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly phoneDialer = inject(PhoneDialer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly phoneDock = inject(PhoneDockService);
  private readonly datePipe = new DatePipe('en-US');

  readonly timelineContainer = viewChild<ElementRef<HTMLDivElement>>('timelineContainer');
  readonly composerInput = viewChild<ElementRef<HTMLTextAreaElement>>('composerInput');

  // State Signals
  readonly viewMode = signal<'cockpit' | 'kanban'>('cockpit');
  readonly conversations = signal<ConversationItem[]>([]);
  readonly selectedConversation = signal<ConversationItem | null>(null);
  readonly fallbackChannelCapabilities = signal<Record<string, ChannelCapabilities>>({});
  readonly messages = signal<MessageItem[]>([]);
  readonly loadingConversations = signal(false);
  readonly loadingMessages = signal(false);
  readonly sendingMessage = signal(false);

  // Layout: the panes follow the workspace width; on phones one pane is shown at a time.
  readonly layout = signal<InboxLayout>('wide');
  readonly mobilePane = signal<'list' | 'chat'>('list');

  // Filters & Composer
  readonly searchQuery = signal('');
  readonly stateFilter = signal<string>('active');
  readonly assigneeFilter = signal<string>('all');
  readonly channelFilter = signal<string>('all');
  readonly replyKind = signal<'text' | 'note'>('text');
  readonly replyText = signal('');
  readonly attachment = signal<{ file: File; progress: number } | null>(null);
  readonly mediaUrls = signal<Record<string, string>>({});
  readonly mediaScanOverrides = signal<Record<string, 'pending' | 'infected' | 'unavailable'>>({});
  private readonly mediaRequested = new Set<string>();
  private readonly mediaBlobUrls = new Set<string>();
  private pendingMessage: {
    conversationUUID: string;
    body: string;
    kind: 'text' | 'note';
    clientMessageId: string;
  } | null = null;
  readonly showContactDetails = signal(true);
  readonly draggedConversation = signal<ConversationItem | null>(null);

  // Quick replies (tenant records; `/shortcut` in the composer)
  readonly quickReplies = signal<QuickReply[]>([]);
  readonly quickRepliesOpen = signal(false);
  readonly quickReplyQuery = signal('');
  readonly quickReplyIndex = signal(0);
  private quickReplyStart = -1;

  // Computed signals
  readonly currentUser = computed(() => this.auth.user());

  readonly stateFilters = [
    { value: 'active', label: 'conversations.filterActive' },
    { value: 'all', label: 'conversations.filterAll' },
    { value: 'open', label: 'conversations.filterOpen' },
    { value: 'pending', label: 'conversations.filterPending' },
    { value: 'snoozed', label: 'conversations.filterSnoozed' },
    { value: 'resolved', label: 'conversations.filterResolved' },
  ];

  readonly assigneeFilters = [
    { value: 'all', label: 'conversations.filterAllAssignees' },
    { value: 'me', label: 'conversations.filterAssignedMe' },
    { value: 'unassigned', label: 'conversations.filterUnassigned' },
  ];

  readonly stateFilterLabel = computed(
    () => this.stateFilters.find((f) => f.value === this.stateFilter())?.label ?? '',
  );
  readonly assigneeFilterLabel = computed(
    () => this.assigneeFilters.find((f) => f.value === this.assigneeFilter())?.label ?? '',
  );

  /** Channel kinds present in the loaded conversations, for the channel filter. */
  readonly channelKinds = computed(() => [
    ...new Set(this.conversations().map((c) => this.channelGroup(c.ChannelKind))),
  ]);

  readonly filteredConversations = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const st = this.stateFilter();
    const as = this.assigneeFilter();
    const ch = this.channelFilter();
    const myUuid = this.currentUser()?.uuid;

    return this.conversations().filter((c) => {
      if (q) {
        const text =
          `${c.ContactName || ''} ${c.ContactPhone || ''} ${c.ContactEmail || ''} ${c.ContactExternalId || ''} ${c.CnvSubject || ''} ${c.LastMessage || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      if (st === 'active') {
        if (c.CnvState === 'resolved') return false;
      } else if (st !== 'all' && c.CnvState !== st) {
        return false;
      }

      if (as === 'me') {
        if (!myUuid || c.AssignedUserUsrUUID !== myUuid) return false;
      } else if (as === 'unassigned') {
        if (c.AssignedUserUsrUUID) return false;
      }

      if (ch !== 'all' && this.channelGroup(c.ChannelKind) !== ch) return false;

      return true;
    });
  });

  readonly unreadCount = computed(() =>
    this.conversations().reduce((acc, c) => acc + (Number(c.CnvUnreadCount) || 0), 0),
  );

  readonly kanbanColumns = computed(() => {
    const all = this.filteredConversations();
    return {
      waiting: all.filter((c) => c.CnvState === 'open' && !c.AssignedUserUsrUUID),
      active: all.filter((c) => c.CnvState === 'open' && Boolean(c.AssignedUserUsrUUID)),
      pending: all.filter((c) => c.CnvState === 'pending'),
      snoozed: all.filter((c) => c.CnvState === 'snoozed'),
      resolved: all.filter((c) => c.CnvState === 'resolved'),
    };
  });

  readonly kanbanStages = computed(() => {
    const cols = this.kanbanColumns();
    return [
      { key: 'waiting' as const, title: 'conversations.waitingQueue', items: cols.waiting },
      { key: 'active' as const, title: 'conversations.inProgress', items: cols.active },
      { key: 'pending' as const, title: 'conversations.waitingCustomer', items: cols.pending },
      { key: 'snoozed' as const, title: 'conversations.stageSnoozed', items: cols.snoozed },
      { key: 'resolved' as const, title: 'conversations.stageResolved', items: cols.resolved },
    ];
  });

  readonly isWindowClosed = computed(() => {
    const sel = this.selectedConversation();
    if (!sel?.CnvServiceWindowEndsAt) return false;
    const expiry = new Date(sel.CnvServiceWindowEndsAt).getTime();
    return !Number.isNaN(expiry) && expiry < Date.now();
  });

  /** Short hint on phones, where the full hint would wrap inside the one-line field. */
  readonly composerPlaceholder = computed(() => {
    if (this.replyKind() === 'note') return 'conversations.typeNotePlaceholder';
    return this.layout() === 'phone'
      ? 'conversations.typeReplyShort'
      : 'conversations.typeReplyPlaceholder';
  });

  /** Active replies offered in the selected conversation's account (shared ones included). */
  readonly availableQuickReplies = computed(() => {
    const account = this.selectedConversation()?.ConversationAccountCvaUUID ?? null;
    return this.quickReplies().filter(
      (r) =>
        Number(r.CqrStatus) === 1 &&
        (!r.ConversationAccountCvaUUID || r.ConversationAccountCvaUUID === account),
    );
  });

  readonly selectedChannelCapabilities = computed<ChannelCapabilities | null>(() => {
    const conversation = this.selectedConversation();
    return (
      conversation?.channelCapabilities ??
      (conversation?.ChannelKind
        ? (this.fallbackChannelCapabilities()[conversation.ChannelKind] ?? null)
        : null)
    );
  });

  readonly quickRepliesAvailable = computed(
    () =>
      this.selectedChannelCapabilities() === null ||
      this.selectedChannelCapabilities()?.interactive === true,
  );
  readonly attachmentsAvailable = computed(
    () =>
      this.selectedChannelCapabilities() === null ||
      this.selectedChannelCapabilities()?.media === true,
  );

  readonly quickReplyMatches = computed(() => {
    const q = this.quickReplyQuery().toLowerCase();
    if (!q) return this.availableQuickReplies();
    return this.availableQuickReplies().filter(
      (r) =>
        r.CqrShortcut.toLowerCase().startsWith(q) ||
        r.CqrTitle.toLowerCase().includes(q) ||
        r.CqrBody.toLowerCase().includes(q),
    );
  });

  // Presence (status selector, heartbeat, team dots) and offers
  readonly presenceStatuses = PRESENCE_STATUSES;
  readonly presence = signal<PresenceItem | null>(null);
  readonly team = signal<PresenceTeamMember[]>([]);
  readonly now = signal(Date.now());
  readonly presenceStatus = computed<PresenceStatus>(() => this.presence()?.CvpStatus ?? 'offline');
  /** Phone call note beside the own status: live call from the dock, else the server wrap-up. */
  readonly callNote = computed<string | null>(() => {
    if (this.phoneDock.currentCall()?.answered) return 'conversations.presence.onCall';
    return this.onCall(this.presence()?.CvpOnCallUntil) ? 'conversations.presence.wrapUp' : null;
  });

  constructor() {
    queueMicrotask(() => {
      void this.loadConversations();
      void this.loadQuickReplies();
      void this.loadPresence();
    });
    this.startPresenceTimers();
    watchConversationChanges(
      this.api,
      this.destroyRef,
      (changes) => this.handleRealtimeChanges(changes),
      () => {
        void this.loadConversations(true).then(() => {
          const current = this.selectedConversation();
          if (current) void this.loadMessages(current.CnvUUID, true);
        });
      },
    );
    afterNextRender(() => this.observeWidth());
  }

  /** Heartbeat every 60 s while the tab is visible, plus the 1 s tick of the offer countdown. */
  private startPresenceTimers(): void {
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    // One beat as soon as the inbox opens, then every 60 s while the tab is visible.
    if (visible()) void this.sendHeartbeat();
    const heartbeat = setInterval(() => {
      if (visible()) void this.sendHeartbeat();
    }, HEARTBEAT_MS);
    const onVisibility = () => {
      if (visible()) void this.sendHeartbeat();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    const tick = setInterval(() => {
      if (this.conversations().some((c) => c.OfferExpiresAt)) this.now.set(Date.now());
    }, 1000);
    this.destroyRef.onDestroy(() => {
      clearInterval(heartbeat);
      clearInterval(tick);
      this.revokeMediaUrls();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    });
  }

  async loadPresence(): Promise<void> {
    try {
      const resp = await this.api.get<{ data: PresenceItem }>('conversations/presence');
      this.presence.set(resp.data?.CvpStatus ? resp.data : null);
    } catch {
      this.presence.set(null);
    }
  }

  async sendHeartbeat(): Promise<void> {
    try {
      const resp = await this.api.post<{ data: PresenceItem }>(
        'conversations/presence/heartbeat',
        {},
      );
      if (resp?.data?.CvpStatus) this.presence.set(resp.data);
    } catch {
      // The next beat retries; the server flips to away after 15 minutes of silence.
    }
  }

  /** A shift end already in the past is never re-sent (the API would read it as today's). */
  private liveShiftEnd(value?: string | null): string | null {
    if (!value) return null;
    const ms = Date.parse(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
    return Number.isFinite(ms) && ms > Date.now() ? value : null;
  }

  async setPresenceStatus(status: PresenceStatus): Promise<void> {
    const current = this.presence();
    try {
      const resp = await this.api.put<{ data: PresenceItem }>('conversations/presence', {
        status,
        mobileDuty: Boolean(Number(current?.CvpMobileDuty ?? 0)),
        capacity: Number(current?.CvpCapacity ?? 5),
        shiftEndsAt: this.liveShiftEnd(current?.CvpShiftEndsAt),
      });
      if (resp?.data?.CvpStatus) this.presence.set(resp.data);
    } catch {
      this.snackBar.open(this.t('conversations.presenceFailed'), 'OK', { duration: 3000 });
    }
  }

  /** True while a CvpOnCallUntil is still in the future. */
  onCall(until: string | null | undefined): boolean {
    return Boolean(until) && Date.parse(until as string) > this.now();
  }

  presenceLabel(status?: string | null): string {
    return `conversations.presence.${status || 'offline'}`;
  }

  async loadTeam(account?: string | null): Promise<void> {
    try {
      const query = account ? `?accountUUID=${encodeURIComponent(account)}` : '';
      const resp = await this.api.get<{ data: { items: PresenceTeamMember[] } }>(
        `conversations/presence/team${query}`,
      );
      this.team.set(resp.data?.items ?? []);
    } catch {
      this.team.set([]);
    }
  }

  async transferTo(conv: ConversationItem, member: PresenceTeamMember): Promise<void> {
    try {
      await this.api.put(`conversations/${conv.CnvUUID}`, {
        CnvRevision: conv.CnvRevision,
        AssignedUserUsrUUID: member.AgentUserUUID,
        CnvState: 'open',
      });
      this.snackBar.open(this.t('conversations.transferSuccess'), 'OK', { duration: 2500 });
      await this.refreshSelected(conv.CnvUUID);
    } catch {
      this.snackBar.open(this.t('conversations.transferFailed'), 'OK', { duration: 3000 });
    }
  }

  private async refreshSelected(uuid: string): Promise<void> {
    await this.loadConversations(true);
    const updated = this.conversations().find((c) => c.CnvUUID === uuid);
    if (updated && this.selectedConversation()?.CnvUUID === uuid) {
      this.selectedConversation.set(updated);
    }
  }

  /** The offer waits for me: assigned to me with an expiry still set. */
  isMyOffer(conv: ConversationItem): boolean {
    const me = this.currentUser()?.uuid;
    return Boolean(me && conv.OfferExpiresAt && conv.AssignedUserUsrUUID === me);
  }

  offerCountdown(conv: ConversationItem): string | null {
    return offerRemaining(conv.OfferExpiresAt, this.now());
  }

  async acceptOffer(conv: ConversationItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    try {
      await this.api.post(`conversations/${conv.CnvUUID}/accept`, {});
    } catch {
      this.snackBar.open(this.t('conversations.acceptFailed'), 'OK', { duration: 3000 });
    }
    await this.refreshSelected(conv.CnvUUID);
  }

  /** Follows the workspace width (sidebar open or compact included) with a ResizeObserver. */
  private observeWidth(): void {
    const element = this.host.nativeElement as HTMLElement;
    if (typeof ResizeObserver === 'undefined' || !element) return;
    const apply = (width: number) => {
      const next = inboxLayoutFor(width);
      if (next === this.layout()) return;
      this.layout.set(next);
      // The contact panel is a column only on wide screens; elsewhere it opens on demand.
      this.showContactDetails.set(next === 'wide');
    };
    apply(element.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => apply(entries[0].contentRect.width));
    observer.observe(element);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  setViewMode(mode: 'cockpit' | 'kanban'): void {
    this.viewMode.set(mode);
    if (mode === 'kanban') this.mobilePane.set('list');
  }

  setStateFilter(val: string): void {
    if (val === this.stateFilter()) return;
    this.stateFilter.set(val);
    void this.loadConversations();
  }

  setAssigneeFilter(val: string): void {
    this.assigneeFilter.set(val);
  }

  setChannelFilter(val: string): void {
    this.channelFilter.set(val);
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  setReplyKind(kind: 'text' | 'note'): void {
    this.replyKind.set(kind);
  }

  backToList(): void {
    this.mobilePane.set('list');
    if (this.layout() !== 'wide') this.showContactDetails.set(false);
  }

  onTextInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.replyText.set(target.value);
    this.autoGrow(target);
    const token = slashTokenAt(target.value, target.selectionStart ?? target.value.length);
    if (token && this.quickRepliesAvailable()) {
      this.quickReplyStart = token.start;
      this.openQuickReplies(token.query);
    } else if (this.quickReplyStart >= 0) {
      this.closeQuickReplies();
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (this.quickRepliesOpen()) {
      const items = this.quickReplyMatches();
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (items.length) {
          const step = event.key === 'ArrowDown' ? 1 : items.length - 1;
          this.quickReplyIndex.set((this.quickReplyIndex() + step) % items.length);
          this.scrollActiveQuickReply();
        }
        return;
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && items.length) {
        event.preventDefault();
        this.insertQuickReply(items[Math.min(this.quickReplyIndex(), items.length - 1)]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeQuickReplies();
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.sendMessage();
    }
  }

  /** Opens the list from the toolbar button (no `/` token: the reply is appended). */
  toggleQuickReplies(): void {
    if (!this.quickRepliesAvailable()) return;
    if (this.quickRepliesOpen()) {
      this.closeQuickReplies();
      return;
    }
    this.quickReplyStart = -1;
    this.openQuickReplies('');
  }

  private openQuickReplies(query: string): void {
    if (query !== this.quickReplyQuery() || !this.quickRepliesOpen()) this.quickReplyIndex.set(0);
    this.quickReplyQuery.set(query);
    this.quickRepliesOpen.set(true);
  }

  closeQuickReplies(): void {
    this.quickRepliesOpen.set(false);
    this.quickReplyQuery.set('');
    this.quickReplyStart = -1;
  }

  quickReplyText(reply: QuickReply): string {
    const conv = this.selectedConversation();
    return fillQuickReply(reply.CqrBody, {
      contact: firstName(conv?.ContactName),
      agent: firstName(this.currentUser()?.firstName),
      company: this.tenants.selectedTenant()?.EnvironmentName || '',
    });
  }

  insertQuickReply(reply: QuickReply): void {
    const text = this.quickReplyText(reply);
    const input = this.composerInput()?.nativeElement;
    const current = this.replyText();
    let next: string;
    let caret: number;
    if (this.quickReplyStart >= 0) {
      const end = input?.selectionStart ?? current.length;
      next = current.slice(0, this.quickReplyStart) + text + current.slice(end);
      caret = this.quickReplyStart + text.length;
    } else {
      next = current.trim() ? `${current.replace(/\s*$/, '')} ${text}` : text;
      caret = next.length;
    }
    this.replyText.set(next);
    this.closeQuickReplies();
    if (input) {
      input.value = next;
      this.autoGrow(input);
      setTimeout(() => {
        input.focus();
        input.setSelectionRange(caret, caret);
      });
    }
  }

  private scrollActiveQuickReply(): void {
    setTimeout(() =>
      this.host.nativeElement
        .querySelector('.quick-reply-item.is-active')
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }

  private autoGrow(input: HTMLTextAreaElement): void {
    // The `.mns-composer` stylesheet caps the height at six lines.
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }

  async loadQuickReplies(): Promise<void> {
    try {
      const resp = await this.api.get<{ data: { items: QuickReply[] } }>(
        'conversations/quick-replies?status=1&limit=500',
      );
      this.quickReplies.set(resp.data?.items ?? []);
    } catch {
      // Without quick replies the composer still works; the list shows its empty state.
      this.quickReplies.set([]);
    }
  }

  async openNewQuickReply(): Promise<void> {
    const shortcut = this.quickReplyQuery();
    this.closeQuickReplies();
    const ref = this.dialog.open(ConfigurableCrudCollectionDialog, {
      data: {
        ...CONVERSATION_QUICK_REPLIES_CONFIG,
        initialValues: { ...CONVERSATION_QUICK_REPLIES_CONFIG.initialValues, shortcut },
        formOnly: true,
      },
      width: '720px',
    });
    await firstValueFrom(ref.afterClosed());
    await this.loadQuickReplies();
  }

  manageQuickReplies(): void {
    this.closeQuickReplies();
    void this.router.navigate(['/conversations/quick-replies']);
  }

  toggleContactDetails(): void {
    this.showContactDetails.set(!this.showContactDetails());
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.transloco.translate(key, params);
  }

  private async ensureChannelCapabilities(conv: ConversationItem): Promise<void> {
    if (conv.channelCapabilities || !conv.ChannelKind) return;
    const capabilities = await this.channelCapabilitiesService.forConversation(conv);
    if (capabilities) {
      this.fallbackChannelCapabilities.update((current) => ({
        ...current,
        [conv.ChannelKind!]: capabilities,
      }));
    }
  }

  /** Sequence of list requests: only the newest response may replace the list. */
  private conversationsRequest = 0;

  /**
   * List endpoints for the state filter. The API leaves resolved conversations out unless asked
   * for them, so "resolved" asks by state and "all" joins the default list with the resolved one.
   */
  private conversationQueries(): string[] {
    const st = this.stateFilter();
    if (st === 'all') return ['conversations?limit=100', 'conversations?state=resolved&limit=100'];
    if (st === 'active') return ['conversations?limit=100'];
    return [`conversations?state=${encodeURIComponent(st)}&limit=100`];
  }

  async loadConversations(silent = false): Promise<void> {
    const request = ++this.conversationsRequest;
    if (!silent) this.loadingConversations.set(true);
    try {
      const queries = this.conversationQueries();
      const responses = await Promise.all(
        queries.map((query) =>
          this.api.get<{ data: { items: ConversationItem[]; total: number } }>(query),
        ),
      );
      if (request !== this.conversationsRequest) return;
      const seen = new Set<string>();
      const items = responses
        .flatMap((resp) => resp.data?.items ?? [])
        .filter((c) => !seen.has(c.CnvUUID) && Boolean(seen.add(c.CnvUUID)));
      if (queries.length > 1) {
        items.sort((a, b) =>
          String(b.CnvLastMessageAt || '').localeCompare(String(a.CnvLastMessageAt || '')),
        );
      }
      this.conversations.set(items);

      const sel = this.selectedConversation();
      if (sel) {
        const updated = items.find((c) => c.CnvUUID === sel.CnvUUID);
        if (updated) {
          this.selectedConversation.set(updated);
        } else {
          // Resolved (here, by another agent or by an automation) or out of the filter: the
          // chat must not keep showing a stale copy of a conversation that left the list.
          this.clearSelection();
        }
      }
    } catch {
      if (!silent && request === this.conversationsRequest) {
        this.snackBar.open(this.t('conversations.loadConversationsFailed'), 'OK', {
          duration: 3000,
        });
      }
    } finally {
      // The newest request clears the spinner, also when it superseded a visible load.
      if (request === this.conversationsRequest) this.loadingConversations.set(false);
    }
  }

  /** Closes the open conversation and returns to the empty chat state. */
  private clearSelection(): void {
    this.pendingMessage = null;
    this.revokeMediaUrls();
    this.selectedConversation.set(null);
    this.messages.set([]);
    this.replyText.set('');
    this.closeQuickReplies();
    this.backToList();
  }

  async selectConversation(conv: ConversationItem): Promise<void> {
    this.pendingMessage = null;
    if (this.selectedConversation()?.CnvUUID !== conv.CnvUUID) this.revokeMediaUrls();
    this.selectedConversation.set(conv);
    this.mobilePane.set('chat');
    this.replyText.set('');
    this.closeQuickReplies();
    this.replyKind.set(this.isWindowClosed() ? 'note' : 'text');
    await this.ensureChannelCapabilities(conv);
    await this.loadMessages(conv.CnvUUID);

    if (conv.CnvUnreadCount > 0) {
      await this.markAsRead(conv);
    }
  }

  openFromKanban(conv: ConversationItem): void {
    this.viewMode.set('cockpit');
    void this.selectConversation(conv);
  }

  async loadMessages(conversationUUID: string, silent = false): Promise<void> {
    if (!silent) this.loadingMessages.set(true);
    try {
      const resp = await this.api.get<{
        data: { items: MessageItem[] };
      }>(`conversations/${conversationUUID}/messages?limit=100`);
      // Server returns newest first; the timeline reads oldest to newest.
      const list = [...(resp.data?.items ?? [])].reverse();
      const grew = list.length !== this.messages().length;
      this.reconcileMediaScanState(list);
      this.messages.set(list);
      for (const msg of list) void this.ensureMediaUrl(msg, conversationUUID);
      if (!silent || grew) this.scrollToBottom();
    } catch {
      if (!silent) {
        this.snackBar.open(this.t('conversations.loadMessagesFailed'), 'OK', { duration: 3000 });
      }
    } finally {
      if (!silent) this.loadingMessages.set(false);
    }
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.timelineContainer()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }, 50);
  }

  async sendMessage(): Promise<void> {
    if (this.attachment()) return this.sendAttachment();
    const sel = this.selectedConversation();
    const text = this.replyText().trim();
    if (!sel || !text || this.sendingMessage()) return;

    const kind = this.replyKind();
    if (
      this.pendingMessage?.conversationUUID !== sel.CnvUUID ||
      this.pendingMessage.body !== text ||
      this.pendingMessage.kind !== kind
    ) {
      this.pendingMessage = {
        conversationUUID: sel.CnvUUID,
        body: text,
        kind,
        clientMessageId: crypto.randomUUID(),
      };
    }
    const pending = this.pendingMessage;
    this.sendingMessage.set(true);

    try {
      await this.api.post(`conversations/${sel.CnvUUID}/messages`, {
        kind,
        body: text,
        clientMessageId: pending.clientMessageId,
      });
      if (this.pendingMessage === pending) this.pendingMessage = null;
      this.replyText.set('');
      const input = this.composerInput()?.nativeElement;
      if (input) {
        input.value = '';
        this.autoGrow(input);
      }
      await this.loadMessages(sel.CnvUUID, true);
      await this.loadConversations(true);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : this.t('conversations.sendFailed');
      this.snackBar.open(message, 'OK', { duration: 3500 });
    } finally {
      this.sendingMessage.set(false);
    }
  }

  /** Label of a failed media import: blocked by the antivirus, too large or plain unavailable. */
  mediaFailedKey(msg: MessageItem): string {
    switch (msg.CnmError) {
      case 'file_too_large':
      case 'media_too_large':
        return 'conversations.fileTooLarge';
      case 'infected':
      case 'media_infected':
        return 'conversations.fileInfected';
      case 'rejected':
      case 'media_invalid':
        return 'conversations.fileRejected';
    }
    return 'conversations.mediaUnavailable';
  }

  /** Notice (state + translation key) for a non-clean scan state; null when clean. */
  mediaScanNotice(msg: MessageItem): { state: DisplayScanState; key: string } | null {
    const state = this.mediaScanState(msg);
    return state === 'clean' ? null : { state, key: scanNoticeKey(state) };
  }

  /** Effective antivirus scan state for rendering and fetching a media message. */
  mediaScanState(msg: MessageItem): DisplayScanState {
    const serverState = normalizeMediaScanState(msg.CnmMediaScanState);
    if (serverState !== 'clean') {
      if (
        serverState === 'pending' &&
        msg.CnmMediaImportState === 'pending' &&
        !messageMedia(msg)
      ) {
        return 'clean';
      }
      return serverState;
    }
    return this.mediaScanOverrides()[msg.CnmUUID] ?? 'clean';
  }

  formatSize(bytes?: number | null): string {
    return formatFileSize(bytes);
  }

  /** Proxy endpoint of a message attachment (authenticated; never a storage URL). */
  attachmentEndpoint(conversationUUID: string, messageUUID: string): string {
    return `conversations/${conversationUUID}/messages/${messageUUID}/attachment`;
  }

  media(msg: MessageItem): MessageMedia | null {
    return messageMedia(msg);
  }

  mediaKind(msg: MessageItem): 'image' | 'audio' | 'file' | null {
    const media = messageMedia(msg);
    if (!media) return null;
    const type = String(media.contentType || '').toLowerCase();
    if (msg.CnmKind === 'image' || type.startsWith('image/')) return 'image';
    if (msg.CnmKind === 'audio' || type.startsWith('audio/')) return 'audio';
    return 'file';
  }

  /** Revokes every object URL created for conversation media and forgets the cache. */
  private revokeMediaUrls(): void {
    for (const url of this.mediaBlobUrls) URL.revokeObjectURL(url);
    this.mediaBlobUrls.clear();
    this.mediaRequested.clear();
    this.mediaUrls.set({});
    this.mediaScanOverrides.set({});
  }

  private dropMediaUrl(messageUUID: string): void {
    this.mediaRequested.delete(messageUUID);
    const previous = this.mediaUrls()[messageUUID];
    if (!previous) return;
    URL.revokeObjectURL(previous);
    this.mediaBlobUrls.delete(previous);
    this.mediaUrls.update((urls) => {
      const next = { ...urls };
      delete next[messageUUID];
      return next;
    });
  }

  private setMediaScanOverride(
    messageUUID: string,
    state: 'pending' | 'infected' | 'unavailable',
  ): void {
    this.dropMediaUrl(messageUUID);
    this.mediaScanOverrides.update((current) =>
      current[messageUUID] === state ? current : { ...current, [messageUUID]: state },
    );
  }

  private reconcileMediaScanState(list: MessageItem[]): void {
    const overrides = this.mediaScanOverrides();
    let changed = false;
    const nextOverrides = { ...overrides };
    for (const msg of list) {
      if (
        msg.CnmMediaScanState == null ||
        msg.CnmMediaScanState === 'clean' ||
        msg.CnmMediaScanState === 'skipped'
      ) {
        if (msg.CnmUUID in nextOverrides) {
          delete nextOverrides[msg.CnmUUID];
          changed = true;
        }
      } else {
        if (msg.CnmUUID in nextOverrides) {
          delete nextOverrides[msg.CnmUUID];
          changed = true;
        }
        this.dropMediaUrl(msg.CnmUUID);
      }
    }
    if (changed) this.mediaScanOverrides.set(nextOverrides);
  }

  /** Loads image/audio bytes through the proxy with credentials and caches an object URL. */
  async ensureMediaUrl(msg: MessageItem, conversationUUID?: string): Promise<void> {
    const convUUID = conversationUUID ?? this.selectedConversation()?.CnvUUID;
    const kind = this.mediaKind(msg);
    if (!convUUID || (kind !== 'image' && kind !== 'audio')) return;
    if (this.mediaScanState(msg) !== 'clean') return;
    if (this.mediaRequested.has(msg.CnmUUID)) return;
    this.mediaRequested.add(msg.CnmUUID);
    try {
      const blob = await this.api.getBlob(this.attachmentEndpoint(convUUID, msg.CnmUUID), {
        silent: true,
      });
      if (this.selectedConversation() && this.selectedConversation()?.CnvUUID !== convUUID) return;
      const url = URL.createObjectURL(blob);
      const previous = this.mediaUrls()[msg.CnmUUID];
      if (previous) {
        URL.revokeObjectURL(previous);
        this.mediaBlobUrls.delete(previous);
      }
      this.mediaBlobUrls.add(url);
      this.mediaUrls.update((urls) => ({ ...urls, [msg.CnmUUID]: url }));
    } catch (err: unknown) {
      this.mediaRequested.delete(msg.CnmUUID);
      const scan = proxyScanState(err, await readApiErrorCode(err));
      if (scan) this.setMediaScanOverride(msg.CnmUUID, scan);
    }
  }

  async downloadMedia(msg: MessageItem): Promise<void> {
    const scan = this.mediaScanState(msg);
    if (scan === 'pending') {
      this.snackBar.open(this.t('conversations.mediaScanPending'), 'OK', { duration: 3500 });
      return;
    }
    if (scan === 'infected' || scan === 'unavailable') {
      this.snackBar.open(
        this.t(
          scan === 'infected' ? 'conversations.fileInfected' : 'conversations.mediaScanUnavailable',
        ),
        'OK',
        { duration: 3500 },
      );
      return;
    }
    const sel = this.selectedConversation();
    const media = messageMedia(msg);
    if (!sel || !media) return;
    try {
      const blob = await this.api.getBlob(this.attachmentEndpoint(sel.CnvUUID, msg.CnmUUID), {
        handledErrors: true,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = media.fileName || 'file';
      a.rel = 'noopener';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err: unknown) {
      const code = await readApiErrorCode(err);
      const scanError = proxyScanState(err, code);
      if (scanError) {
        this.setMediaScanOverride(msg.CnmUUID, scanError);
        this.snackBar.open(this.t(scanNoticeKey(scanError)), 'OK', { duration: 3500 });
        return;
      }
      this.snackBar.open(this.t('conversations.mediaUnavailable'), 'OK', { duration: 3500 });
    }
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!this.acceptAttachment(file)) return;
    this.attachment.set({ file, progress: 0 });
    this.pendingMessage = null;
  }

  private acceptAttachment(file: File): boolean {
    const decision = attachmentDecision(this.selectedChannelCapabilities(), file.size);
    if (decision.allowed) return true;
    const message =
      decision.reason === 'unsupported'
        ? this.t('conversations.attachUnsupported')
        : decision.reason === 'too-large' && decision.maxBytes !== null
          ? this.t('conversations.attachTooLarge', { limit: formatFileSize(decision.maxBytes) })
          : this.t('conversations.attachInvalid');
    this.snackBar.open(message, 'OK', { duration: 3500 });
    return false;
  }

  clearAttachment(): void {
    if (!this.sendingMessage()) this.attachment.set(null);
  }

  mediaKindOfFile(file: File): 'image' | 'audio' | 'video' | 'document' {
    const type = (file.type || '').toLowerCase();
    if (type.startsWith('image/')) return 'image';
    if (type.startsWith('audio/')) return 'audio';
    if (type.startsWith('video/')) return 'video';
    return 'document';
  }

  /** Message kind from the upload response (`media.kind`, else the server content type). */
  mediaKindOfUpload(media: MessageMedia, file: File): 'image' | 'audio' | 'video' | 'document' {
    const declared = String((media as { kind?: unknown }).kind ?? '').toLowerCase();
    if (['image', 'audio', 'video', 'document'].includes(declared)) {
      return declared as 'image' | 'audio' | 'video' | 'document';
    }
    const type = String(media.contentType || '').toLowerCase();
    if (type.startsWith('image/')) return 'image';
    if (type.startsWith('audio/')) return 'audio';
    if (type.startsWith('video/')) return 'video';
    return type ? 'document' : this.mediaKindOfFile(file);
  }

  async sendAttachment(): Promise<void> {
    const sel = this.selectedConversation();
    const att = this.attachment();
    if (!sel || !att || this.sendingMessage()) return;
    if (!this.acceptAttachment(att.file)) return;
    const caption = this.replyText().trim();
    if (this.pendingMessage?.conversationUUID !== sel.CnvUUID) {
      this.pendingMessage = {
        conversationUUID: sel.CnvUUID,
        body: caption,
        kind: 'text',
        clientMessageId: crypto.randomUUID(),
      };
    }
    const pending = this.pendingMessage;
    this.sendingMessage.set(true);
    try {
      const form = new FormData();
      form.append('file', att.file, att.file.name);
      const uploaded = await firstValueFrom(
        this.api
          .postFormWithProgress<{ data: { media: MessageMedia } }>(
            `conversations/${sel.CnvUUID}/attachments`,
            form,
            { handledErrors: true },
          )
          .pipe(
            tap((state) =>
              this.attachment.update((a) =>
                a ? { ...a, progress: Number(state.percent ?? 0) } : a,
              ),
            ),
            filter((state) => !!state.response?.data?.media),
          ),
      );
      // The server decides the scan state: never send `media.scan` back.
      const { scan: _scan, ...media } = uploaded.response!.data.media;
      const kind = this.mediaKindOfUpload(media, att.file);
      await this.api.post(
        `conversations/${sel.CnvUUID}/messages`,
        {
          kind,
          media,
          body: caption,
          clientMessageId: pending.clientMessageId,
        },
        { silent: true },
      );
      if (this.pendingMessage === pending) this.pendingMessage = null;
      this.attachment.set(null);
      this.replyText.set('');
      const input = this.composerInput()?.nativeElement;
      if (input) {
        input.value = '';
        this.autoGrow(input);
      }
      await this.loadMessages(sel.CnvUUID, true);
      await this.loadConversations(true);
    } catch (err: unknown) {
      const codeKey = attachmentErrorKey(apiErrorCode(err));
      const message = codeKey
        ? this.t(codeKey)
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : this.t('conversations.sendFailed');
      this.snackBar.open(message, 'OK', { duration: 3500 });
    } finally {
      this.sendingMessage.set(false);
    }
  }

  async takeConversation(conv: ConversationItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    const myUuid = this.currentUser()?.uuid;
    if (!myUuid) return;

    try {
      await this.api.put(`conversations/${conv.CnvUUID}`, {
        CnvRevision: conv.CnvRevision,
        AssignedUserUsrUUID: myUuid,
        CnvState: 'open',
      });
      this.snackBar.open(this.t('conversations.takeSuccess'), 'OK', { duration: 2500 });
      await this.loadConversations(true);
      if (this.selectedConversation()?.CnvUUID === conv.CnvUUID) {
        const updated = this.conversations().find((c) => c.CnvUUID === conv.CnvUUID);
        if (updated) this.selectedConversation.set(updated);
      }
    } catch {
      this.snackBar.open(this.t('conversations.takeFailed'), 'OK', { duration: 3000 });
    }
  }

  async changeState(
    conv: ConversationItem,
    newState: 'open' | 'pending' | 'snoozed' | 'resolved',
  ): Promise<void> {
    try {
      await this.api.put(`conversations/${conv.CnvUUID}`, {
        CnvRevision: conv.CnvRevision,
        CnvState: newState,
      });
      await this.loadConversations(true);
      if (this.selectedConversation()?.CnvUUID === conv.CnvUUID) {
        const updated = this.conversations().find((c) => c.CnvUUID === conv.CnvUUID);
        if (updated) this.selectedConversation.set(updated);
      }
    } catch {
      this.snackBar.open(this.t('conversations.stateFailed'), 'OK', { duration: 3000 });
    }
  }

  async resolveConversation(conv: ConversationItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    const result = await openConversationCloseDialog(this.dialog, {
      conversationUUID: conv.CnvUUID,
      revision: conv.CnvRevision,
      hasTicket: Boolean(conv.SupportTicketStkUUID),
    });
    if (!result) return;
    try {
      await this.api.post(`conversations/${conv.CnvUUID}/close`, {
        revision: conv.CnvRevision,
        reasonUUID: result.reasonUUID,
        note: result.note,
        resolveTicket: result.resolveTicket,
      });
      await this.loadConversations(true);
      this.snackBar.open(this.t('conversations.resolvedToast'), 'OK', { duration: 2500 });
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error ? error.status : 0;
      this.snackBar.open(
        status === 409
          ? this.t('conversations.closeConflict')
          : this.t('conversations.stateFailed'),
        'OK',
        { duration: 3500 },
      );
    }
  }

  async reopenConversation(conv: ConversationItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    await this.changeState(conv, 'open');
    this.snackBar.open(this.t('conversations.reopenedToast'), 'OK', { duration: 2500 });
  }

  async markAsRead(conv: ConversationItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    try {
      await this.api.post(`conversations/${conv.CnvUUID}/read`, {});
      conv.CnvUnreadCount = 0;
      this.conversations.update((items) =>
        items.map((i) => (i.CnvUUID === conv.CnvUUID ? { ...i, CnvUnreadCount: 0 } : i)),
      );
    } catch {
      // Non-critical
    }
  }

  dialContact(phone?: string | null): void {
    if (!phone) return;
    if (this.phoneDialer.canDial(phone)) {
      this.phoneDialer.dial(phone);
    } else {
      window.open(`tel:${phone}`, '_blank');
    }
  }

  async copyText(value?: string | null): Promise<void> {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      this.snackBar.open(this.t('conversations.copied'), 'OK', { duration: 2000 });
    } catch {
      // Clipboard may be unavailable; the value stays selectable on screen.
    }
  }

  readonly canRunAutomation = computed(() =>
    hasEffectivePermission(this.currentUser()?.permissions ?? [], AUTOMATION_PERMISSIONS.runsStart),
  );

  async runAutomation(conv: ConversationItem): Promise<void> {
    await openRunAutomation(this.dialog, { conversationUUID: conv.CnvUUID });
  }

  async openLinkContact(conv: ConversationItem): Promise<void> {
    const ref = this.dialog.open(ConfigurableCrudCollectionDialog, {
      data: {
        ...linkContactForm(conv as unknown as ConfigurableCrudRecord),
        formOnly: true,
      },
      width: '640px',
    });
    await firstValueFrom(ref.afterClosed());
    await this.loadConversations(true);
  }

  async openNewConversation(): Promise<void> {
    const ref = this.dialog.open(ConfigurableCrudCollectionDialog, {
      data: {
        ...newConversationConfig(),
        formOnly: true,
      },
      width: '720px',
    });
    await firstValueFrom(ref.afterClosed());
    await this.loadConversations();
  }

  private handleRealtimeChanges(
    changes: Array<{ ConversationCnvUUID: string; kind: 'conversation' | 'message' }>,
  ): void {
    const current = this.selectedConversation();
    const hasActiveChange =
      current && changes.some((c) => c.ConversationCnvUUID === current.CnvUUID);

    void this.loadConversations(true);

    if (hasActiveChange && current) {
      void this.loadMessages(current.CnvUUID, true);
    }

    const hasMessage = changes.some((c) => c.kind === 'message');
    if (hasMessage) {
      playNotificationChime();
    }
  }

  onDragStart(conv: ConversationItem): void {
    this.draggedConversation.set(conv);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onDrop(targetStage: 'waiting' | 'active' | 'pending' | 'snoozed' | 'resolved'): void {
    const conv = this.draggedConversation();
    this.draggedConversation.set(null);
    if (!conv) return;

    if (targetStage === 'waiting') {
      void this.changeState(conv, 'open');
    } else if (targetStage === 'active') {
      void this.takeConversation(conv);
    } else if (targetStage === 'pending') {
      void this.changeState(conv, 'pending');
    } else if (targetStage === 'snoozed') {
      void this.changeState(conv, 'snoozed');
    } else if (targetStage === 'resolved') {
      void this.resolveConversation(conv);
    }
  }

  // Helpers
  contactLabel(conv?: ConversationItem | null): string {
    return (
      conv?.ContactName ||
      conv?.ContactPhone ||
      conv?.ContactEmail ||
      conv?.ContactExternalId ||
      this.t('conversations.visitor')
    );
  }

  getInitials(name?: string | null): string {
    const clean = String(name || '').trim();
    if (!clean) return 'C';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  /** Channel family of a connection kind (WhatsApp Cloud and Twilio are one family). */
  channelGroup(kind?: string): string {
    switch (kind) {
      case 'whatsapp-cloud':
      case 'whatsapp-twilio':
      case 'whatsapp':
        return 'whatsapp';
      case 'webchat':
      case 'instagram':
      case 'messenger':
      case 'telegram':
      case 'email':
      case 'internal':
        return kind;
      default:
        return 'other';
    }
  }

  getChannelIcon(kind?: string): string {
    switch (this.channelGroup(kind)) {
      case 'webchat':
        return 'language';
      case 'whatsapp':
        return 'chat';
      case 'instagram':
        return 'photo_camera';
      case 'messenger':
        return 'sms';
      case 'telegram':
        return 'send';
      case 'email':
        return 'mail';
      case 'internal':
        return 'group';
      default:
        return 'forum';
    }
  }

  /** Theme token of the channel accent (`--mns-channel-*`), readable in light and dark. */
  getChannelColor(kind?: string): string {
    const group = this.channelGroup(kind);
    return group === 'other' ? 'var(--mat-sys-color-primary)' : `var(--mns-channel-${group})`;
  }

  getChannelLabel(kind?: string): string {
    return this.t(`conversations.channelKind.${this.channelGroup(kind)}`);
  }

  channelText(conv?: ConversationItem | null): string {
    return conv?.ChannelName || this.getChannelLabel(conv?.ChannelKind);
  }

  getStateLabel(state?: string): string {
    return state ? this.t(`conversations.state.${state}`) : '—';
  }

  deliveryIcon(delivery?: string): string {
    const state = this.deliveryReceiptState(delivery);
    return DELIVERY_ICONS[state] ?? 'schedule';
  }

  deliveryLabel(delivery?: string): string {
    const state = this.deliveryReceiptState(delivery);
    return this.t(`conversations.delivery.${state === 'hidden' ? 'queued' : state}`);
  }

  deliveryReceiptState(delivery?: string): DeliveryReceiptState {
    return deliveryReceiptState(this.selectedChannelCapabilities(), delivery ?? '');
  }

  /** Template access to the call duration formatter. */
  readonly callDuration = callDuration;

  formatTime(iso?: string | null): string {
    if (!iso) return '';
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      const now = new Date();
      const isToday = date.toDateString() === now.toDateString();
      if (isToday) {
        return this.datePipe.transform(date, 'HH:mm') || '';
      }
      return this.datePipe.transform(date, 'dd/MM HH:mm') || '';
    } catch {
      return '';
    }
  }

  formatDateTime(iso?: string | null): string {
    if (!iso) return '—';
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '—';
      return this.datePipe.transform(date, 'dd/MM/yyyy HH:mm') || '—';
    } catch {
      return '—';
    }
  }
}
