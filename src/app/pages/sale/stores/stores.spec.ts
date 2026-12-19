import { saleStoreProductsConfig, saleStoresConfig } from './stores';
import { validateSaleStoreTheme } from './sale-store-theme';

describe('sale stores App contract', () => {
  it('sends the store pData names and preserves null clearing', () => {
    const payload = saleStoresConfig.payload?.({
      name: 'Loja', accountUUID: 'account', siteUUID: '', priceListUUID: 'price', stockLocationUUID: 'stock', companyUUID: '',
      pixEnabled: true, pixDiscountPct: 5, boletoEnabled: false, boletoDueDays: 3, maxInstallments: 6,
      minInstallmentValue: 20, pixReservationMinutes: 30, freeShippingFrom: '', pickupEnabled: false,
      pickupInstructions: '', contactEmail: '', contactPhone: '', whatsapp: '', theme: null, terms: '', privacy: '', notes: '',
    }, false);
    expect(Object.keys(payload ?? {})).toEqual([
      'name', 'accountUUID', 'siteUUID', 'priceListUUID', 'stockLocationUUID', 'companyUUID', 'pixEnabled',
      'pixDiscountPct', 'boletoEnabled', 'boletoDueDays', 'maxInstallments', 'minInstallmentValue',
      'pixReservationMinutes', 'freeShippingFrom', 'pickupEnabled', 'pickupInstructions', 'contactEmail',
      'contactPhone', 'whatsapp', 'theme', 'terms', 'privacy', 'notes',
    ]);
    expect(payload?.['siteUUID']).toBeNull();
    expect(payload?.['freeShippingFrom']).toBeNull();
    expect(payload?.['revision']).toBeUndefined();

    const update = saleStoresConfig.payload?.({ name: 'Loja', accountUUID: 'account', stockLocationUUID: 'stock', revision: 12 }, true);
    expect(update?.['revision']).toBe(12);
  });

  it('declares the required tabs, product endpoint, and lifecycle routes', () => {
    expect(saleStoresConfig.relatedCollections?.[0].label).toBe('sale.stores.tabs.products');
    expect(saleStoreProductsConfig('store-uuid').endpoint).toBe('sale/stores/store-uuid/products');
    const actions = saleStoresConfig.rowActions?.map((action) => action.key);
    expect(actions).toEqual(['activate', 'pause', 'close']);
    const activate = saleStoresConfig.rowActions?.[0];
    expect(activate?.request?.endpoint({ StoreUUID: 'store-uuid' })).toBe('sale/stores/store-uuid/status');
    expect(activate?.request?.body?.({ Revision: 7 })).toEqual({ revision: 7, status: 'active' });
    expect(saleStoresConfig.fields.some((field) => field.key === 'terms')).toBeTrue();
    expect(saleStoresConfig.fields.some((field) => field.key === 'privacy')).toBeTrue();
    expect(saleStoresConfig.fields.find((field) => field.key === 'accountUUID')?.disabledWhen?.({ editing: true, values: {} } as never)).toBeTrue();
    expect(saleStoreProductsConfig('store-uuid').columns.map((column) => column.field)).toContain('Published');
    expect(saleStoreProductsConfig('store-uuid').columns.map((column) => column.field)).toEqual(jasmine.arrayContaining(['CoverObjectUUID', 'Price', 'Available', 'Featured']));
    expect(saleStoreProductsConfig('store-uuid').fields.find((field) => field.key === 'productUUID')?.remoteLookup?.endpoint).toBe('sale/products?status=1');
    expect(saleStoreProductsConfig('store-uuid').fields.find((field) => field.key === 'revision')?.hidden).toBeTrue();
    expect(saleStoreProductsConfig('store-uuid').bulkActions?.map((action) => action.key)).toEqual(['publishSelected', 'unpublishSelected']);
    const bulkPublish = saleStoreProductsConfig('store-uuid').bulkActions?.[0];
    expect(bulkPublish?.request?.body?.(['link-1', 'link-2'], [{ LinkUUID: 'link-1', ProductUUID: 'p-1' }, { LinkUUID: 'link-2', ProductUUID: 'p-2' }])).toEqual({ productUUIDs: ['p-1', 'p-2'], published: true });
    const publish = saleStoreProductsConfig('store-uuid').rowActions?.find((action) => action.key === 'publish');
    expect(publish?.request?.endpoint({ ProductUUID: 'product-uuid' })).toBe('sale/stores/store-uuid/products/publish');
    expect(publish?.request?.body?.({ ProductUUID: 'product-uuid' })).toEqual({ productUUIDs: ['product-uuid'], published: true });
    expect(saleStoresConfig.bulkDelete).toBeTrue();
    expect(saleStoresConfig.bulkDeleteEndpoint).toBe('sale/stores/bulk-delete');
    expect(saleStoresConfig.formNotice?.({ editing: true, values: { projectionDirty: 1 } })).toEqual(jasmine.objectContaining({ message: 'sale.stores.projection.updating' }));
    expect(saleStoresConfig.formNotice?.({ editing: true, values: { projectedAt: '2026-12-18T12:00:00Z' } })).toEqual(jasmine.objectContaining({ message: 'sale.stores.projection.updatedAt' }));
    expect(saleStoresConfig.fields.find((field) => field.key === 'siteUUID')?.remoteLookup?.parameters).toEqual({ accountUUID: 'accountUUID', accountKind: 'accountKind', customerUUID: 'customerUUID' });
    expect(saleStoreProductsConfig('store-uuid').bulkDeletePayload?.([{ LinkUUID: 'link-1', ProductUUID: 'product-1' }])).toEqual({ linkUUIDs: ['link-1'] });
    expect(saleStoresConfig.relatedCollections?.[0].updateEndpoint?.('store-uuid')).toBe('sale/stores/store-uuid/products');
    expect(saleStoresConfig.relatedCollections?.[0].bulkDeletePayload?.([{ LinkUUID: 'link-1', ProductUUID: 'product-1' }])).toEqual({ linkUUIDs: ['link-1'] });
    expect(saleStoreProductsConfig('store-uuid').fields.find((field) => field.key === 'productUUID')?.multiple).toBeTrue();
    expect(saleStoresConfig.initialValues['terms']).toBe('');
    expect(saleStoresConfig.initialValues['privacy']).toBe('');
    expect(saleStoresConfig.fields.find((field) => field.key === 'projectionDirty')?.source).toBe('ProjectionDirty');
    expect(saleStoresConfig.fields.find((field) => field.key === 'projectedAt')?.source).toBe('ProjectedAt');
  });

  it('validates version 1 themes and safe banner links', () => {
    const valid = { version: 1, announcement: 'Bem-vindo', banners: [{ title: 'Oferta', link: '/oferta' }] };
    expect(validateSaleStoreTheme(valid)).toEqual([]);
    expect(validateSaleStoreTheme({ ...valid, unknown: true })).toContain('sale.stores.theme.unknownKey');
    expect(validateSaleStoreTheme({ ...valid, banners: [{ title: 'Oferta', link: '//evil.example' }] })).toContain('sale.stores.theme.bannerLink');
    expect(validateSaleStoreTheme({ ...valid, announcement: 'x'.repeat(161) })).toContain('sale.stores.theme.announcement');
    expect(validateSaleStoreTheme({ ...valid, colors: { primary: '#fff', unknown: '#ffffff' } })).toEqual(jasmine.arrayContaining(['sale.stores.theme.unknownKey', 'sale.stores.theme.color']));
    expect(validateSaleStoreTheme({ ...valid, banners: [null] })).toContain('sale.stores.theme.banner');
    expect(validateSaleStoreTheme({ ...valid, showcase: { featured: 'yes' } })).toContain('sale.stores.theme.showcase');
    expect(validateSaleStoreTheme({ ...valid, announcement: 123 })).toContain('sale.stores.theme.announcement');
    expect(validateSaleStoreTheme({ ...valid, logoObjectUUID: 'not-a-uuid' })).toContain('sale.stores.theme.logo');
    expect(validateSaleStoreTheme({ ...valid, banners: Array.from({ length: 7 }, () => ({ title: 'Oferta' })) })).toContain('sale.stores.theme.banners');
    expect(validateSaleStoreTheme({ ...valid, banners: [{ title: '' }] })).toContain('sale.stores.theme.bannerTitle');
    expect(validateSaleStoreTheme({ ...valid, banners: [{ title: 'Oferta', imageObjectUUID: 'not-a-uuid' }] })).toContain('sale.stores.theme.bannerImage');
    expect(validateSaleStoreTheme({ ...valid, menuCategoryUUIDs: ['00000000-0000-1000-8000-000000000001', '00000000-0000-1000-8000-000000000001'] })).toContain('sale.stores.theme.categories');
  });

  it('keeps the complete appearance and payment contract in the form', () => {
    const keys = saleStoresConfig.fields.map((field) => field.key);
    expect(keys).toEqual(jasmine.arrayContaining(['themeLogoObjectUUID', 'themePrimary', 'themeSecondary', 'themeAccent', 'themeAnnouncement', 'themeBanners', 'themeMenuCategoryUUIDs', 'themeShowcaseFeatured', 'terms', 'privacy', 'pixEnabled', 'boletoEnabled', 'pickupEnabled']));
    expect(saleStoresConfig.fields.filter((field) => field.type === 'textarea').every((field) => field.span === 4)).toBeTrue();
    for (const key of ['accountUUID', 'siteUUID', 'priceListUUID', 'stockLocationUUID', 'companyUUID']) {
      expect(saleStoresConfig.fields.find((field) => field.key === key)?.quickCreate).toBeTruthy();
    }
    expect(saleStoresConfig.fields.filter((field) => ['themePrimary', 'themeSecondary', 'themeAccent'].includes(field.key)).every((field) => field.type === 'color')).toBeTrue();
    expect(saleStoresConfig.fields.find((field) => field.key === 'accountUUID')?.remoteLookup?.fill).toEqual({ accountKind: 'CmaKind', customerUUID: 'CustomerUUID' });
    expect(saleStoresConfig.fields.find((field) => field.key === 'siteUUID')?.remoteLookup?.optionalParameters).toBeFalse();
    expect(saleStoresConfig.fields.find((field) => field.key === 'siteUUID')?.remoteLookup?.parameters).toEqual({ accountUUID: 'accountUUID', accountKind: 'accountKind', customerUUID: 'customerUUID' });
  });

  it('publishes multiple products in one request and enforces the contract limit', () => {
    const payload = saleStoreProductsConfig('store-uuid').payload?.({ productUUID: ['p-1', 'p-2'] }, false);
    expect(payload).toEqual({ productUUIDs: ['p-1', 'p-2'], published: true });
    expect(() => saleStoreProductsConfig('store-uuid').payload?.({ productUUID: Array.from({ length: 501 }, (_, i) => `p-${i}`) }, false)).toThrowError('sale.stores.products.maxSelected');
    expect(saleStoreProductsConfig('store-uuid').payload?.({ revision: 4, slug: 'item', published: true, featured: false, sortOrder: 2, compareAtPrice: '', seoTitle: '', seoDescription: '' }, true)).toEqual({ revision: 4, slug: 'item', published: true, featured: false, sortOrder: 2, compareAtPrice: null, seoTitle: null, seoDescription: null });
  });
});
