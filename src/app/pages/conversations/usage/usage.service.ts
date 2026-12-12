import { inject, Injectable } from '@angular/core';
import { ApiService } from '../../../services/api.service';

export const USAGE_COUNTERS = [
  'inboundMessages',
  'outboundAgentMessages',
  'outboundBotMessages',
  'internalNotes',
  'conversations',
  'newConversations',
] as const;
export type UsageCounters = Record<(typeof USAGE_COUNTERS)[number], number>;
export interface ConversationUsage {
  month: string;
  from: string;
  to: string;
  totals: UsageCounters & { activeMembers: number };
  rows: (UsageCounters & {
    accountUUID: string | null;
    accountName: string | null;
    connectionUUID: string;
    connectionName: string;
    connectionKind: string;
  })[];
  members: { accountUUID: string; accountName: string; activeMembers: number }[];
}
export interface UsageAccount {
  CvaUUID: string;
  CvaName: string;
}

@Injectable({ providedIn: 'root' })
export class ConversationUsageService {
  private readonly api = inject(ApiService);

  async summary(month: string, accountUUID = ''): Promise<ConversationUsage> {
    const query = new URLSearchParams({ month });
    if (accountUUID) query.set('accountUUID', accountUUID);
    return (
      await this.api.get<{ data: ConversationUsage }>(`conversations/usage?${query}`, {
        timeout: 30000,
      })
    ).data;
  }

  async accounts(search: string, offset: number): Promise<UsageAccount[]> {
    const query = new URLSearchParams({ search, limit: '50', offset: String(offset) });
    return (
      await this.api.get<{ data: UsageAccount[] }>(`conversations/accounts?${query}`, {
        timeout: 30000,
      })
    ).data;
  }
}

/** Calendar arithmetic and labels use UTC even when the browser is in another month. */
export function usageMonths(now = new Date(), locale = 'en-US') {
  const formatter = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    return { value: date.toISOString().slice(0, 7), label: `${formatter.format(date)} (UTC)` };
  });
}
