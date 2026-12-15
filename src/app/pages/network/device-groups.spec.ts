import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../services/api.service';
import { SnackbarService } from '../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../shared/crud/configurable-crud/configurable-crud-testing';
import { networkDeviceGroupErrorKey } from '../../shared/network/network-device-group-error';
import {
  NetworkDeviceGroupsPage,
  deviceGroupConfig,
  deviceInGroupBoundary,
  groupBoundaryLabel,
  memberDeviceLookupEndpoint,
} from './device-groups/device-groups';

const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const GROUP = '33333333-3333-4333-8333-333333333333';
const DEVICE = '44444444-4444-4444-8444-444444444444';

const allow = () => true;
const deny = () => false;

describe('network device groups config', () => {
  it('uses the tenant and platform endpoints and the device permissions', () => {
    const tenant = deviceGroupConfig(false, allow);
    expect(tenant.endpoint).toBe('network/device-groups');
    expect(tenant.uuidField).toBe('NdgUUID');
    expect(tenant.columns.map((column) => column.id)).toEqual([
      'name',
      'customer',
      'members',
      'description',
    ]);

    const platform = deviceGroupConfig(true, allow);
    expect(platform.endpoint).toBe('system/network/device-groups');
    expect(platform.columns.map((column) => column.id)).not.toContain('customer');
    expect(platform.fields.find((field) => field.key === 'customerUUID')?.hidden).toBeTrue();

    const readOnly = deviceGroupConfig(false, deny);
    expect(readOnly.canCreate).toBeFalse();
    expect(readOnly.canEdit).toBeFalse();
    expect(readOnly.canDelete).toBeFalse();

    const writer = deviceGroupConfig(
      false,
      (permission) => permission === 'tenant.network.devices.write',
    );
    expect(writer.canCreate).toBeTrue();
    expect(writer.canDelete).toBeFalse();
  });

  it('sends the customer only on create and keeps it disabled on edit', () => {
    const config = deviceGroupConfig(false, allow);
    const values = {
      name: ' Core ',
      description: '',
      customerUUID: CUSTOMER,
      revision: 3,
    };
    expect(config.payload!(values, false)).toEqual({
      name: 'Core',
      description: null,
      customerUUID: CUSTOMER,
    });
    expect(config.payload!(values, true)).toEqual({
      revision: 3,
      name: 'Core',
      description: null,
    });
    expect(deviceGroupConfig(true, allow).payload!(values, false)).toEqual({
      name: 'Core',
      description: null,
    });

    const customer = config.fields.find((field) => field.key === 'customerUUID')!;
    expect(customer.disabledWhen!({ editing: true, values })).toBeTrue();
    expect(customer.disabledWhen!({ editing: false, values })).toBeFalse();
    expect(customer.source).toBe('RegCustomerRcuUUID');
    expect(customer.quickCreate).toBeUndefined();
  });

  it('shows the customer or the own infrastructure and the member count', () => {
    const t = (key: string) => (key === 'network.deviceGroup.ownInfrastructure' ? 'Own' : key);
    expect(groupBoundaryLabel({ RegCustomerRcuUUID: CUSTOMER, CustomerName: 'ACME' }, t)).toBe(
      'ACME',
    );
    expect(groupBoundaryLabel({ RegCustomerRcuUUID: null, CustomerName: null }, t)).toBe('Own');
    const members = deviceGroupConfig(false, allow).columns.find((c) => c.id === 'members');
    expect(members?.field).toBe('MemberCount');
  });

  it('manages members as a related collection by device UUID with the write rights', () => {
    const collection = deviceGroupConfig(false, allow).relatedCollections![0];
    expect(collection.endpoint(GROUP)).toBe(`network/device-groups/${GROUP}/members`);
    expect(collection.deleteEndpoint(GROUP, { NdmUUID: 'x', NetworkDeviceNwdUUID: DEVICE })).toBe(
      `network/device-groups/${GROUP}/members/${DEVICE}`,
    );
    expect(collection.updateEndpoint).toBeUndefined();
    const members = collection.config!(GROUP);
    expect(members.endpoint).toBe(`network/device-groups/${GROUP}/members`);
    expect(members.canCreate).toBeTrue();
    expect(members.canDelete).toBeTrue();
    expect(members.canEdit).toBeFalse();
    expect(members.payload!({ deviceUUID: DEVICE }, false)).toEqual({ deviceUUID: DEVICE });
    // The add button of the fixed-width list toolbar takes the short label; the dialog the full one.
    expect(members.createLabel).toBe('network.deviceGroup.addMemberButtonShort');
    expect(members.createTitle).toBe('network.deviceGroup.addMember');
    expect(members.fields[0].remoteLookup?.endpoint).toBe('network/devices?status=1');
    // Members never show an address or a credential.
    const fields = members.columns.map((column) => column.field ?? '');
    expect(fields.some((field) => /host|address|credential|password/i.test(field))).toBeFalse();

    const readOnly = deviceGroupConfig(
      false,
      (permission) => permission === 'tenant.network.devices.read',
    ).relatedCollections![0].config!(GROUP);
    expect(readOnly.canCreate).toBeFalse();
    expect(readOnly.canDelete).toBeFalse();

    const platform = deviceGroupConfig(true, allow).relatedCollections![0];
    expect(platform.endpoint(GROUP)).toBe(`system/network/device-groups/${GROUP}/members`);
    expect(platform.config!(GROUP).fields[0].remoteLookup?.endpoint).toBe(
      'system/network/devices?status=1',
    );
  });

  it('asks the API for the customer devices of a customer group only', () => {
    expect(memberDeviceLookupEndpoint('network', { RegCustomerRcuUUID: CUSTOMER })).toBe(
      `network/devices?status=1&customerUUID=${CUSTOMER}`,
    );
    expect(memberDeviceLookupEndpoint('network', { RegCustomerRcuUUID: null })).toBe(
      'network/devices?status=1',
    );
    expect(memberDeviceLookupEndpoint('network', null)).toBe('network/devices?status=1');
    const config = deviceGroupConfig(false, allow, () => ({
      NdgUUID: GROUP,
      RegCustomerRcuUUID: CUSTOMER,
    }));
    expect(config.relatedCollections![0].config!(GROUP).fields[0].remoteLookup?.endpoint).toBe(
      `network/devices?status=1&customerUUID=${CUSTOMER}`,
    );
  });

  it('offers only devices of the group boundary', () => {
    const customerGroup = { RegCustomerRcuUUID: CUSTOMER };
    const ownGroup = { RegCustomerRcuUUID: null };
    const customerDevice = { SiteKind: 'customer', RegCustomerRcuUUID: CUSTOMER.toUpperCase() };
    const otherCustomerDevice = { SiteKind: 'customer', RegCustomerRcuUUID: OTHER };
    const ownDevice = { SiteKind: 'pop', RegCustomerRcuUUID: null };
    const noSiteDevice = { SiteKind: null, RegCustomerRcuUUID: null };

    expect(deviceInGroupBoundary(customerGroup, customerDevice)).toBeTrue();
    expect(deviceInGroupBoundary(customerGroup, otherCustomerDevice)).toBeFalse();
    expect(deviceInGroupBoundary(customerGroup, ownDevice)).toBeFalse();
    expect(deviceInGroupBoundary(ownGroup, ownDevice)).toBeTrue();
    expect(deviceInGroupBoundary(ownGroup, noSiteDevice)).toBeTrue();
    expect(deviceInGroupBoundary(ownGroup, customerDevice)).toBeFalse();
    expect(deviceInGroupBoundary(null, customerDevice)).toBeTrue();

    let current: Record<string, unknown> | null = customerGroup;
    const accept = deviceGroupConfig(false, allow, () => current).relatedCollections![0].config!(
      GROUP,
    ).fields[0].remoteLookup!.accept!;
    expect(accept(customerDevice)).toBeTrue();
    current = ownGroup;
    expect(accept(customerDevice)).toBeFalse();
  });

  it('translates the device group error codes', () => {
    const failure = (code: string) => ({ error: { code } });
    expect(networkDeviceGroupErrorKey(failure('NETWORK_DEVICE_GROUP_BOUNDARY'))).toBe(
      'network.deviceGroup.error.boundary',
    );
    expect(networkDeviceGroupErrorKey(failure('NETWORK_DEVICE_GROUP_BOUNDARY_IMMUTABLE'))).toBe(
      'network.deviceGroup.error.boundaryImmutable',
    );
    expect(networkDeviceGroupErrorKey(failure('NETWORK_DEVICE_GROUP_IN_USE'))).toBe(
      'network.deviceGroup.error.inUse',
    );
    expect(networkDeviceGroupErrorKey(failure('OTHER'))).toBeNull();
    expect(networkDeviceGroupErrorKey(null)).toBeNull();
  });
});

describe('NetworkDeviceGroupsPage', () => {
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: NetworkDeviceGroupsPage, api, snackbar: snack }),
    ).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  it('lists the tenant groups', async () => {
    const fixture = TestBed.createComponent(NetworkDeviceGroupsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.get.calls.allArgs().some(([url]) => String(url).startsWith('network/device-groups')))
      .withContext(JSON.stringify(api.get.calls.allArgs()))
      .toBeTrue();
  });
});
