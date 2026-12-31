import { featureRequestStatusLabel } from '../pages/support/shared/feature-requests';
import type { InboxNotification } from './notification-inbox.service';

type Translate = (key: string, params?: Record<string, string>) => string;

/** Description field of the V12 Cyber Security notices (firmware codes, threat names, check codes). */
const SECURITY_DETAIL: Record<string, string> = {
  'security.network_device': 'codes',
  'security.threat': 'threats',
  'security.hardening': 'checks',
};

/** Title key of the patch campaign notice by `kind`. */
const PATCH_TITLE_KEYS: Record<string, string> = {
  campaign_started: 'notifications.securityPatchStarted',
  campaign_halted: 'notifications.securityPatchHalted',
  campaign_completed: 'notifications.securityPatchCompleted',
  run_failed: 'notifications.securityPatchRunFailed',
};

/** Action label key of the tenant AI provider key-change security notice. */
const AI_TENANT_KEY_ACTION_KEYS: Record<string, string> = {
  created: 'notifications.aiTenantKeyAction.created',
  replaced: 'notifications.aiTenantKeyAction.replaced',
  deleted: 'notifications.aiTenantKeyAction.deleted',
};

/** Kind label key of a PABX traffic anomaly notification. */
const PABX_ANOMALY_KIND_KEYS: Record<string, string> = {
  international: 'voipPabx.anomalyKind.international',
  off_hours: 'voipPabx.anomalyKind.off_hours',
  failure_spike: 'voipPabx.anomalyKind.failure_spike',
  burst: 'voipPabx.anomalyKind.burst',
};

const VULNERABILITY_KIND: Record<string, { icon: string; titleKey: string }> = {
  resolved: {
    icon: 'check_circle',
    titleKey: 'notifications.securityVulnerabilityResolved',
  },
  reboot_pending: {
    icon: 'warning',
    titleKey: 'notifications.securityVulnerabilityRebootPending',
  },
};

const FINANCIAL_DEFAULT_ROUTES: Record<string, string> = {
  'financial.receivable.overdue': '/financial/receivables?status=overdue',
  'financial.delinquency.threshold': '/financial/dashboard',
  'financial.alert.delinquency_threshold': '/financial/dashboard',
  'financial.projected_balance.negative': '/financial/dashboard',
  'financial.alert.negative_balance': '/financial/dashboard',
};

/** Target route of an inbox notification (uses API route when present, else financial fallback). */
export function notificationRoute(item: InboxNotification): string {
  return item.route || FINANCIAL_DEFAULT_ROUTES[item.type] || '/';
}

/** Description of the patch notice: the error of a failed run, else the CVEs and the counters. */
function patchDetail(params: InboxNotification['params']): string {
  if (params['kind'] === 'run_failed') {
    return String(params['error'] ?? '');
  }
  const counters =
    params['targetCount'] === undefined
      ? ''
      : `${params['successCount'] ?? 0}/${params['targetCount']}`;
  return [params['cves'], counters].filter(Boolean).join(' · ');
}

