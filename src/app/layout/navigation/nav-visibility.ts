import type { MenuScope, NavItem } from './nav-registry';

type Visibility = {
  permitted: (item: NavItem) => boolean;
  entitled: (code?: string) => boolean;
  context: (item: NavItem) => boolean;
};

/**
 * Project each leaf's inherited scope and entitlements before deciding whether its group survives.
 * Entitlements add up along the path: a leaf needs its own code and every ancestor's code, as the
 * API does for a resource page (the module route policy, e.g. `module.hosting.*`, plus the resource
 * the menu asks for, e.g. `module.hosting.vps.ip`). An empty `entitlementCode` clears the chain.
 */
export function visibleNavigation(
  items: NavItem[],
  checks: Visibility,
  inheritedScope?: MenuScope,
  inheritedEntitlements: readonly string[] = [],
): NavItem[] {
  return items.flatMap((item) => {
    const scope =
      item.scope ??
      (item.masterRoute && item.route
        ? 'both'
        : item.masterRoute
          ? 'master'
          : item.requiresEnvironment
            ? 'tenant'
            : (inheritedScope ?? 'public'));
    const entitlements =
      item.entitlementCode === undefined
        ? inheritedEntitlements
        : item.entitlementCode
          ? [...inheritedEntitlements, item.entitlementCode]
          : [];
    const scoped = { ...item, scope };
    if (!checks.permitted(scoped)) return [];
    if (item.children?.length) {
      const children = visibleNavigation(item.children, checks, scope, entitlements);
      return children.length ? [{ ...scoped, children }] : [];
    }
    if (
      (scope === 'tenant' || scope === 'both') &&
      !entitlements.every((code) => checks.entitled(code))
    )
      return [];
    if (
      item.anyOf?.length &&
      !item.anyOf.some(
        (rule) =>
          checks.entitled(rule.entitlementCode) &&
          checks.permitted({ ...scoped, permissions: rule.permissions, anyOf: undefined }),
      )
    )
      return [];
    return checks.context(scoped) ? [scoped] : [];
  });
}
