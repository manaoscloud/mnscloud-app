import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NgClass } from '@angular/common';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { NotificationInboxService, type InboxNotification } from '../../../services/notification-inbox.service';
import { notificationDescription, notificationIcon, notificationRoute, notificationTitle } from '../../../services/notification-display';
import { injectPlatformScope } from '../../../core/scope/route-scope';
import { DashboardPageComponent } from '../../../shared/dashboard/dashboard-page';
import { DashboardRecordListComponent, type DashboardRecord } from '../../../shared/dashboard/dashboard-record-list';
import { dashboardResource } from '../../../shared/dashboard/dashboard-resource';
import { TrendChartComponent, type TrendPoint } from '../../../shared/charts/trend-chart';

type Vulnerabilities = { openVulnerabilities: number; p0: number; p1: number; p2: number; p3: number; kev: number; overdue: number; affectedServers: number; fixedLast30Days: number; assessedServers: number; sourcesUpdatedAt: string | null };
type AlertLevels = { info: number; warning: number; error: number; critical: number; oldestOpenAt: string | null };
type Trend = { date: string; alerts: number; events: number };
type Posture = { assessedServers: number; averageScore: number | null; failingHighChecks: number; activeThreats: number; antivirusProtected: number };
type TopServer = { agentUUID: string; serverName: string; p0: number; p1: number; kev: number; openAlerts: number };
type TopVulnerability = { code: string; title: string; priority: string; kev: number; affectedServers: number };
type RecentAlert = { uuid: string; level: string; scenario: string | null; serverName: string | null; sourceIP: string | null; detectedAt: string };
type Dashboard = { servers?: number | null; protectedServers?: number | null; attentionServers?: number | null; activeThreats?: number | null; activeDecisions?: number | null; trustedNodes?: number | null; securityEvents24h?: number | null; vulnerabilities?: Vulnerabilities | null; alertLevels?: AlertLevels | null; trend?: Trend[] | null; posture?: Posture | null; topServers?: TopServer[] | null; topVulnerabilities?: TopVulnerability[] | null; recentAlerts?: RecentAlert[] | null; exposureFindings?: number | null; [key: string]: unknown };
const EMPTY: Dashboard = { vulnerabilities: null, alertLevels: null, trend: null, posture: null, topServers: null, topVulnerabilities: null, recentAlerts: null, exposureFindings: null };
const isCyber = (item: InboxNotification) => item.type.startsWith('security.');

