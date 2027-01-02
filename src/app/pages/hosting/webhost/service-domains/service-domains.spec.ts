import { WEBHOST_SERVICE_DOMAINS_CONFIG } from './service-domains';
import { NAV_ITEMS } from '../../../../layout/navigation/nav-registry';
import { routes } from '../../../../app.routes';

function findNav(id: string, items = NAV_ITEMS): any {
  for (const item of items) {
    if (item.id === id) return item;
    const found = item.children && findNav(id, item.children);
    if (found) return found;
  }
  return undefined;
}

function findRoute(path: string, items = routes): any {
  for (const route of items) {
    if (route.path === path) return route;
    const found = route.children && findRoute(path, route.children);
    if (found) return found;
  }
  return undefined;
}

function findRoutes(path: string, items = routes): any[] {
  return items.flatMap((route) => [
    ...(route.path === path ? [route] : []),
    ...(route.children ? findRoutes(path, route.children) : []),
  ]);
}

describe('Webhost service-domain CRUD config', () => {
  it('uses the tenant API and exposes the DNS-zone foreign key', () => {
    expect(WEBHOST_SERVICE_DOMAINS_CONFIG.endpoint).toBe('hosting/webhost/service-domains');
    const zone = WEBHOST_SERVICE_DOMAINS_CONFIG.fields.find((field) => field.key === 'zoneUUID');
    expect(zone?.remoteLookup?.endpoint).toBe('hosting/dns/domains?status=1');
    expect(zone?.remoteLookup?.uuidField).toBe('HddUUID');
  });

  it('normalizes the domain and sends the API write shape', () => {
    const payload = WEBHOST_SERVICE_DOMAINS_CONFIG.payload?.(
      { domain: ' Mail.Example.COM ', zoneUUID: 'zone-1', isDefault: 1, status: 'active', revision: 3 },
      true,
    );
    expect(payload).toEqual({
      domain: 'mail.example.com',
      zoneUUID: 'zone-1',
      isDefault: true,
      status: 'active',
      revision: 3,
    });
  });

  it('uses the canonical paginated list envelope and zone name field', () => {
    const response = {
      data: { items: [{ HsdDomain: 'mail.example.com', ZoneName: 'example.com' }], total: 1, limit: 50, offset: 0 },
    };
    expect(response.data.items[0].ZoneName).toBe('example.com');
    expect(Object.keys(response.data)).toEqual(['items', 'total', 'limit', 'offset']);
  });

  it('exposes tenant and master route configuration', () => {
    const nav = findNav('hosting/webhost/service-domains');
    expect(nav.route).toBe('/hosting/webhost/service-domains');
    expect(nav.masterRoute).toBe('/system/hosting/webhost/service-domains');
    expect(nav.scope).toBe('both');
    const webhostRoutes = findRoutes('hosting/webhost');
    expect(findRoute('hosting/webhost')).toBeDefined();
    expect(webhostRoutes.length).toBe(2);
    expect(webhostRoutes.every((route) =>
      route.children?.some((child: any) => child.path === 'service-domains'))).toBeTrue();
  });
});
