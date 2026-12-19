import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { NotificationInboxService, type InboxNotification } from '../../../services/notification-inbox.service';
import { notificationDescription, notificationIcon, notificationRoute, notificationTitle } from '../../../services/notification-display';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { injectPlatformScope } from '../../../core/scope/route-scope';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import { DashboardRecordListComponent, type DashboardRecord } from '../../../shared/dashboard/dashboard-record-list';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';
import { TrendChartComponent, type TrendPoint } from '../../../shared/charts/trend-chart';

export type Vulnerabilities = { openVulnerabilities: number | null; p0: number | null; p1: number | null; p2: number | null; p3: number | null; kev: number | null; overdue: number | null; affectedServers: number | null; fixedLast30Days: number | null; assessedServers: number | null; sourcesUpdatedAt: string | null; sourcesError?: number | boolean | null; sourcesStale?: number | boolean | null };
export type AlertLevels = { info: number | null; warning: number | null; error: number | null; critical: number | null; oldestOpenAt: string | null };
export type Trend = { date: string; alerts: number; events: number };
export type Posture = { assessedServers: number | null; averageScore: number | null; failingHighChecks: number | null; activeThreats: number | null; antivirusProtected: number | null };
export type TopServer = { agentUUID: string; serverName: string; p0: number | null; p1: number | null; kev: number | null; openAlerts: number | null };
export type TopVulnerability = { code: string; title: string; priority: string; kev: number | null; affectedServers: number | null };
export type RecentAlert = { uuid: string; level: string; scenario: string | null; serverName: string | null; sourceIP: string | null; detectedAt: string };
export type Dashboard = { servers?: number | null; protectedServers?: number | null; attentionServers?: number | null; activeThreats?: number | null; activeDecisions?: number | null; profiles?: number | null; services?: number | null; trustedNodes?: number | null; networkPolicies?: number | null; securityEvents24h?: number | null; vulnerabilities?: Vulnerabilities | null; alertLevels?: AlertLevels | null; trend?: Trend[] | null; posture?: Posture | null; topServers?: TopServer[] | null; topVulnerabilities?: TopVulnerability[] | null; recentAlerts?: RecentAlert[] | null; exposureFindings?: number | null; [key: string]: unknown };
type DashboardView = { dashboard: Dashboard; notifications: InboxNotification[] };

const EMPTY: DashboardView = { dashboard: { vulnerabilities: null, alertLevels: null, trend: null, posture: null, topServers: null, topVulnerabilities: null, recentAlerts: null, exposureFindings: null }, notifications: [] };
const isCyber = (item: InboxNotification) => item.type.startsWith('security.');
const known = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export function sumNullable(...values: unknown[]): number | null { return values.every(known) ? values.reduce((sum, value) => sum + Number(value), 0) : null; }

export function filterCyberNotifications(items: InboxNotification[]): InboxNotification[] {
  return items.filter(isCyber).sort((a, b) => String(b.lastEventAt).localeCompare(String(a.lastEventAt))).slice(0, 5);
}

export function removeOpenedCyberNotification(items: InboxNotification[], notificationUUID: string): InboxNotification[] {
  return items.filter((item) => item.notificationUUID !== notificationUUID);
}

export function scopeCyberRoute(target: string, platform: boolean, cyberAccountUUID: string | null): string {
  let route = target || '/cyber-security';
  if (platform && route.startsWith('/cyber-security')) route = route.replace('/cyber-security', '/system/cyber-security');
  if (!cyberAccountUUID || (!route.startsWith('/cyber-security') && !route.startsWith('/system/cyber-security'))) return route;
  const [path, query = ''] = route.split('?'); const params = new URLSearchParams(query); params.set('cyberAccountUUID', cyberAccountUUID);
  return `${path}?${params.toString()}`;
}

export interface CyberDashboardRisk { label: string; detail: string; route: string; severity: 'bad' | 'warn' }

