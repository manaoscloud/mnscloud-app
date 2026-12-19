import { filterCyberNotifications, removeOpenedCyberNotification, scopeCyberRoute, cyberDashboardRisks, sumNullable, type Dashboard } from './dashboard';
import type { InboxNotification } from '../../../services/notification-inbox.service';

const notification = (type: string, id: string, lastEventAt: string): InboxNotification => ({
  notificationUUID: id, type, severity: 'warning', params: {}, route: '/cyber-security/alerts', readAt: null, lastEventAt,
});

describe('Cyber security overview dashboard contract', () => {
  it('filters unread security notifications for the attention panel and removes one when opened', () => {
    const items = filterCyberNotifications([
      notification('support.ticket.reply', 'other', '2026-12-19T10:00:00Z'),
      notification('security.alert', 'old', '2026-12-19T09:00:00Z'),
      notification('security.threat', 'new', '2026-12-19T11:00:00Z'),
    ]);
    expect(items.map((item) => item.notificationUUID)).toEqual(['new', 'old']);
    expect(removeOpenedCyberNotification(items, 'new').map((item) => item.notificationUUID)).toEqual(['old']);
  });

  it('derives alert links for critical, stale-source, and unprotected risks', () => {
    const dashboard: Dashboard = { servers: 4, protectedServers: 2, vulnerabilities: { openVulnerabilities: 2, p0: 1, p1: 0, p2: 0, p3: 0, kev: 1, overdue: 0, affectedServers: 2, fixedLast30Days: 0, assessedServers: 4, sourcesUpdatedAt: '2026-12-17T00:00:00Z' } };
    const risks = cyberDashboardRisks(dashboard, (section) => `/cyber-security/${section}`, Date.parse('2026-12-19T00:00:00Z'));
    expect(risks.map((risk) => risk.label)).toEqual(jasmine.arrayContaining(['cyberDashboard.risk.p0', 'cyberDashboard.risk.kev', 'cyberDashboard.risk.unprotected', 'cyberDashboard.risk.sources']));
  });

  it('keeps nullable values unavailable and preserves tenant and platform context links', () => {
    const empty: Dashboard = { vulnerabilities: null, alertLevels: null, trend: null, posture: { assessedServers: 0, averageScore: null, failingHighChecks: 0, activeThreats: 0, antivirusProtected: 0 }, topServers: null };
    expect(empty.posture?.averageScore).toBeNull();
    expect(scopeCyberRoute('/cyber-security/servers?agentUUID=a', false, 'account-1')).toBe('/cyber-security/servers?agentUUID=a&cyberAccountUUID=account-1');
    expect(scopeCyberRoute('/cyber-security/vulnerabilities', true, null)).toBe('/system/cyber-security/vulnerabilities');
  });

  it('does not turn a nullable KPI operand into a false zero', () => {
    expect(sumNullable(1, null)).toBeNull();
    expect(sumNullable(1, 2)).toBe(3);
  });
});
