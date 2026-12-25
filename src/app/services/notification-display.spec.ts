import {
  notificationDescription,
  notificationIcon,
  notificationRoute,
  notificationTitle,
} from './notification-display';
import type { InboxNotification } from './notification-inbox.service';

const t = (key: string, params?: Record<string, string>) => `${key}:${params?.['server'] ?? ''}`;

function item(type: string, params: Record<string, string>): InboxNotification {
  return { type, params, lastEventAt: null } as unknown as InboxNotification;
}

describe('cyber security notifications', () => {
  it('shows a critical alert with the scenario and origin', () => {
    const alert = item('security.alert', {
      kind: 'critical',
      server: 'agent-web-1',
      scenario: 'crowdsecurity/CVE-2021-41773',
      sourceIP: '203.0.113.8',
    });
    expect(notificationIcon(alert)).toBe('gpp_bad');
    expect(notificationTitle(alert, t)).toBe('notifications.securityCriticalAlert:agent-web-1');
    expect(notificationDescription(alert, 'pt-BR')).toBe(
      'crowdsecurity/CVE-2021-41773 · 203.0.113.8',
    );
  });

  it('shows lost and restored protection', () => {
    const lost = item('security.protection', {
      kind: 'lost',
      server: 'agent-web-1',
      hostname: 'web-1',
      services: 'CrowdSec: stopped',
    });
    expect(notificationIcon(lost)).toBe('gpp_maybe');
    expect(notificationTitle(lost, t)).toBe('notifications.securityProtectionLost:agent-web-1');
    expect(notificationDescription(lost, 'pt-BR')).toBe('CrowdSec: stopped');
    const restored = item('security.protection', {
      kind: 'restored',
      server: 'agent-web-1',
      hostname: 'web-1',
    });
    expect(notificationIcon(restored)).toBe('verified_user');
    expect(notificationTitle(restored, t)).toBe(
      'notifications.securityProtectionRestored:agent-web-1',
    );
    expect(notificationDescription(restored, 'pt-BR')).toBe('web-1');
  });

  it('shows an offline Agent and its return', () => {
    const offline = item('security.agent', {
      kind: 'offline',
      server: 'agent-web-1',
      hostname: 'web-1',
    });
    expect(notificationIcon(offline)).toBe('portable_wifi_off');
    expect(notificationTitle(offline, t)).toBe('notifications.securityAgentOffline:agent-web-1');
    const back = item('security.agent', {
      kind: 'restored',
      server: 'agent-web-1',
      hostname: 'web-1',
    });
    expect(notificationIcon(back)).toBe('lan');
    expect(notificationTitle(back, t)).toBe('notifications.securityAgentRestored:agent-web-1');
  });

  it('shows management VPN tunnel down and restored notifications', () => {
    const titled = (key: string, params?: Record<string, string>) =>
      `${key}:${params?.['device'] ?? ''}`;
    const down = item('mgmt_vpn.tunnel', {
      kind: 'down',
      device: 'RTR-SP-1',
      address: '10.200.1.10',
      downSince: '2026-12-13T10:00:00Z',
    });
    expect(notificationIcon(down)).toBe('portable_wifi_off');
    expect(notificationTitle(down, titled)).toBe('notifications.mgmtVpnTunnelDown:RTR-SP-1');
    expect(notificationDescription(down, 'pt-BR')).toBe('10.200.1.10');

    const restored = item('mgmt_vpn.tunnel', {
      kind: 'restored',
      device: 'RTR-SP-1',
      address: '10.200.1.10',
    });
    expect(notificationIcon(restored)).toBe('lan');
    expect(notificationTitle(restored, titled)).toBe(
      'notifications.mgmtVpnTunnelRestored:RTR-SP-1',
    );
    expect(notificationDescription(restored, 'pt-BR')).toBe('10.200.1.10');
  });

  it('shows an urgent vulnerability with its servers', () => {
    const urgent = item('security.vulnerability', {
      kind: 'urgent',
      code: 'CVE-2024-6387',
      serverCount: '2',
      servers: 'agent-web-1, agent-api-1',
    });
    const titled = (key: string, params?: Record<string, string>) =>
      `${key}:${params?.['code']}:${params?.['count']}`;
    expect(notificationIcon(urgent)).toBe('bug_report');
    expect(notificationTitle(urgent, titled)).toBe(
      'notifications.securityVulnerability:CVE-2024-6387:2',
    );
    expect(notificationDescription(urgent, 'pt-BR')).toBe('agent-web-1, agent-api-1');
  });

  it('shows resolved and reboot-pending vulnerability notices', () => {
    const titled = (key: string, params?: Record<string, string>) => `${key}:${params?.['code']}`;
    const resolved = item('security.vulnerability', { kind: 'resolved', code: 'CVE-2026-1' });
    expect(notificationIcon(resolved)).toBe('check_circle');
    expect(notificationTitle(resolved, titled)).toBe(
      'notifications.securityVulnerabilityResolved:CVE-2026-1',
    );
    const reboot = item('security.vulnerability', { kind: 'reboot_pending', code: 'CVE-2026-2' });
    expect(notificationIcon(reboot)).toBe('warning');
    expect(notificationTitle(reboot, titled)).toBe(
      'notifications.securityVulnerabilityRebootPending:CVE-2026-2',
    );
  });

  it('shows the V12 firmware, threat and hardening notices with their details', () => {
    const titled = (key: string, params?: Record<string, string>) =>
      `${key}:${params?.['device'] ?? params?.['server']}:${params?.['count']}`;
    const firmware = item('security.network_device', {
      device: 'edge firewall',
      count: '2',
      codes: 'CVE-2024-21762, CVE-2023-27997',
    });
    expect(notificationIcon(firmware)).toBe('router');
    expect(notificationTitle(firmware, titled)).toBe(
      'notifications.securityNetworkDevice:edge firewall:2',
    );
    expect(notificationDescription(firmware, 'pt-BR')).toBe('CVE-2024-21762, CVE-2023-27997');
    const threat = item('security.threat', {
      server: 'web-1',
      count: '1',
      threats: 'Eicar-Signature',
    });
    expect(notificationIcon(threat)).toBe('pest_control');
    expect(notificationTitle(threat, titled)).toBe('notifications.securityThreat:web-1:1');
    expect(notificationDescription(threat, 'pt-BR')).toBe('Eicar-Signature');
    const hardening = item('security.hardening', {
      server: 'web-1',
      count: '1',
      checks: 'mac.sip',
    });
    expect(notificationIcon(hardening)).toBe('rule');
    expect(notificationTitle(hardening, titled)).toBe('notifications.securityHardening:web-1:1');
    expect(notificationDescription(hardening, 'pt-BR')).toBe('mac.sip');
  });

  it('shows the patch campaign notices by kind', () => {
    const named = (key: string, params?: Record<string, string>) => `${key}:${params?.['server']}`;
    const started = item('security.patch', {
      kind: 'campaign_started',
      cves: 'CVE-2026-1',
      targetCount: '4',
      successCount: '0',
    });
    expect(notificationIcon(started)).toBe('system_update_alt');
    expect(notificationTitle(started, named)).toBe('notifications.securityPatchStarted:');
    expect(notificationDescription(started, 'pt-BR')).toBe('CVE-2026-1 · 0/4');
    const failed = item('security.patch', {
      kind: 'run_failed',
      server: 'web-1',
      error: 'timeout',
    });
    expect(notificationIcon(failed)).toBe('report');
    expect(notificationTitle(failed, named)).toBe('notifications.securityPatchRunFailed:web-1');
    expect(notificationDescription(failed, 'pt-BR')).toBe('timeout');
    expect(notificationTitle(item('security.patch', { kind: 'campaign_halted' }), named)).toBe(
      'notifications.securityPatchHalted:',
    );
    expect(notificationTitle(item('security.patch', { kind: 'campaign_completed' }), named)).toBe(
      'notifications.securityPatchCompleted:',
    );
  });
});

