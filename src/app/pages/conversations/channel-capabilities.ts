import { Injectable, inject } from '@angular/core';

import { ApiService } from '../../services/api.service';

export type ChannelKind =
  'internal' | 'webchat' | 'telegram' | 'email' | 'whatsapp-cloud' | 'messenger' | 'instagram';

export interface ChannelCapabilities {
  text: boolean;
  media: boolean;
  documents: boolean;
  maxMediaBytes: number | null;
  interactive: boolean;
  templates: boolean;
  typing: boolean;
  deliveryReceipts: boolean;
  readReceipts: boolean;
  markRead: boolean;
  serviceWindowHours: number | null;
  customerClose: boolean;
  surveyNative: boolean;
  departmentMenu: boolean;
}

export interface ConversationWithCapabilities {
  ChannelKind?: string;
  channelCapabilities?: ChannelCapabilities | null;
}

/** Client-side safety cap; channel capabilities may only lower this limit. */
export const PLATFORM_MAX_MEDIA_BYTES = 16 * 1024 * 1024;

export type AttachmentDecision =
  | { allowed: true }
  | { allowed: false; reason: 'unsupported' | 'empty' | 'too-large'; maxBytes: number | null };

export type DeliveryReceiptState = 'hidden' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

export function attachmentDecision(
  capabilities: ChannelCapabilities | null | undefined,
  size: number,
): AttachmentDecision {
  // A missing descriptor means the API could not provide authoritative limits. Keep
  // the legacy client behavior until the server supplies a known descriptor.
  if (!capabilities) {
    return size > PLATFORM_MAX_MEDIA_BYTES
      ? { allowed: false, reason: 'too-large', maxBytes: PLATFORM_MAX_MEDIA_BYTES }
      : { allowed: true };
  }
  if (!capabilities.media) {
    return { allowed: false, reason: 'unsupported', maxBytes: capabilities?.maxMediaBytes ?? null };
  }
  if (size <= 0) {
    return { allowed: false, reason: 'empty', maxBytes: capabilities.maxMediaBytes };
  }
  const maxBytes =
    capabilities.maxMediaBytes === null
      ? PLATFORM_MAX_MEDIA_BYTES
      : Math.min(capabilities.maxMediaBytes, PLATFORM_MAX_MEDIA_BYTES);
  if (size > maxBytes) {
    return { allowed: false, reason: 'too-large', maxBytes };
  }
  return { allowed: true };
}

export function deliveryReceiptState(
  capabilities: ChannelCapabilities | null | undefined,
  delivery: string,
): DeliveryReceiptState {
  if (!capabilities) {
    if (['queued', 'sent', 'delivered', 'read', 'failed'].includes(delivery)) {
      return delivery as Exclude<DeliveryReceiptState, 'hidden'>;
    }
    return delivery ? 'queued' : 'hidden';
  }
  if (!capabilities.deliveryReceipts) return 'hidden';
  if (delivery === 'read' && capabilities.readReceipts) return 'read';
  if (delivery === 'delivered' || delivery === 'read') return 'delivered';
  return 'hidden';
}

@Injectable({ providedIn: 'root' })
export class ConversationsChannelCapabilitiesService {
  private readonly api = inject(ApiService);
  private cached: Promise<Readonly<Record<string, ChannelCapabilities>>> | null = null;

  load(): Promise<Readonly<Record<string, ChannelCapabilities>>> {
    if (!this.cached) {
      this.cached = this.api
        .get<{
          kinds?: Record<string, ChannelCapabilities>;
          data?: { kinds?: Record<string, ChannelCapabilities> };
        }>('conversations/channels/capabilities')
        .then((response) => response.kinds ?? response.data?.kinds ?? {})
        .catch(() => ({}));
    }
    return this.cached;
  }

  async forConversation(
    conversation: ConversationWithCapabilities,
  ): Promise<ChannelCapabilities | null> {
    if (conversation.channelCapabilities) return conversation.channelCapabilities;
    const kinds = await this.load();
    return kinds[conversation.ChannelKind ?? ''] ?? null;
  }
}
