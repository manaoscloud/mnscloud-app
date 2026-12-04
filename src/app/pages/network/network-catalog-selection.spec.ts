import {
  deviceCatalogPayload,
  deviceModelLabel,
  deviceVendorLabel,
} from './network-catalog-selection';
import { networkCatalogPermissionAliases } from '../../core/guards/network-catalog-permissions';

describe('Network catalog selection compatibility', () => {
  it('preserves an unrendered global pair while a tenant edits metadata', () => {
    expect(
      deviceCatalogPayload({ vendorUUID: '', vendorModelUUID: '' }, false, {
        IspCatalogVendorIcvUUID: 'global-vendor',
        IspCatalogModelIcmUUID: 'global-model',
      }),
    ).toEqual({});
  });

  it('preserves unchanged inactive references', () => {
    expect(
      deviceCatalogPayload({ vendorUUID: 'vendor', vendorModelUUID: 'model' }, false, {
        IspVendorIveUUID: 'vendor',
        IspVendorModelIvmUUID: 'model',
        IveStatus: 0,
      }),
    ).toEqual({});
  });

  it('sends the new tenant pair and explicit nulls for the global pair', () => {
    expect(
      deviceCatalogPayload(
        { vendorUUID: 'vendor', vendorModelUUID: 'model', vendorType: 'adapter' },
        false,
        null,
      ),
    ).toEqual({
      vendorUUID: 'vendor',
      vendorModelUUID: 'model',
      catalogVendorUUID: null,
      catalogModelUUID: null,
    });
  });

  it('clears the tenant pair when selecting platform models', () => {
    expect(
      deviceCatalogPayload({ catalogVendorUUID: 'vendor', catalogModelUUID: 'model' }, true, null),
    ).toEqual({
      vendorUUID: null,
      vendorModelUUID: null,
      catalogVendorUUID: 'vendor',
      catalogModelUUID: 'model',
    });
  });

  it('distinguishes clearing from preserving a selection', () => {
    expect(
      deviceCatalogPayload({ vendorUUID: '', vendorModelUUID: '' }, false, {
        IspVendorIveUUID: 'vendor',
      }),
    ).toEqual({
      vendorUUID: null,
      vendorModelUUID: null,
      catalogVendorUUID: null,
      catalogModelUUID: null,
    });
    expect(deviceCatalogPayload({}, false, null)).toEqual({});
  });

  it('renders manufacturer and model independently from the legacy adapter', () => {
    expect(deviceVendorLabel({ IveName: 'Manufacturer', NwdVendorType: 'adapter' })).toBe(
      'Manufacturer',
    );
    expect(deviceModelLabel({ IcmName: 'Catalog model', NwdModel: 'Legacy model' })).toBe(
      'Catalog model',
    );
    expect(deviceModelLabel({ NwdModel: 'Legacy model' })).toBe('Legacy model');
  });

  it('accepts only the documented permission aliases', () => {
    expect(networkCatalogPermissionAliases('tenant.network.vendors.write')).toEqual([
      'tenant.isp.vendors.write',
      'platform.master.access',
    ]);
    expect(networkCatalogPermissionAliases('tenant.network.devices.write')).toEqual([]);
    expect(networkCatalogPermissionAliases('platform.network.manage')).toEqual([
      'platform.isp.manage',
      'platform.master.access',
    ]);
  });
});

describe('Unified tenant device catalog', () => {
  it('saves a system choice using only the catalog pair', () => {
    expect(
      deviceCatalogPayload(
        { equipmentVendor: 'system:v', equipmentModel: 'system:m' },
        false,
        null,
      ),
    ).toEqual({
      catalogVendorUUID: 'v',
      catalogModelUUID: 'm',
      vendorUUID: null,
      vendorModelUUID: null,
    });
  });

  it('preserves an unchanged hidden system link and explicitly clears it on removal', () => {
    const original = { IspCatalogVendorIcvUUID: 'v', IspCatalogModelIcmUUID: 'm' };
    expect(
      deviceCatalogPayload(
        { equipmentVendor: 'system:v', equipmentModel: 'system:m' },
        false,
        original,
      ),
    ).toEqual({});
    expect(
      deviceCatalogPayload({ equipmentVendor: '', equipmentModel: '' }, false, original),
    ).toEqual({
      catalogVendorUUID: null,
      catalogModelUUID: null,
      vendorUUID: null,
      vendorModelUUID: null,
    });
  });
});
