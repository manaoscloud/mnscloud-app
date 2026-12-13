import type { InboxNotification } from '../../../services/notification-inbox.service';
import { agentAlarmKey, agentAlarmsByName } from './agent-alarms';

const PAGE = '/system/monitoring/agents';

function notification(overrides: Partial<InboxNotification>): InboxNotification {
  return {
    notificationUUID: crypto.randomUUID(),
    type: 'monitoring.disk',
    severity: 'warning',
    params: { agentName: 'agent-workers-prod1', daysToFull: 13 },
    route: PAGE,
    readAt: null,
    lastEventAt: '2026-12-13T14:05:00Z',
    ...overrides,
  };
}

const title = (item: InboxNotification) => `disk ${item.params['agentName']}`;

describe('agentAlarmsByName', () => {
  it('marks the Agent of an active disk notification of this page, read or not', () => {
    const alarms = agentAlarmsByName(
      [
        notification({}),
        notification({
          severity: 'error',
          params: { agentName: 'Agent-Media-Prod1' },
          readAt: '2026-12-13T15:00:00Z',
        }),
      ],
      PAGE,
      title,
    );
    expect(alarms.get('agent-workers-prod1')).toEqual({
      severity: 'warning',
      text: 'disk agent-workers-prod1',
      unread: true,
    });
    expect(alarms.get(agentAlarmKey('agent-media-prod1'))?.severity).toBe('error');
    expect(alarms.get('agent-media-prod1')?.unread).toBeFalse();
  });

  it('lets the newest event of each Agent decide (recovered clears an older warning)', () => {
    const alarms = agentAlarmsByName(
      [
        notification({ lastEventAt: '2026-12-10T10:00:00Z' }),
        notification({ severity: 'info', lastEventAt: '2026-12-12T10:00:00Z' }),
      ],
      PAGE,
      title,
    );
    expect(alarms.size).toBe(0);
  });

  it('ignores other types, other pages and notifications without an Agent name', () => {
    const alarms = agentAlarmsByName(
      [
        notification({ type: 'ops.approval' }),
        notification({ route: '/system/dns/monitoring' }),
        notification({ params: {} }),
      ],
      PAGE,
      title,
    );
    expect(alarms.size).toBe(0);
  });

  it('matches routes with a query string or trailing slash', () => {
    const alarms = agentAlarmsByName(
      [notification({ route: `${PAGE}/?agent=x` })],
      `${PAGE}?search=a`,
      title,
    );
    expect(alarms.has('agent-workers-prod1')).toBeTrue();
  });
});
