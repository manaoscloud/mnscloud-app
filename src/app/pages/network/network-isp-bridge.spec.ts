import type { ConfigurableCrudRecord } from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  ispManagementIp,
  networkDeviceIspActions,
  networkSiteIspActions,
} from './network-isp-bridge';

const site = {
  NwsUUID: 'site-id',
  NwsRevision: '17',
  NwsKind: 'pop',
  NwsStatus: 1,
  NwsCity: 'City',
};
const device = {
  NwdUUID: 'device-id',
  NwdRevision: '23',
  NwdDeviceClass: 'router',
  NwdStatus: 1,
  ManagedByHosting: 0,
  IspPopIppUUID: 'pop-id',
  NwdManagementHost: '192.0.2.1',
};
const grant =
  (...permissions: string[]) =>
  (permission: string) =>
    permissions.includes(permission);
const all: (permission: string) => boolean = () => true;
const siteAction = (can = all) => networkSiteIspActions(false, can)[0];
const deviceAction = (can = all) => networkDeviceIspActions(false, can)[0];

describe('Network explicit ISP integration', () => {
  it('registers no action in platform scope even when its permission helper grants everything', () => {
    expect(networkSiteIspActions(true, all)).toEqual([]);
    expect(networkDeviceIspActions(true, all)).toEqual([]);
  });

  it('requires both Network and exact ISP permissions', () => {
    expect(siteAction(grant('tenant.network.sites.write')).visible!(site)).toBeFalse();
    expect(siteAction(grant('tenant.isp.pops.write')).visible!(site)).toBeFalse();
    expect(
      siteAction(grant('tenant.network.sites.write', 'tenant.isp.pops.write')).visible!(site),
    ).toBeTrue();
    for (const [kind, permission, other] of [
      ['router', 'tenant.isp.nas.write', 'tenant.isp.olts.write'],
      ['olt', 'tenant.isp.olts.write', 'tenant.isp.nas.write'],
    ]) {
      const row = { ...device, NwdDeviceClass: kind };
      expect(deviceAction(grant(permission)).visible!(row)).toBeFalse();
      expect(deviceAction(grant('tenant.network.devices.write', other)).visible!(row)).toBeFalse();
      expect(
        deviceAction(grant('tenant.network.devices.write', permission)).visible!(row),
      ).toBeTrue();
    }
  });

  it('offers only live POP sites and unmanaged routers/OLTs', () => {
    for (const kind of ['internal', 'customer', 'datacenter', 'office']) {
      expect(siteAction().visible!({ ...site, NwsKind: kind })).toBeFalse();
    }
    for (const status of [-1, 2, null, undefined]) {
      expect(siteAction().visible!({ ...site, NwsStatus: status })).toBeFalse();
      expect(deviceAction().visible!({ ...device, NwdStatus: status })).toBeFalse();
    }
    expect(siteAction().visible!({ ...site, NwsStatus: 0 })).toBeTrue();
    expect(deviceAction().visible!({ ...device, ManagedByHosting: '1' })).toBeFalse();
    expect(deviceAction().visible!({ ...device, NwdDeviceClass: 'switch' })).toBeFalse();
  });

  it('keeps the action visible but explains the missing live POP projection', () => {
    for (const pop of [null, undefined, '']) {
      const row = { ...device, IspPopIppUUID: pop, NetworkSiteNwsUUID: 'site-id' };
      expect(deviceAction().visible!(row)).toBeTrue();
      expect(deviceAction().disabledReason!(row)).toBe('network.ispLink.popRequired');
    }
    expect(deviceAction().disabledReason!(device)).toBe('');
  });

  it('captures the displayed revision and sends only city/state for the POP', () => {
    const row = { ...site };
    const form = siteAction().form!(row);
    row.NwsRevision = '99';
    expect(form.endpoint).toBe('network/sites/site-id/isp-link');
    expect(form.initialValues).toEqual({ city: 'City', state: '' });
    expect(form.fields.every((field) => field.required)).toBeTrue();
    expect(form.canEdit).toBeFalse();
    expect(form.canDelete).toBeFalse();
    expect(
      form.payload!({ city: ' Town ', state: ' Region ', revision: '99', name: 'ignored' }, false),
    ).toEqual({ city: 'Town', state: 'Region', revision: '17' });
  });

  it('uses vendor-scoped remote models and canonical quick-create with parent defaults', () => {
    for (const [kind, type] of [
      ['router', 'NAS'],
      ['olt', 'OLT'],
    ]) {
      const form = deviceAction().form!({ ...device, NwdDeviceClass: kind });
      const vendor = form.fields.find((field) => field.key === 'vendorUUID')!;
      const model = form.fields.find((field) => field.key === 'vendorModelUUID')!;
      expect(vendor.remoteLookup).toEqual({
        endpoint: 'isp/vendors?status=1',
        uuidField: 'VendorUUID',
        labelField: 'VendorName',
      });
      expect(vendor.quickCreate).toBeTruthy();
      expect(model.remoteLookup).toEqual({
        endpoint: `isp/vendor-models?type=${type}&status=1`,
        uuidField: 'VendorModelUUID',
        labelField: 'VendorModelName',
        parameters: { vendorUUID: 'vendorUUID' },
      });
      const quick = model.quickCreate;
      if (!quick || typeof quick.initialValues !== 'function')
        throw new Error('Missing canonical model defaults');
      const context = { values: { vendorUUID: 'vendor-id' }, editing: false, field: model };
      expect(quick.initialValues(context)).toEqual({ vendorUUID: 'vendor-id', type });
    }
  });

  it('offers existing RADIUS NAS only on routers and excludes credentials and unrelated values', () => {
    const values: ConfigurableCrudRecord = {
      ip: '2001:db8::1',
      vendorUUID: 'vendor-id',
      vendorModelUUID: 'model-id',
      authenticationNasUUID: 'radius-id',
      revision: 99,
      password: 'ignored',
      remoteSupport: true,
      popUUID: 'ignored',
      name: 'ignored',
    };
    const router = deviceAction().form!(device);
    const radius = router.fields.find((field) => field.key === 'authenticationNasUUID')!;
    expect(radius.remoteLookup).toEqual({
      endpoint: 'authentication/network-devices?status=1',
      uuidField: 'AanUUID',
      labelField: 'AanName',
    });
    expect(radius.quickCreate).toBeFalse();
    expect(radius.quickCreateExemptReason).toBeTruthy();
    expect(router.endpoint).toBe('network/devices/device-id/isp-link');
    expect(router.initialValues['ip']).toBe('192.0.2.1');
    const expected = {
      ip: '2001:db8::1',
      vendorUUID: 'vendor-id',
      vendorModelUUID: 'model-id',
      revision: '23',
    };
    expect(router.payload!(values, false)).toEqual({
      ...expected,
      authenticationNasUUID: 'radius-id',
    });
    expect(router.payload!({ ...values, authenticationNasUUID: '' }, false)).toEqual(expected);
    const olt = deviceAction().form!({ ...device, NwdDeviceClass: 'olt' });
    expect(olt.fields.map((field) => field.key)).toEqual(['ip', 'vendorUUID', 'vendorModelUUID']);
    expect(olt.payload!(values, false)).toEqual(expected);
  });

  it('prefills only valid IPv4/IPv6 literals without DNS or address conversion', () => {
    for (const host of ['192.0.2.1', '2001:db8::1', '::1', '::ffff:192.0.2.1'])
      expect(ispManagementIp(host)).toBe(host);
    for (const host of [
      'router.example.com',
      'https://192.0.2.1',
      '192.0.2.1/24',
      '2001:db8::/64',
      '[::1]',
      'fe80::1%eth0',
      '999.0.0.1',
      '1::2::3',
      '',
      null,
    ])
      expect(ispManagementIp(host)).toBe('');
  });
});