/** Icon by notification type (never by read state; the row style carries the state). */
export function notificationIcon(item: InboxNotification): string {
  switch (item.type) {
    case 'support.ticket.reply':
      return 'forum';
    case 'billing.subscription':
      return 'payments';
    case 'feature_request.status':
      return 'lightbulb';
    case 'release_note.published':
      return 'campaign';
    case 'release_note.upcoming':
      return 'schedule';
    case 'logs.account.cap_warning':
    case 'logs.account.capped':
      return 'receipt_long';
    case 'voip.pabx.extension.offline':
      return 'phone_disabled';
    case 'voip.pabx.anomaly':
      return 'warning';
    case 'voip.pabx.call_summary':
      return 'summarize';
    case 'dns.monitor.target':
      return item.params['state'] === 'down' ? 'cloud_off' : 'cloud_done';
    case 'monitoring.disk':
      return item.severity === 'info' ? 'check_circle' : 'storage';
    case 'ops.approval':
      return 'gavel';
    case 'workorders.order.overdue':
      return 'alarm';
    case 'cyber_security.unblock_request':
      return 'lock_open';
    case 'cyber_security.risk_rule_expiring':
      return 'policy';
    case 'security.alert':
      return 'gpp_bad';
    case 'security.protection':
      return item.params['kind'] === 'restored' ? 'verified_user' : 'gpp_maybe';
    case 'security.agent':
      return item.params['kind'] === 'restored' ? 'lan' : 'portable_wifi_off';
    case 'mgmt_vpn.tunnel':
      return item.params['kind'] === 'restored' ? 'lan' : 'portable_wifi_off';
    case 'security.vulnerability':
      return VULNERABILITY_KIND[String(item.params['kind'] ?? '')]?.icon ?? 'bug_report';
    case 'security.network_device':
      return 'router';
    case 'security.threat':
      return 'pest_control';
    case 'security.hardening':
      return 'rule';
    case 'security.patch':
      return item.params['kind'] === 'run_failed' || item.params['kind'] === 'campaign_halted'
        ? 'report'
        : 'system_update_alt';
    case 'security.digest':
      return 'summarize';
    case 'website.order.activation':
      return 'storefront';
    case 'website.order.cancelled':
      return 'event_busy';
    case 'website.order.plan_changed':
      return 'swap_vert';
    case 'hr.time_request':
      return item.params['event'] === 'request_message' ? 'chat' : 'pending_actions';
    case 'hr.time_clock_kiosk.offline':
      return 'signal_wifi_off';
    case 'hr.time_clock_kiosk.pin_locked':
      return 'lock_clock';
    case 'hr.time_clock_kiosk.rejected':
      return 'running_with_errors';
    case 'platform.signup.capacity':
      return 'group_off';
    case 'platform.signup.reopened':
      return 'how_to_reg';
    case 'ai.tenant.key_changed':
      return 'key';
    case 'financial.receivable.overdue':
      return 'alarm';
    case 'financial.delinquency.threshold':
    case 'financial.alert.delinquency_threshold':
      return 'trending_down';
    case 'financial.projected_balance.negative':
    case 'financial.alert.negative_balance':
      return 'account_balance_wallet';
    default:
      return 'notifications';
  }
}