@Component({ selector: 'app-cyber-security-dashboard', standalone: true, imports: [DashboardPageComponent, DashboardRecordListComponent, TrendChartComponent, MatIconModule, MatButtonModule, RouterLink, TranslocoPipe, NgClass], templateUrl: './dashboard.html' })
export class CyberSecurityDashboardPage {
  private readonly api = inject(ApiService); private readonly route = inject(ActivatedRoute); private readonly platform = injectPlatformScope();
  private readonly inbox = inject(NotificationInboxService); private readonly translate = inject(TranslocoService); private readonly i18n = inject(AppI18nService);
  readonly cyberAccountUUID = this.route.snapshot.queryParamMap.get('cyberAccountUUID');
  readonly snapshot = dashboardResource({ defaultValue: EMPTY, loader: async () => {
    const endpoint = this.platform ? 'system/cyber-security/dashboard' : this.cyberAccountUUID ? `cyber-security/dashboard?cyberAccountUUID=${encodeURIComponent(this.cyberAccountUUID)}` : 'cyber-security/dashboard';
    const result = await this.api.get<{ data: Dashboard }>(endpoint, { timeout: 30000 });
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw new Error('Invalid dashboard response');
    return result.data;
  } });
  readonly dashboard = this.snapshot.value;
  readonly vulns = computed(() => this.dashboard().vulnerabilities); readonly alerts = computed(() => this.dashboard().alertLevels); readonly posture = computed(() => this.dashboard().posture);
  readonly coverage = computed(() => this.ratio(this.dashboard().protectedServers, this.dashboard().servers));
  readonly trend = computed<TrendPoint[]>(() => (this.dashboard().trend ?? []).map((p) => ({ day: p.date, values: { alerts: p.alerts, events: p.events } })));
  private readonly cyberNotificationItems = signal<InboxNotification[]>([]);
  readonly notifications = computed(() => this.cyberNotificationItems().slice(0, 5));
  readonly immediateRisks = computed(() => {
    const d = this.dashboard(), v = d.vulnerabilities, p = d.posture; const risks: Array<{ label: string; detail: string; route: string; severity: 'bad' | 'warn' }> = [];
    if ((v?.p0 ?? 0) > 0) risks.push({ label: 'Vulnerabilidades P0 abertas', detail: String(v?.p0), route: this.routeFor('vulnerabilities'), severity: 'bad' });
    if ((v?.kev ?? 0) > 0) risks.push({ label: 'Vulnerabilidades KEV abertas', detail: String(v?.kev), route: this.routeFor('vulnerabilities'), severity: 'bad' });
    if ((v?.overdue ?? 0) > 0) risks.push({ label: 'Vulnerabilidades vencidas', detail: String(v?.overdue), route: this.routeFor('vulnerabilities'), severity: 'warn' });
    if ((d.attentionServers ?? 0) > 0) risks.push({ label: 'Servidores precisam de atenção', detail: String(d.attentionServers), route: this.routeFor('servers'), severity: 'warn' });
    if ((p?.activeThreats ?? d.activeThreats ?? 0) > 0) risks.push({ label: 'Ameaças ativas', detail: String(p?.activeThreats ?? d.activeThreats), route: this.routeFor('posture'), severity: 'bad' });
    const unprotected = (d.servers ?? 0) - (d.protectedServers ?? 0); if (unprotected > 0) risks.push({ label: 'Servidores sem proteção', detail: String(unprotected), route: this.routeFor('servers'), severity: 'warn' });
    if ((d.exposureFindings ?? 0) > 0) risks.push({ label: 'Findings de exposição', detail: String(d.exposureFindings), route: this.routeFor('vulnerabilities'), severity: 'warn' }); return risks;
  });
  readonly serverRecords = computed<DashboardRecord[]>(() => (this.dashboard().topServers ?? []).map((r) => ({ id: r.agentUUID, name: r.serverName, meta: `P0 ${r.p0} · P1 ${r.p1} · KEV ${r.kev}`, status: `${r.openAlerts} alertas`, tone: r.p0 > 0 ? 'danger' : 'running', details: [{ label: 'P0', value: String(r.p0) }, { label: 'P1', value: String(r.p1) }, { label: 'KEV', value: String(r.kev) }], route: this.routeFor(`servers/${encodeURIComponent(r.agentUUID)}`) })));
  readonly vulnerabilityRecords = computed<DashboardRecord[]>(() => (this.dashboard().topVulnerabilities ?? []).map((r) => ({ id: r.code, name: r.code, meta: r.title, status: `${r.affectedServers} servidores`, tone: r.priority === 'P0' ? 'danger' : 'running', details: [{ label: 'Prioridade', value: r.priority }, { label: 'KEV', value: String(r.kev) }, { label: 'Servidores', value: String(r.affectedServers) }], route: this.routeFor(`vulnerabilities/${encodeURIComponent(r.code)}`) })));
  readonly alertRecords = computed<DashboardRecord[]>(() => (this.dashboard().recentAlerts ?? []).map((r) => ({ id: r.uuid, name: r.scenario || 'Alerta de segurança', meta: [r.serverName, r.sourceIP].filter(Boolean).join(' · '), status: r.level, tone: r.level === 'critical' || r.level === 'error' ? 'danger' : 'running', details: [{ label: 'Detectado em', value: r.detectedAt, format: 'datetime' }], route: this.routeFor(`alerts/${encodeURIComponent(r.uuid)}`) })));
  constructor() { void this.loadCyberNotifications(); }
  private async loadCyberNotifications() { try { const page = await this.inbox.page(100, 0, true); this.cyberNotificationItems.set(page.items.filter(isCyber).sort((a, b) => String(b.lastEventAt).localeCompare(String(a.lastEventAt)))); } catch { this.cyberNotificationItems.set([]); } }
  async markAllCyberRead() { const page = await this.inbox.page(100, 0, true); await Promise.all(page.items.filter(isCyber).map((item) => this.inbox.markRead(item))); this.cyberNotificationItems.set([]); }
  openNotification(item: InboxNotification) { void this.inbox.markRead(item); this.cyberNotificationItems.update((items) => items.filter((entry) => entry.notificationUUID !== item.notificationUUID)); }
  notificationTitle(item: InboxNotification) { return notificationTitle(item, (key, params) => this.translate.translate(key, params)); }
  notificationDescription(item: InboxNotification) { return notificationDescription(item, this.i18n.language()); }
  notificationIcon(item: InboxNotification) { return notificationIcon(item); }
  notificationRoute(item: InboxNotification) { const target = notificationRoute(item); return this.platform && target.startsWith('/cyber-security') ? target.replace('/cyber-security', '/system/cyber-security') : target; }
  relativeTime(value: string | null) { if (!value) return ''; const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000)); if (minutes < 60) return `${minutes} min atrás`; const hours = Math.round(minutes / 60); return hours < 24 ? `${hours} h atrás` : `${Math.round(hours / 24)} d atrás`; }
  routeFor(section: string) { return `${this.platform ? '/system/cyber-security' : '/cyber-security'}/${section}`; }
  value(value: unknown) { return value === null || value === undefined ? '—' : String(value); }
  ratio(value: unknown, total: unknown) { return value === null || value === undefined || total === null || total === undefined ? '—' : `${value}/${total}`; }
  percent(value: unknown, total: unknown) { const n = Number(total); return n > 0 && value !== null && value !== undefined ? Math.round((Number(value) / n) * 100) : null; }
  age(value: string | null) { return value ? this.relativeTime(value) : '—'; }
}