describe('time clock kiosk notifications (K4b)', () => {
  const named = (key: string, params?: Record<string, string>) =>
    [key, params?.['kiosk'], params?.['employee'] ?? params?.['count'] ?? ''].join(':');

  it('shows the offline, PIN locked and refused mark notices of a time clock', () => {
    const offline = item('hr.time_clock_kiosk.offline', { kiosk: 'Recepcao' });
    expect(notificationIcon(offline)).toBe('signal_wifi_off');
    expect(notificationTitle(offline, named)).toBe('notifications.hrKioskOffline:Recepcao:');
    const locked = item('hr.time_clock_kiosk.pin_locked', { kiosk: 'Recepcao', employee: 'Ana' });
    expect(notificationIcon(locked)).toBe('lock_clock');
    expect(notificationTitle(locked, named)).toBe('notifications.hrKioskPinLocked:Recepcao:Ana');
    const refused = item('hr.time_clock_kiosk.rejected', { kiosk: 'Recepcao', count: '3' });
    expect(notificationIcon(refused)).toBe('running_with_errors');
    expect(notificationTitle(refused, named)).toBe('notifications.hrKioskRejected:Recepcao:3');
  });
});

describe('platform disk notifications', () => {
  function disk(severity: string, params: Record<string, string>): InboxNotification {
    return { type: 'monitoring.disk', severity, params, lastEventAt: null } as unknown as InboxNotification;
  }

  it('shows warning, critical, forecast and recovery', () => {
    const base = { agentName: 'agent-app-1', usagePercent: '85.0' };
    const warning = disk('warning', base);
    expect(notificationIcon(warning)).toBe('storage');
    expect(notificationTitle(warning, (key, params) => `${key}:${params?.['server']}`)).toBe(
      'notifications.diskWarning:agent-app-1',
    );
    expect(notificationTitle(disk('error', base), (key) => key)).toBe('notifications.diskCritical');
    expect(notificationTitle(disk('warning', { ...base, daysToFull: '9' }), (key) => key)).toBe(
      'notifications.diskForecast',
    );
    const recovered = disk('info', base);
    expect(notificationIcon(recovered)).toBe('check_circle');
    expect(notificationTitle(recovered, (key) => key)).toBe('notifications.diskRecovered');
  });
});