export function notificationTitle(item: InboxNotification, t: Translate): string {
  const param = (key: string) => String(item.params[key] ?? '');
  switch (item.type) {
    case 'support.ticket.reply':
      return t('notifications.ticketReply', { protocol: param('protocol') });
    case 'billing.subscription':
      return t(`notifications.billing.${param('kind') || 'PAYMENT_FAILED'}`);
    case 'feature_request.status':
      return t('notifications.ideaStatus', {
        code: param('code'),
        status: featureRequestStatusLabel(param('status'), (key) => t(key)),
      });
    case 'release_note.published':
      return t('notifications.releaseNotePublished', { code: param('code') });
    case 'release_note.upcoming':
      return t('notifications.releaseNoteUpcoming', { code: param('code') });
    case 'logs.account.cap_warning':
      return t('notifications.logsCapWarning', {
        account: param('account'),
        percent: param('percent'),
      });
    case 'logs.account.capped':
      return t('notifications.logsCapped', { account: param('account') });
    case 'voip.pabx.extension.offline':
      return t('notifications.pabxExtensionsOffline', {
        account: param('account'),
        count: param('count'),
        minutes: param('minutes'),
      });
    case 'voip.pabx.anomaly': {
      const kindKey = PABX_ANOMALY_KIND_KEYS[param('kind')];
      return t('notifications.pabxTrafficAnomaly', {
        account: param('account') || param('accountName') || param('name'),
        kind: kindKey ? t(kindKey) : param('kind'),
        calls: param('calls') || '0',
      });
    }
    case 'voip.pabx.call_summary':
      return t('notifications.pabxCallSummary');
    case 'dns.monitor.target':
      return t(
        param('state') === 'down'
          ? 'notifications.dnsTargetDown'
          : 'notifications.dnsTargetRecovered',
        { name: param('name') },
      );
    case 'monitoring.disk':
      // The platform disk alert bell (critical >= 90%, warning >= 80%, fill forecast, recovered).
      return t(
        item.severity === 'info'
          ? 'notifications.diskRecovered'
          : param('daysToFull')
            ? 'notifications.diskForecast'
            : item.severity === 'error'
              ? 'notifications.diskCritical'
              : 'notifications.diskWarning',
        { server: param('agentName'), percent: param('usagePercent'), days: param('daysToFull') },
      );
    case 'ops.approval':
      return t('notifications.opsApprovalPending', {
        title: param('title') || [param('method'), param('path')].filter(Boolean).join(' '),
      });
    case 'workorders.order.overdue':
      return t('notifications.workOrderOverdue', { id: param('id') });
    case 'cyber_security.unblock_request':
      return t('notifications.cyberUnblockRequest', { value: param('value') });
    case 'cyber_security.risk_rule_expiring':
      return t('notifications.cyberRiskRuleExpiring', {
        name: param('name') || param('ruleId'),
        date: param('validUntil'),
      });
    case 'security.alert':
      return t('notifications.securityCriticalAlert', { server: param('server') });
    case 'security.protection':
      return t(
        param('kind') === 'restored'
          ? 'notifications.securityProtectionRestored'
          : 'notifications.securityProtectionLost',
        { server: param('server') },
      );
    case 'security.agent':
      return t(
        param('kind') === 'restored'
          ? 'notifications.securityAgentRestored'
          : 'notifications.securityAgentOffline',
        { server: param('server') },
      );
    case 'mgmt_vpn.tunnel':
      return t(
        param('kind') === 'restored'
          ? 'notifications.mgmtVpnTunnelRestored'
          : 'notifications.mgmtVpnTunnelDown',
        { device: param('device'), address: param('address') },
      );
    case 'security.vulnerability': {
      const kind = VULNERABILITY_KIND[param('kind')];
      return kind
        ? t(kind.titleKey, { code: param('code') })
        : t('notifications.securityVulnerability', {
            code: param('code'),
            count: param('serverCount') || '1',
          });
    }
    case 'security.network_device':
      return t('notifications.securityNetworkDevice', {
        device: param('device'),
        count: param('count') || '1',
      });
    case 'security.threat':
      return t('notifications.securityThreat', {
        server: param('server'),
        count: param('count') || '1',
      });
    case 'security.hardening':
      return t('notifications.securityHardening', {
        server: param('server'),
        count: param('count') || '1',
      });
    case 'security.patch':
      return t(PATCH_TITLE_KEYS[param('kind')] ?? PATCH_TITLE_KEYS['campaign_started'], {
        server: param('server'),
        scope: param('scope'),
        count: param('failedCount') || '0',
      });
    case 'security.digest':
      return t('notifications.securityDigest');
    case 'website.order.activation':
      return t(
        param('step') === 'manual'
          ? 'notifications.websiteOrderManual'
          : 'notifications.websiteOrderBlocked',
        { id: param('orderId') },
      );
    case 'website.order.cancelled':
      return t(
        param('mode') === 'withdrawal'
          ? 'notifications.websiteOrderWithdrawal'
          : param('mode') === 'end_of_cycle'
            ? 'notifications.websiteOrderCancelScheduled'
            : 'notifications.websiteOrderCancelled',
        { id: param('orderId') },
      );
    case 'website.order.plan_changed':
      return t(
        param('change') === 'failed'
          ? 'notifications.websiteOrderPlanChangeFailed'
          : param('change') === 'dropped'
            ? 'notifications.websiteOrderPlanChangeDropped'
            : 'notifications.websiteOrderPlanChangeScheduled',
        { id: param('orderId'), offer: param('newOffer') },
      );
    case 'hr.time_request':
      return t(
        param('event') === 'request_message'
          ? 'notifications.hrTimeRequestMessage'
          : 'notifications.hrTimeRequest',
        { employee: param('employee') },
      );
    case 'hr.time_clock_kiosk.offline':
      return t('notifications.hrKioskOffline', { kiosk: param('kiosk') });
    case 'hr.time_clock_kiosk.pin_locked':
      return t('notifications.hrKioskPinLocked', {
        kiosk: param('kiosk'),
        employee: param('employee'),
      });
    case 'hr.time_clock_kiosk.rejected':
      return t('notifications.hrKioskRejected', { kiosk: param('kiosk'), count: param('count') });
    case 'platform.signup.capacity':
      return t('notifications.signupCapacity', { max: param('maxTenants') });
    case 'platform.signup.reopened':
      return t('notifications.signupReopened');
    case 'ai.tenant.key_changed': {
      const actionKey = AI_TENANT_KEY_ACTION_KEYS[param('action')];
      return t('notifications.aiTenantKeyChanged', {
        action: actionKey ? t(actionKey) : param('action'),
        provider: param('provider'),
        fingerprint: param('fingerprint'),
        actor: param('actor'),
      });
    }
    case 'financial.receivable.overdue': {
      const customer = param('customer');
      return customer
        ? t('notifications.financialReceivableOverdueCustomer', { customer })
        : t('notifications.financialReceivableOverdue', { count: param('count') || '1' });
    }
    case 'financial.delinquency.threshold':
    case 'financial.alert.delinquency_threshold':
      return t('notifications.financialDelinquencyThreshold', {
        rate: param('rate') || param('percent') || '0',
        threshold: param('threshold') || '0',
      });
    case 'financial.projected_balance.negative':
    case 'financial.alert.negative_balance':
      return t('notifications.financialNegativeBalance', {
        date: param('date'),
        amount: param('amount'),
      });
    default:
      return t('notifications.generic');
  }
}

