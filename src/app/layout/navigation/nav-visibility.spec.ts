import { NAV_ITEMS, type NavItem } from './nav-registry';
import { visibleNavigation } from './nav-visibility';
import {
  RESALE_ACCOUNT_MODULES,
  resaleAccountData,
  resaleAccountsRoute,
} from '../../pages/resale/resale-account-modules';

const resaleRoot = (): NavItem => {
  const root = NAV_ITEMS.find((item) => item.id === 'resale');
  if (!root) throw new Error('resale root missing');
  return root;
};

function visible(grants: string[], permissions: string[]) {
  return visibleNavigation([resaleRoot()], {
    permitted: (item) => (item.permissions ?? []).every((code) => permissions.includes(code)),
    entitled: (code) => !code || grants.includes(code),
    context: () => true,
  });
}

describe('Revenda › Contas visibility (anyOf)', () => {
  it('uses the same rules as the resale account modules', () => {
    expect(resaleRoot().anyOf).toEqual(
      RESALE_ACCOUNT_MODULES.map(({ entitlementCode, permissions }) =>
        permissions ? { entitlementCode, permissions } : { entitlementCode },
      ),
    );
  });

  it('shows the entry when one module is contracted and readable', () => {
    expect(visible(['module.dns.cloud'], []).map((item) => item.id)).toEqual(['resale']);
  });

  it('hides the module when the contracted module lacks the read permission', () => {
    expect(visible(['module.infragis.*'], [])).toEqual([]);
    expect(visible(['module.infragis.*'], ['tenant.infragis.accounts.read']).length).toBe(1);
  });

  it('hides the module without any resale entitlement', () => {
    expect(visible([], ['tenant.isp.accounts.read'])).toEqual([]);
  });
});

describe('resale account routes', () => {
  it('build the tab route and breadcrumb of each module', () => {
    for (const module of RESALE_ACCOUNT_MODULES) {
      const data = resaleAccountData(module.code);
      expect(data.scope).toBe('tenant');
      expect(data.breadcrumbTrail.at(-1)).toEqual({
        label: module.label,
        url: resaleAccountsRoute(module.code),
      });
    }
  });

  it('keeps module codes unique', () => {
    const codes = RESALE_ACCOUNT_MODULES.map((module) => module.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

// Entitlements add up along the menu path, like the API: a module route policy (`module.<m>.*`)
// plus the resource the entry asks for. A resource grant alone (a module cancelled while a resource
// subscription stays) must hide the entry, because the API answers 402 for it.
describe('cumulative entitlement inheritance', () => {
  const tenantChecks = (grants: string[]) => ({
    permitted: () => true,
    entitled: (code?: string) =>
      !code ||
      grants.some(
        (grant) => grant === code || (grant.endsWith('.*') && code.startsWith(grant.slice(0, -1))),
      ),
    // Tenant view: master-only entries never reach the entitlement check.
    context: (item: NavItem) => item.scope === 'tenant' || item.scope === 'both',
  });

  const leafIds = (items: NavItem[]): string[] =>
    items.flatMap((item) => (item.children?.length ? leafIds(item.children) : [item.id]));

  const visibleLeaves = (rootId: string, grants: string[]) => {
    const root = NAV_ITEMS.find((item) => item.id === rootId);
    if (!root) throw new Error(`${rootId} root missing`);
    return leafIds(visibleNavigation([root], tenantChecks(grants)));
  };

  it('hides a module whose only grants are resources', () => {
    expect(
      visibleLeaves('cyber-security', ['module.cyber-security.secret-accounts']),
    ).not.toContain('cyber-security/secret-accounts');
    expect(visibleLeaves('hosting', ['module.hosting.vps.ip'])).not.toContain(
      'hosting/vps/public-ips',
    );
    expect(visibleLeaves('authentication', ['module.authentication.account'])).toEqual([]);
    expect(visibleLeaves('logs', ['module.logs.account', 'module.logs.source'])).toEqual([]);
    expect(visibleLeaves('website', ['module.website.site'])).toEqual([]);
  });

  it('shows a resource entry when the module and the resource are contracted', () => {
    expect(visibleLeaves('hosting', ['module.hosting.*', 'module.hosting.vps.ip'])).toContain(
      'hosting/vps/public-ips',
    );
    expect(
      visibleLeaves('authentication', ['module.authentication.*', 'module.authentication.account']),
    ).toContain('authentication/profiles');
    expect(visibleLeaves('logs', ['module.logs.*'])).toEqual(['logs/sources', 'logs/searches']);
  });

  it('lets an empty entitlement code clear the inherited chain', () => {
    const tree: NavItem[] = [
      {
        id: 'm',
        label: 'nav.m',
        entitlementCode: 'module.m.*',
        requiresEnvironment: true,
        children: [
          { id: 'm/free', label: 'nav.m.free', route: '/m/free', entitlementCode: '' },
          { id: 'm/paid', label: 'nav.m.paid', route: '/m/paid' },
        ],
      },
    ];
    expect(leafIds(visibleNavigation(tree, tenantChecks([]), 'tenant'))).toEqual(['m/free']);
  });

  // The API gates every module route with `module.<m>.*` (BillingEntitlementPolicy), except the
  // routes listed here, whose policy or service asks for the resource itself. A tenant entry that
  // needs a resource of another module must sit under its module code, or the menu drifts from the
  // API again.
  const RESOURCE_POLICY_MODULES = new Set(['network', 'dns']);
  const RESOURCE_POLICY_CODES = new Set(['module.hosting.dns.zone']);

  it('puts every tenant resource entry under its module route policy', () => {
    const drift: string[] = [];
    const walk = (items: NavItem[], chain: readonly string[]) => {
      for (const item of items) {
        const next =
          item.entitlementCode === undefined
            ? chain
            : item.entitlementCode
              ? [...chain, item.entitlementCode]
              : [];
        if (item.children?.length) {
          walk(item.children, next);
          continue;
        }
        for (const code of next) {
          const match = /^module\.([a-z0-9-]+)\.(?!\*$)/.exec(code);
          if (!match || RESOURCE_POLICY_MODULES.has(match[1]) || RESOURCE_POLICY_CODES.has(code))
            continue;
          if (!next.includes(`module.${match[1]}.*`)) drift.push(`${item.id}: ${code}`);
        }
      }
    };
    walk(NAV_ITEMS, []);
    expect(drift).toEqual([]);
  });
});