describe('platform operations approval notifications', () => {
  it('shows a pending approval request with its title and HTTP target', () => {
    const approval = item('ops.approval', {
      title: 'Apply runtime reconcile',
      method: 'POST',
      path: '/api/v1/system/runtime/reconcile-jobs',
    });
    expect(notificationIcon(approval)).toBe('gavel');
    expect(notificationTitle(approval, (key, params) => `${key}:${params?.['title']}`)).toBe(
      'notifications.opsApprovalPending:Apply runtime reconcile',
    );
    expect(notificationDescription(approval, 'pt-BR')).toBe(
      'POST /api/v1/system/runtime/reconcile-jobs',
    );
  });

  it('falls back to method + path when title is omitted', () => {
    const approval = item('ops.approval', {
      method: 'POST',
      path: '/api/v1/system/database/principals',
      reason: 'Rotate database credential',
    });
    expect(notificationTitle(approval, (key, params) => `${key}:${params?.['title']}`)).toBe(
      'notifications.opsApprovalPending:POST /api/v1/system/database/principals',
    );
  });
});

describe('tenant AI key-change security notifications', () => {
  const translate = (key: string, params?: Record<string, string>) => {
    const labels: Record<string, string> = {
      'notifications.aiTenantKeyAction.created': 'criada',
      'notifications.aiTenantKeyAction.replaced': 'substituída',
      'notifications.aiTenantKeyAction.deleted': 'excluída',
    };
    if (key === 'notifications.aiTenantKeyChanged') {
      return `Chave de IA ${params?.['action']}: provedor ${params?.['provider']} (final ${params?.['fingerprint']}) por ${params?.['actor']}`;
    }
    return labels[key] ?? key;
  };

  it('uses the key icon and translates created, replaced and deleted actions', () => {
    for (const [action, expectedAction] of [
      ['created', 'criada'],
      ['replaced', 'substituída'],
      ['deleted', 'excluída'],
    ] as const) {
      const notice = {
        ...item('ai.tenant.key_changed', {
          action,
          provider: 'OpenAI Prod',
          fingerprint: 'abcd1234',
          actor: 'Maria Silva',
        }),
        severity: 'warning' as const,
        route: '/settings/tenant-ai',
      };
      expect(notificationIcon(notice)).toBe('key');
      expect(notificationTitle(notice, translate)).toBe(
        `Chave de IA ${expectedAction}: provedor OpenAI Prod (final abcd1234) por Maria Silva`,
      );
      expect(notice.route).toBe('/settings/tenant-ai');
    }
  });

  it('passes through an unknown action verbatim', () => {
    const notice = item('ai.tenant.key_changed', {
      action: 'rotated',
      provider: 'Anthropic',
      fingerprint: '9988aabb',
      actor: 'Admin',
    });
    expect(notificationTitle(notice, translate)).toBe(
      'Chave de IA rotated: provedor Anthropic (final 9988aabb) por Admin',
    );
  });
});