/** Title of the delivered release note in the user language (then English, Portuguese, Spanish). */
function releaseNoteTitle(item: InboxNotification, language: string): string {
  const byLanguage: Record<string, string> = { 'en-US': 'titleEn', 'es-ES': 'titleEs' };
  const keys = [byLanguage[language] ?? 'titlePt', 'titleEn', 'titlePt', 'titleEs'];
  const found = keys.map((key) => item.params[key]).find((value) => !!value);
  return String(found ?? item.params['subject'] ?? '');
}

/** Subject/offer/title plus the local date of the last event. */
export function notificationDescription(item: InboxNotification, language: string): string {
  const subject =
    item.type === 'security.patch'
      ? patchDetail(item.params)
      : item.type === 'billing.subscription'
        ? item.params['offer']
        : item.type === 'feature_request.status' || item.type === 'workorders.order.overdue'
          ? item.params['title']
          : item.type === 'website.order.activation' ||
              item.type === 'website.order.cancelled' ||
              item.type === 'website.order.plan_changed'
            ? item.params['offer']
            : item.type.startsWith('logs.account.') ||
                item.type === 'cyber_security.unblock_request'
              ? item.params['account']
              : item.type === 'cyber_security.risk_rule_expiring'
                ? item.params['ruleId']
                : item.type === 'voip.pabx.extension.offline'
                  ? item.params['extensions']
                  : item.type === 'dns.monitor.target'
                    ? item.params['failing'] || item.params['target']
                    : item.type === 'mgmt_vpn.tunnel'
                      ? item.params['address']
                      : item.type === 'ops.approval'
                        ? [item.params['method'], item.params['path']].filter(Boolean).join(' ') ||
                          item.params['reason'] ||
                          item.params['requesterLabel'] ||
                          item.params['taskSlug'] ||
                          item.params['subject']
                        : item.type === 'security.alert'
                          ? [item.params['scenario'], item.params['sourceIP']]
                              .filter(Boolean)
                              .join(' · ')
                          : item.type === 'security.vulnerability'
                            ? item.params['servers']
                            : SECURITY_DETAIL[item.type]
                              ? item.params[SECURITY_DETAIL[item.type]]
                              : item.type === 'security.protection' &&
                                  item.params['kind'] === 'lost'
                                ? item.params['services']
                                : item.type.startsWith('security.')
                                  ? item.params['hostname']
                                  : item.type === 'hr.time_request'
                                    ? `#${String(item.params['id'] ?? '')}`
                                    : item.type.startsWith('release_note.')
                                      ? releaseNoteTitle(item, language)
                                      : item.type === 'financial.receivable.overdue'
                                        ? [
                                            item.params['description'],
                                            item.params['dueDate'],
                                            item.params['subject'],
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')
                                        : item.type === 'financial.projected_balance.negative' ||
                                            item.type === 'financial.alert.negative_balance' ||
                                            item.type === 'financial.delinquency.threshold' ||
                                            item.type === 'financial.alert.delinquency_threshold'
                                          ? item.params['amount'] || item.params['subject']
                                          : item.params['subject'];
  const date = item.lastEventAt ? new Date(item.lastEventAt) : null;
  const when =
    date && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' }).format(date)
      : '';
  return [subject ? String(subject) : '', when].filter(Boolean).join(' · ');
}

/** Accessible name: the state first, so screen readers hear what the color shows. */
export function notificationAriaLabel(
  item: InboxNotification,
  t: Translate,
  language: string,
): string {
  const state = t(item.readAt ? 'notifications.read' : 'notifications.unread');
  return `${state}: ${notificationTitle(item, t)}. ${notificationDescription(item, language)}`;
}
