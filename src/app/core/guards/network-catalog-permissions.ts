/** Explicit compatibility aliases for the shared Network catalogs; never alias other ISP rights. */
export function networkCatalogPermissionAliases(permission: string): readonly string[] {
  if (permission === 'platform.network.manage')
    return ['platform.isp.manage', 'platform.master.access'];
  const match = /^tenant\.network\.(vendors|vendor-models)\.(read|write|delete)$/.exec(permission);
  return match ? [`tenant.isp.${match[1]}.${match[2]}`, 'platform.master.access'] : [];
}
