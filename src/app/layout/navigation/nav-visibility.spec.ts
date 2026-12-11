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
