import type { InboxNotification } from '../../../services/notification-inbox.service';

/** Notification types that point at one Agent row of the Agents page (by `params.agentName`). */
const AGENT_ALARM_TYPES: ReadonlySet<string> = new Set(['monitoring.disk']);

/** Active alarm of one Agent, as the bell shows it. */
export type AgentAlarm = {
  severity: 'warning' | 'error';
  /** Translated notification title (for example "Disk of agent-x fills in about 13 days"). */
  text: string;
  unread: boolean;
};

/** Path of an App route without query string, hash or trailing slash. */
export function agentAlarmRoutePath(route: string): string {
  const path = route.split(/[?#]/)[0]?.replace(/\/+$/, '');
  return path || '/';
}

/** Normalized key used to match a notification `agentName` against an Agent row. */
export function agentAlarmKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

/**
 * Active alarms per Agent from the user's notifications that open this page.
 *
 * The newest notification of each Agent decides: a warning or error is an active alarm, an `info`
 * one (recovered) clears it, so an older warning of the same Agent no longer counts. Read
 * notifications still count while the condition lasts: reading the bell does not fix the disk.
 *
 * @returns alarm per `agentAlarmKey(agentName)`.
 */
export function agentAlarmsByName(
  items: readonly InboxNotification[],
  pagePath: string,
  title: (item: InboxNotification) => string,
): Map<string, AgentAlarm> {
  const page = agentAlarmRoutePath(pagePath);
  const newestFirst = [...items].sort((left, right) =>
    String(right.lastEventAt ?? '').localeCompare(String(left.lastEventAt ?? '')),
  );
  const decided = new Set<string>();
  const alarms = new Map<string, AgentAlarm>();
  for (const item of newestFirst) {
    if (!AGENT_ALARM_TYPES.has(item.type)) continue;
    if (agentAlarmRoutePath(item.route || '') !== page) continue;
    const key = agentAlarmKey(item.params?.['agentName']);
    if (!key || decided.has(key)) continue;
    decided.add(key);
    if (item.severity !== 'warning' && item.severity !== 'error') continue;
    alarms.set(key, { severity: item.severity, text: title(item), unread: !item.readAt });
  }
  return alarms;
}
