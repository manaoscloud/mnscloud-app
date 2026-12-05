// Conversations bridge `mnscloud-conversations` v1: the App drives the Conversations client
// (`/conversations-app/?embed=app` or `?embed=popout`, same origin, same HttpOnly session) with
// versioned postMessage messages. No token, cookie, CSRF value or message text ever crosses it.

export const CONVERSATIONS_BRIDGE_CHANNEL = 'mnscloud-conversations';
export const CONVERSATIONS_BRIDGE_VERSION = 1;
export const CONVERSATIONS_FRAME_PATH = '/conversations-app/?embed=app';
export const CONVERSATIONS_POPOUT_PATH = '/conversations-app/?embed=popout';

export type ConversationsCommandType = 'open-conversation' | 'focus' | 'environment';

export interface UnreadSummary {
  assignedUnread: number;
  unassignedOpen: number;
  assignedOpen: number;
}

export type OpenInAppKind = 'customer' | 'crm-contact' | 'crm-lead';

export type ConversationsClientEvent =
  | { type: 'ready'; version: string; environmentUuid: string | null }
  | { type: 'unread'; summary: UnreadSummary }
  | { type: 'assignment'; conversationUuid: string }
  | { type: 'open-in-app'; kind: OpenInAppKind; uuid: string }
  | { type: 'call'; number: string }
  | { type: 'minimize' };

export interface ConversationsBridgeMessage {
  channel: typeof CONVERSATIONS_BRIDGE_CHANNEL;
  v: number;
  type: string;
  id?: string;
  payload?: Record<string, unknown>;
}

const CALL_NUMBER = /^\+?[0-9]{3,20}$/;
const OPEN_KINDS: readonly string[] = ['customer', 'crm-contact', 'crm-lead'];
const MAX_TEXT = 128;

export function conversationsCommand(
  id: string,
  type: ConversationsCommandType,
  payload: Record<string, unknown> = {},
): ConversationsBridgeMessage {
  return {
    channel: CONVERSATIONS_BRIDGE_CHANNEL,
    v: CONVERSATIONS_BRIDGE_VERSION,
    id,
    type,
    payload,
  };
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT
    ? value.trim()
    : null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1_000_000
    ? value
    : null;
}

/** Validates a client payload by type; null when the payload is not acceptable. */
export function parseClientEvent(
  type: string,
  payload: Record<string, unknown> | undefined,
): ConversationsClientEvent | null {
  const body = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  switch (type) {
    case 'ready': {
      const version = text(body['version']);
      const environment = body['environmentUuid'];
      if (!version) return null;
      if (environment !== null && environment !== undefined && !text(environment)) return null;
      return {
        type,
        version,
        environmentUuid: environment ? String(text(environment)) : null,
      };
    }
    case 'unread': {
      const assignedUnread = count(body['assignedUnread']);
      const unassignedOpen = count(body['unassignedOpen']);
      const assignedOpen = count(body['assignedOpen']);
      if (assignedUnread === null || unassignedOpen === null || assignedOpen === null) return null;
      return { type, summary: { assignedUnread, unassignedOpen, assignedOpen } };
    }
    case 'assignment': {
      const conversationUuid = text(body['conversationUuid']);
      return conversationUuid ? { type, conversationUuid } : null;
    }
    case 'open-in-app': {
      const kind = body['kind'];
      const uuid = text(body['uuid']);
      if (typeof kind !== 'string' || !OPEN_KINDS.includes(kind) || !uuid) return null;
      return { type, kind: kind as OpenInAppKind, uuid };
    }
    case 'call': {
      const number = body['number'];
      return typeof number === 'string' && CALL_NUMBER.test(number) ? { type, number } : null;
    }
    case 'minimize':
      return { type };
    default:
      return null;
  }
}

/**
 * Accepts a `message` event only from this exact origin and from one of the allowed windows (the
 * dock iframe or the pop-out), with the bridge channel and version, a known type and a valid
 * payload. Anything else is ignored silently.
 */
export function readConversationsMessage(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  allowed: ReadonlyArray<Window | null | undefined>,
  origin: string,
): ConversationsClientEvent | null {
  if (event.origin !== origin || !event.source) return null;
  if (!allowed.some((win) => !!win && win === event.source)) return null;
  const data = event.data as Partial<ConversationsBridgeMessage> | null;
  if (!data || typeof data !== 'object') return null;
  if (data.channel !== CONVERSATIONS_BRIDGE_CHANNEL || data.v !== CONVERSATIONS_BRIDGE_VERSION)
    return null;
  if (typeof data.type !== 'string') return null;
  return parseClientEvent(data.type, data.payload);
}

/** App route of the record behind "Abrir no App". */
export function openInAppTarget(
  kind: OpenInAppKind,
  uuid: string,
): { commands: string[]; queryParams?: Record<string, string> } {
  switch (kind) {
    case 'crm-lead':
      return { commands: ['/crm/relationships/leads', uuid] };
    case 'crm-contact':
      return { commands: ['/crm/contacts'], queryParams: { search: uuid } };
    default:
      return { commands: ['/registry/customers'], queryParams: { search: uuid } };
  }
}