export function cyberDashboardRisks(dashboard: Dashboard, routeFor: (section: string) => string, now = Date.now()): CyberDashboardRisk[] {
  const v = dashboard.vulnerabilities; const p = dashboard.posture; const risks: CyberDashboardRisk[] = [];
  if (known(v?.p0) && v.p0 > 0) risks.push({ label: 'cyberDashboard.risk.p0', detail: String(v.p0), route: routeFor('vulnerabilities'), severity: 'bad' });
  if (known(v?.kev) && v.kev > 0) risks.push({ label: 'cyberDashboard.risk.kev', detail: String(v.kev), route: routeFor('vulnerabilities'), severity: 'bad' });
  if (known(v?.overdue) && v.overdue > 0) risks.push({ label: 'cyberDashboard.risk.overdue', detail: String(v.overdue), route: routeFor('vulnerabilities'), severity: 'warn' });
  if (known(dashboard.attentionServers) && dashboard.attentionServers > 0) risks.push({ label: 'cyberDashboard.risk.attentionServers', detail: String(dashboard.attentionServers), route: routeFor('servers'), severity: 'warn' });
  const threats = p?.activeThreats ?? dashboard.activeThreats;
  if (known(threats) && threats > 0) risks.push({ label: 'cyberDashboard.risk.threats', detail: String(threats), route: routeFor('hardening'), severity: 'bad' });
  if (known(dashboard.servers) && known(dashboard.protectedServers)) { const unprotected = dashboard.servers - dashboard.protectedServers; if (unprotected > 0) risks.push({ label: 'cyberDashboard.risk.unprotected', detail: String(unprotected), route: routeFor('servers'), severity: 'warn' }); }
  if (known(dashboard.exposureFindings) && dashboard.exposureFindings > 0) risks.push({ label: 'cyberDashboard.risk.exposure', detail: String(dashboard.exposureFindings), route: routeFor('exposure'), severity: 'warn' });
  const sourceAge = v?.sourcesUpdatedAt ? now - new Date(v.sourcesUpdatedAt).getTime() : 0;
  if (v && ((known(v.sourcesError) && v.sourcesError > 0) || v.sourcesError === true || (known(v.sourcesStale) && v.sourcesStale > 0) || v.sourcesStale === true || sourceAge > 24 * 60 * 60 * 1000)) risks.push({ label: 'cyberDashboard.risk.sources', detail: 'cyberDashboard.risk.sourcesDetail', route: routeFor('vulnerabilities'), severity: 'warn' });
  return risks;
}