describe('voip.pabx.anomaly notification', () => {
  it('renders warning icon and translated kind title', () => {
    const translate = (key: string, params?: Record<string, string>) => {
      if (key === 'voipPabx.anomalyKind.international') return 'Chamadas internacionais';
      if (key === 'notifications.pabxTrafficAnomaly') {
        return `PABX ${params?.['account']}: ${params?.['kind']} (${params?.['calls']} chamadas)`;
      }
      return key;
    };
    const notice = {
      ...item('voip.pabx.anomaly', {
        account: 'Matriz SP',
        kind: 'international',
        calls: '14',
      }),
      severity: 'warning' as const,
      route: '/voip/pabx/accounts?anomalies=acc-1',
    };
    expect(notificationIcon(notice)).toBe('warning');
    expect(notificationTitle(notice, translate)).toBe(
      'PABX Matriz SP: Chamadas internacionais (14 chamadas)',
    );
  });
});

describe('voip.pabx.call_summary notification', () => {
  it('renders summarize icon and translated title', () => {
    const translate = (key: string) =>
      key === 'notifications.pabxCallSummary' ? 'Resumo de chamada PABX pronto' : key;
    const notice = {
      ...item('voip.pabx.call_summary', { cdr: 'cdr-1' }),
      severity: 'info' as const,
      route: '/voip/pabx/cdr?summary=cdr-1',
    };
    expect(notificationIcon(notice)).toBe('summarize');
    expect(notificationTitle(notice, translate)).toBe('Resumo de chamada PABX pronto');
  });
});

describe('financial alerts notifications', () => {
  const translate = (key: string, params?: Record<string, string>) =>
    params ? `${key}:${JSON.stringify(params)}` : key;

  it('displays overdue receivable notification with fallback route', () => {
    const notice = item('financial.receivable.overdue', {
      customer: 'ACME Ltda',
      description: 'Mensalidade Dezembro',
      dueDate: '2026-12-10',
    });
    expect(notificationIcon(notice)).toBe('alarm');
    expect(notificationTitle(notice, translate)).toBe(
      'notifications.financialReceivableOverdueCustomer:{"customer":"ACME Ltda"}',
    );
    expect(notificationDescription(notice, 'pt-BR')).toBe('Mensalidade Dezembro · 2026-12-10');
    expect(notificationRoute(notice)).toBe('/financial/receivables?status=overdue');
  });

  it('displays delinquency threshold notification with dashboard route', () => {
    const notice = item('financial.delinquency.threshold', {
      rate: '18.5',
      threshold: '10',
    });
    expect(notificationIcon(notice)).toBe('trending_down');
    expect(notificationTitle(notice, translate)).toBe(
      'notifications.financialDelinquencyThreshold:{"rate":"18.5","threshold":"10"}',
    );
    expect(notificationRoute(notice)).toBe('/financial/dashboard');
  });

  it('displays negative projected balance notification with dashboard route', () => {
    const notice = item('financial.projected_balance.negative', {
      date: '2026-12-28',
      amount: '-R$ 250,00',
    });
    expect(notificationIcon(notice)).toBe('account_balance_wallet');
    expect(notificationTitle(notice, translate)).toBe(
      'notifications.financialNegativeBalance:{"date":"2026-12-28","amount":"-R$ 250,00"}',
    );
    expect(notificationDescription(notice, 'pt-BR')).toBe('-R$ 250,00');
    expect(notificationRoute(notice)).toBe('/financial/dashboard');
  });
});
