// Revenda › Contas: the canonical resale account of every resold module, one tab each (data only).
// A module whose commercial unit is only identity (name, customer, kind, portal) registers here and
// gets no `Contas` entry in its own menu; technical service accounts (PABX, SMTP, VPS...) stay in
// their service. Workspace handoff: docs/handoffs/2026-12-11-resale-accounts-menu-assessment.md.

export interface ResaleAccountModule {
  /** Route segment under /resale/accounts and the tab id. */
  code: string;
  /** Transloco key of the module name (the module's root menu label). */
  label: string;
  /**
   * Commercial entitlement the tenant needs (fail-closed in the menu and the tabs): the code of the
   * API route policy of the module's accounts list, so the tab shows exactly when the list answers.
   */
  entitlementCode: string;
  /** Permissions the user needs to read the module's accounts. */
  permissions?: string[];
}

/** Tab order: alphabetical by the pt-BR module name. */
export const RESALE_ACCOUNT_MODULES: readonly ResaleAccountModule[] = [
  {
    code: 'authentication',
    label: 'nav.authentication',
    entitlementCode: 'module.authentication.*',
  },
  {
    code: 'cyber-security',
    label: 'nav.cyber-security',
    entitlementCode: 'module.cyber-security.*',
    permissions: ['tenant.cyber-security.accounts.read'],
  },
  {
    code: 'contracts',
    label: 'nav.contracts',
    entitlementCode: 'module.contracts.*',
    permissions: ['tenant.contracts.accounts.read'],
  },
  { code: 'conversations', label: 'nav.conversations', entitlementCode: 'module.conversations.*' },
  { code: 'crm', label: 'nav.crm', entitlementCode: 'module.crm.*' },
  { code: 'dns', label: 'nav.dns', entitlementCode: 'module.dns.cloud' },
  {
    code: 'ged',
    label: 'nav.ged',
    entitlementCode: 'module.ged.*',
    permissions: ['tenant.ged.accounts.read'],
  },
  {
    code: 'infragis',
    label: 'nav.infragis',
    entitlementCode: 'module.infragis.*',
    permissions: ['tenant.infragis.accounts.read'],
  },
  {
    code: 'isp',
    label: 'nav.isp',
    entitlementCode: 'module.isp.*',
    permissions: ['tenant.isp.accounts.read'],
  },
  { code: 'logs', label: 'nav.logs', entitlementCode: 'module.logs.*' },
  { code: 'website', label: 'nav.website', entitlementCode: 'module.website.*' },
  {
    code: 'hr',
    label: 'nav.hr',
    entitlementCode: 'module.hr.*',
    permissions: ['tenant.hr.accounts.read'],
  },
  {
    code: 'sale',
    label: 'nav.sale',
    entitlementCode: 'module.sale.*',
    permissions: ['tenant.commerce.accounts.read'],
  },
];

/** App route of a module's resale accounts tab. */
export function resaleAccountsRoute(code: string): string {
  return `/resale/accounts/${code}`;
}

/** Route data of a module tab: tenant scope, breadcrumb Revenda › <module>. */
export function resaleAccountData(code: string, extra: Record<string, unknown> = {}) {
  const module = RESALE_ACCOUNT_MODULES.find((item) => item.code === code);
  if (!module) throw new Error(`Unknown resale account module: ${code}`);
  return {
    scope: 'tenant',
    ...extra,
    breadcrumbTrail: [
      { label: 'nav.resale', url: '/resale/accounts' },
      { label: module.label, url: resaleAccountsRoute(code) },
    ],
  };
}