@Component({ selector: 'app-cyber-security-dashboard', standalone: true, imports: [DashboardPageComponent, DashboardRecordListComponent, TrendChartComponent, MatIconModule, RouterLink, TranslocoPipe], templateUrl: './dashboard.html' })
export class CyberSecurityDashboardPage {
  private readonly api = inject(ApiService); private readonly route = inject(ActivatedRoute); private readonly platform = injectPlatformScope();
  private readonly inbox = inject(NotificationInboxService); private readonly translate = inject(TranslocoService); private readonly i18n = inject(AppI18nService);
  private readonly dateTime = inject(DateTimeFormatService);
  readonly cyberAccountUUID = this.route.snapshot.queryParamMap.get('cyberAccountUUID');
  readonly snapshot = dashboardResource({ defaultValue: EMPTY, loader: async () => {
    const endpoint = this.platform ? 'system/cyber-security/dashboard' : this.cyberAccountUUID ? `cyber-security/dashboard?cyberAccountUUID=${encodeURIComponent(this.cyberAccountUUID)}` : 'cyber-security/dashboard';
    const [result, page] = await Promise.all([
      this.api.get<{ data: Dashboard }>(endpoint, { timeout: 30000 }),
      this.inbox.page(100, 0, true).catch(() => ({ items: [], total: 0 })),
    ]);
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw new Error('Invalid dashboard response');
    return { dashboard: result.data, notifications: filterCyberNotifications(page.items) };
  } });
  readonly dashboard = computed(() => this.snapshot.value().dashboard); readonly vulns = computed(() => this.dashboard().vulnerabilities); readonly alerts = computed(() => this.dashboard().alertLevels); readonly posture = computed(() => this.dashboard().posture);
  readonly trend = computed<TrendPoint[] | null>(() => { const points = this.dashboard().trend; return points ? points.map((p) => ({ day: p.date, values: { alerts: p.alerts, events: p.events } })) : null; });
  readonly coverage = computed(() => this.ratio(this.dashboard().protectedServers, this.dashboard().servers));
  readonly immediateRisks = computed(() => cyberDashboardRisks(this.dashboard(), (section) => this.routeFor(section)));
  private readonly openedNotificationUUIDs = signal<ReadonlySet<string>>(new Set()); readonly notifications = computed(() => this.snapshot.value().notifications.filter((item) => !this.openedNotificationUUIDs().has(item.notificationUUID)).slice(0, 5));
  readonly serverRecords = computed<DashboardRecord[] | null>(() => { const rows = this.dashboard().topServers; return rows ? rows.map((r) => ({ id: r.agentUUID, name: r.serverName, meta: this.t('cyberDashboard.serverMeta', { p0: this.value(r.p0), p1: this.value(r.p1), kev: this.value(r.kev) }), status: this.t('cyberDashboard.alertCount', { count: this.value(r.openAlerts) }), tone: r.p0 !== null && r.p0 > 0 ? 'danger' : 'running', details: [{ label: 'cyberDashboard.p0', value: this.value(r.p0) }, { label: 'cyberDashboard.p1', value: this.value(r.p1) }, { label: 'cyberDashboard.kev', value: this.value(r.kev) }], route: this.routeFor('servers') })) : null; });
  readonly vulnerabilityRecords = computed<DashboardRecord[] | null>(() => { const rows = this.dashboard().topVulnerabilities; return rows ? rows.map((r) => ({ id: r.code, name: r.code, meta: r.title, status: this.t('cyberDashboard.serverCount', { count: this.value(r.affectedServers) }), tone: r.priority === 'P0' ? 'danger' : 'running', details: [{ label: 'cyberDashboard.priority', value: r.priority }, { label: 'cyberDashboard.kev', value: this.value(r.kev) }, { label: 'cyberDashboard.servers', value: this.value(r.affectedServers) }], route: this.routeFor('vulnerabilities') })) : null; });
  readonly alertRecords = computed<DashboardRecord[] | null>(() => { const rows = this.dashboard().recentAlerts; return rows ? rows.map((r) => ({ id: r.uuid, name: r.scenario || this.t('cyberDashboard.alert'), meta: [r.serverName, r.sourceIP].filter(Boolean).join(' · '), status: this.alertLevelLabel(r.level), tone: r.level === 'critical' || r.level === 'error' ? 'danger' : 'running', details: [{ label: 'cyberDashboard.detectedAt', value: r.detectedAt, format: 'datetime' }], route: this.routeFor('alerts') })) : null; });
  openNotification(item: InboxNotification) { void this.inbox.markRead(item); this.openedNotificationUUIDs.update((ids) => new Set(ids).add(item.notificationUUID)); }
  notificationTitle(item: InboxNotification) { return notificationTitle(item, (key, params) => this.translate.translate(key, params)); }
  notificationDescription(item: InboxNotification) { return notificationDescription(item, this.i18n.language()); }
  notificationIcon(item: InboxNotification) { return notificationIcon(item); }
  notificationRoute(item: InboxNotification) {
    const routes: Record<string, string> = {
      'security.alert': '/cyber-security/alerts',
      'security.vulnerability': '/cyber-security/vulnerabilities',
      'security.protection': '/cyber-security/servers',
      'security.agent': '/cyber-security/servers',
      'security.threat': '/cyber-security/hardening',
      'security.hardening': '/cyber-security/hardening',
      'security.patch': '/cyber-security/patches',
      'security.network_device': '/cyber-security/network',
    };
    return this.scopedRoute(routes[item.type] ?? notificationRoute(item));
  }
  relativeTime(value: string | null) { if (!value) return this.t('cyberDashboard.unavailable'); const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000)); if (minutes < 60) return this.t('cyberDashboard.minutesAgo', { count: minutes }); const hours = Math.round(minutes / 60); return hours < 24 ? this.t('cyberDashboard.hoursAgo', { count: hours }) : this.t('cyberDashboard.daysAgo', { count: Math.round(hours / 24) }); }
  routeFor(section: string) { return this.scopedRoute(`${this.platform ? '/system/cyber-security' : '/cyber-security'}/${section}`); }
  value(value: unknown) { return value === null || value === undefined ? this.t('cyberDashboard.unavailable') : String(value); }
  alertLevelLabel(level: string) { return this.t(`cyberDashboard.${level}`); }
  sumNullable(...values: unknown[]) { return sumNullable(...values); }
  ratio(value: unknown, total: unknown) { return value === null || value === undefined || total === null || total === undefined ? null : `${value}/${total}`; }
  percent(value: unknown, total: unknown) { const n = Number(total); return n > 0 && value !== null && value !== undefined ? Math.round((Number(value) / n) * 100) : null; }
  posturePercent(value: number | null, total: number | null) { return this.percent(value, total); }
  age(value: string | null) { return value ? this.relativeTime(value) : this.t('cyberDashboard.unavailable'); }
  formatDateTime(value: string | null) { return value ? this.dateTime.formatDateTime(value) || this.t('cyberDashboard.unavailable') : this.t('cyberDashboard.unavailable'); }
  t(key: string, params?: Record<string, unknown>) { return this.i18n.t(key, params); }
  private scopedRoute(target: string) { return scopeCyberRoute(target, this.platform, this.cyberAccountUUID); }
}
