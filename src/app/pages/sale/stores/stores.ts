import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { validateSaleStoreTheme } from './sale-store-theme';

const STORE_STATUSES = [
  { value: 'draft', label: 'sale.stores.status.draft' },
  { value: 'active', label: 'sale.stores.status.active' },
  { value: 'paused', label: 'sale.stores.status.paused' },
  { value: 'closed', label: 'sale.stores.status.closed' },
];
const BOOLEAN_OPTIONS = [
  { value: true, label: 'sale.stores.yes' },
  { value: false, label: 'sale.stores.no' },
];

const productCollection = (storeUUID: string) => defineCrud({
  endpoint: `sale/stores/${storeUUID}/products`,
  createEndpoint: `sale/stores/${storeUUID}/products/publish`,
  updateEndpoint: (row) => `sale/stores/${storeUUID}/products/${row['LinkUUID']}`,
  uuidField: 'LinkUUID',
  pageTitle: 'sale.stores.products.title',
  pageDescription: 'sale.stores.products.description',
  createTitle: 'sale.stores.products.add',
  editTitle: 'sale.stores.products.edit',
  bulkDelete: true,
  bulkDeleteEndpoint: `sale/stores/${storeUUID}/products/bulk-delete`,
  bulkDeletePayload: (rows) => ({ linkUUIDs: rows.map((row) => row['LinkUUID']) }),
  serverSidePagination: true,
  statusFilter: false,
  columns: [
    { id: 'cover', label: 'sale.stores.products.cover', field: 'CoverObjectUUID', kind: 'identity' },
    { id: 'product', label: 'sale.stores.products.product', field: 'ProductName', uuidField: 'LinkUUID', kind: 'identity' },
    { id: 'category', label: 'sale.stores.products.category', field: 'CategoryName' },
    { id: 'price', label: 'sale.stores.products.price', field: 'Price', kind: 'currency' },
    { id: 'available', label: 'sale.stores.products.available', field: 'Available', kind: 'number' },
    { id: 'published', label: 'sale.stores.products.published', field: 'Published', kind: 'status' },
    { id: 'featured', label: 'sale.stores.products.featured', field: 'Featured', kind: 'boolean' },
  ],
  fields: [
    { key: 'revision', source: 'Revision', label: 'documents.revision', type: 'number', hidden: true },
    { key: 'productUUID', source: 'SaleProductSprUUID', label: 'sale.stores.products.product', type: 'search-select', multiple: true, required: true, hiddenWhen: ({ editing }) => editing, remoteLookup: { endpoint: 'sale/products?status=1', uuidField: 'SprUUID', labelField: 'SprName' }, quickCreate: quickCreateFor('SaleProductSprUUID'), span: 1 },
    { key: 'slug', source: 'Slug', label: 'sale.stores.products.slug', required: true, span: 1 },
    { key: 'published', source: 'Published', label: 'sale.stores.products.published', type: 'select', options: BOOLEAN_OPTIONS, span: 1 },
    { key: 'featured', source: 'Featured', label: 'sale.stores.products.featured', type: 'select', options: BOOLEAN_OPTIONS, span: 1 },
    { key: 'sortOrder', source: 'SortOrder', label: 'sale.stores.products.sortOrder', type: 'number', span: 1 },
    { key: 'compareAtPrice', source: 'CompareAtPrice', label: 'sale.stores.products.compareAtPrice', type: 'currency', span: 1 },
    { key: 'seoTitle', source: 'SeoTitle', label: 'sale.stores.products.seoTitle', span: 1 },
    { key: 'seoDescription', source: 'SeoDescription', label: 'sale.stores.products.seoDescription', type: 'textarea', span: 4 },
  ],
  rowActions: [
    { key: 'publish', label: 'sale.stores.products.publish', icon: 'publish', visible: (item) => !item['Published'], request: { method: 'post', endpoint: () => `sale/stores/${storeUUID}/products/publish`, body: (item) => ({ productUUIDs: [item['ProductUUID']], published: true }), successMessage: 'sale.stores.saved' } },
    { key: 'unpublish', label: 'sale.stores.products.unpublish', icon: 'unpublished', visible: (item) => Boolean(item['Published']), request: { method: 'post', endpoint: () => `sale/stores/${storeUUID}/products/publish`, body: (item) => ({ productUUIDs: [item['ProductUUID']], published: false }), successMessage: 'sale.stores.saved' } },
  ],
  bulkActions: [
    {
      key: 'publishSelected', label: 'sale.stores.products.publish', icon: 'publish', max: 500,
      request: { method: 'post', endpoint: () => `sale/stores/${storeUUID}/products/publish`, body: (_ids, rows) => ({ productUUIDs: rows.map((row) => row['ProductUUID']), published: true }) },
      run: () => true,
    },
    {
      key: 'unpublishSelected', label: 'sale.stores.products.unpublish', icon: 'unpublished', max: 500,
      request: { method: 'post', endpoint: () => `sale/stores/${storeUUID}/products/publish`, body: (_ids, rows) => ({ productUUIDs: rows.map((row) => row['ProductUUID']), published: false }) },
      run: () => true,
    },
  ],
  payload: (values, editing) => {
    const productUUIDs = Array.isArray(values['productUUID']) ? values['productUUID'] : values['productUUID'] ? [values['productUUID']] : [];
    if (productUUIDs.length > 500) throw new Error('sale.stores.products.maxSelected');
    if (productUUIDs.length) return { productUUIDs, published: true };
    return {
      ...(editing ? { revision: values['revision'] } : {}),
      slug: values['slug'], published: Boolean(values['published']), featured: Boolean(values['featured']),
      sortOrder: Number(values['sortOrder'] ?? 0),
      compareAtPrice: values['compareAtPrice'] === '' ? null : Number(values['compareAtPrice']),
      seoTitle: values['seoTitle'] || null, seoDescription: values['seoDescription'] || null,
    };
  },
});

const config = defineCrud({
  endpoint: 'sale/stores',
  uuidField: 'StoreUUID',
  pageTitle: 'sale.stores.title',
  pageDescription: 'sale.stores.description',
  createTitle: 'sale.stores.new',
  editTitle: 'sale.stores.edit',
  deleteMessage: 'sale.stores.deleteMessage',
  bulkDelete: true,
  bulkDeleteEndpoint: 'sale/stores/bulk-delete',
  bulkDeletePayload: (rows) => ({ storeUUIDs: rows.map((row) => row['StoreUUID']) }),
  serverSidePagination: true,
  statusMode: 'string',
  statusOptions: STORE_STATUSES,
  activeStatusValues: ['active', 'paused'],
  initialValuesFactory: () => ({ name: '', accountUUID: '', accountKind: '', customerUUID: '', siteUUID: '', priceListUUID: '', stockLocationUUID: '', companyUUID: '', revision: null, projectionDirty: 1, projectedAt: null, pixEnabled: true, pixDiscountPct: 0, boletoEnabled: true, boletoDueDays: 3, maxInstallments: 1, minInstallmentValue: 0, pixReservationMinutes: 30, freeShippingFrom: null, pickupEnabled: false, pickupInstructions: '', contactEmail: '', contactPhone: '', whatsapp: '', theme: { version: 1 }, themeLogoObjectUUID: '', themePrimary: '#1A73E8', themeSecondary: '#FFFFFF', themeAccent: '#FFB300', themeAnnouncement: '', themeBanners: [], themeMenuCategoryUUIDs: [], themeShowcaseFeatured: false, themeShowcaseBestSellers: false, themeShowcaseNewest: false, terms: '', privacy: '', notes: '' }),
  initialValues: { name: '', accountUUID: '', accountKind: '', customerUUID: '', siteUUID: '', priceListUUID: '', stockLocationUUID: '', companyUUID: '', revision: null, projectionDirty: 1, projectedAt: null, pixEnabled: true, pixDiscountPct: 0, boletoEnabled: true, boletoDueDays: 3, maxInstallments: 1, minInstallmentValue: 0, pixReservationMinutes: 30, freeShippingFrom: null, pickupEnabled: false, pickupInstructions: '', contactEmail: '', contactPhone: '', whatsapp: '', theme: { version: 1 }, themeLogoObjectUUID: '', themePrimary: '#1A73E8', themeSecondary: '#FFFFFF', themeAccent: '#FFB300', themeAnnouncement: '', themeBanners: [], themeMenuCategoryUUIDs: [], themeShowcaseFeatured: false, themeShowcaseBestSellers: false, themeShowcaseNewest: false, terms: '', privacy: '', notes: '' },
  listFilters: [{ key: 'status', label: 'sale.stores.status.label', type: 'select', options: STORE_STATUSES, emptyLabel: 'sale.stores.all' }],
  columns: [
    { id: 'name', label: 'sale.stores.fields.name', field: 'Name', uuidField: 'StoreUUID', kind: 'identity' },
    { id: 'account', label: 'sale.stores.fields.account', field: 'AccountName', kind: 'related' },
    { id: 'site', label: 'sale.stores.fields.site', field: 'SiteName', kind: 'related' },
    { id: 'status', label: 'sale.stores.fields.status', field: 'Status', kind: 'status', options: STORE_STATUSES },
    { id: 'published', label: 'sale.stores.fields.published', field: 'PublishedCount', kind: 'number' },
    { id: 'updated', label: 'sale.stores.fields.updated', field: 'DateUpdated', kind: 'datetime' },
  ],
  fields: [
    { key: 'name', source: 'Name', label: 'sale.stores.fields.name', required: true, span: 1 },
    { key: 'accountUUID', source: 'CommerceAccountCmaUUID', label: 'sale.stores.fields.account', type: 'search-select', required: true, disabledWhen: ({ editing }) => editing, remoteLookup: { endpoint: 'sale/accounts', uuidField: 'AccountUUID', labelField: 'Name', fill: { accountKind: 'CmaKind', customerUUID: 'CustomerUUID' }, fillReplacesCreateDefault: true }, quickCreate: quickCreateFor('CommerceAccountCmaUUID'), span: 1 },
    { key: 'siteUUID', source: 'WebsiteSiteWstUUID', label: 'sale.stores.fields.site', type: 'search-select', remoteLookup: { endpoint: 'website/sites', uuidField: 'SiteUUID', labelField: 'Name', parameters: { accountUUID: 'accountUUID', accountKind: 'accountKind', customerUUID: 'customerUUID' }, optionalParameters: false }, quickCreate: quickCreateFor('WebsiteSiteWstUUID'), span: 1 },
    { key: 'revision', source: 'Revision', label: 'documents.revision', type: 'number', hidden: true },
    { key: 'projectionDirty', source: 'ProjectionDirty', label: 'documents.revision', type: 'number', hidden: true },
    { key: 'projectedAt', source: 'ProjectedAt', label: 'sale.stores.projection.updatedAt', type: 'datetime', hidden: true },
    { key: 'status', source: 'Status', label: 'sale.stores.fields.status', type: 'status', disabledWhen: () => true, span: 1 },
    { key: 'priceListUUID', source: 'SalePriceListSplUUID', label: 'sale.stores.fields.priceList', type: 'search-select', remoteLookup: { endpoint: 'sale/price-lists', uuidField: 'PriceListUUID', labelField: 'Name' }, quickCreate: quickCreateFor('SalePriceListSplUUID'), span: 1 },
    { key: 'stockLocationUUID', source: 'StockLocationStlUUID', label: 'sale.stores.fields.stockLocation', type: 'search-select', required: true, remoteLookup: { endpoint: 'stock/locations', uuidField: 'StockLocationUUID', labelField: 'Name' }, quickCreate: quickCreateFor('StockLocationStlUUID'), span: 1 },
    { key: 'companyUUID', source: 'RegCompanyRcoUUID', label: 'sale.stores.fields.company', type: 'search-select', remoteLookup: { endpoint: 'registry/companies', uuidField: 'CompanyUUID', labelField: 'Name' }, quickCreate: quickCreateFor('RegCompanyRcoUUID'), span: 1 },
    { key: 'pixEnabled', label: 'sale.stores.payment.pixEnabled', type: 'select', options: BOOLEAN_OPTIONS, tab: 'financial', span: 1 },
    { key: 'pixDiscountPct', label: 'sale.stores.payment.pixDiscountPct', type: 'number', tab: 'financial', span: 1 },
    { key: 'boletoEnabled', label: 'sale.stores.payment.boletoEnabled', type: 'select', options: BOOLEAN_OPTIONS, tab: 'financial', span: 1 },
    { key: 'boletoDueDays', label: 'sale.stores.payment.boletoDueDays', type: 'number', tab: 'financial', span: 1 },
    { key: 'maxInstallments', label: 'sale.stores.payment.maxInstallments', type: 'number', tab: 'financial', span: 1 },
    { key: 'minInstallmentValue', label: 'sale.stores.payment.minInstallmentValue', type: 'currency', tab: 'financial', span: 1 },
    { key: 'pixReservationMinutes', label: 'sale.stores.payment.pixReservationMinutes', type: 'number', tab: 'financial', span: 1 },
    { key: 'freeShippingFrom', label: 'sale.stores.delivery.freeShippingFrom', type: 'currency', tab: 'public', span: 1 },
    { key: 'pickupEnabled', label: 'sale.stores.delivery.pickupEnabled', type: 'select', options: BOOLEAN_OPTIONS, tab: 'public', span: 1 },
    { key: 'pickupInstructions', label: 'sale.stores.delivery.pickupInstructions', type: 'textarea', tab: 'public', span: 4 },
    { key: 'contactEmail', label: 'sale.stores.contact.email', type: 'email', tab: 'contacts', span: 1 },
    { key: 'contactPhone', label: 'sale.stores.contact.phone', type: 'phone', tab: 'contacts', span: 1 },
    { key: 'whatsapp', label: 'sale.stores.contact.whatsapp', type: 'phone', tab: 'contacts', span: 1 },
    { key: 'terms', label: 'sale.stores.legal.terms', type: 'textarea', tab: 'public', span: 4 },
    { key: 'privacy', label: 'sale.stores.legal.privacy', type: 'textarea', tab: 'public', span: 4 },
    { key: 'themeLogoObjectUUID', source: 'Theme', fromRecord: (theme) => themeValue(theme, ['logoObjectUUID']), label: 'sale.stores.appearance.logo', tab: 'public', span: 1 },
    { key: 'themePrimary', source: 'Theme', fromRecord: (theme) => themeValue(theme, ['colors', 'primary']), label: 'sale.stores.appearance.primary', type: 'color', tab: 'public', span: 1 },
    { key: 'themeSecondary', source: 'Theme', fromRecord: (theme) => themeValue(theme, ['colors', 'secondary']), label: 'sale.stores.appearance.secondary', type: 'color', tab: 'public', span: 1 },
    { key: 'themeAccent', source: 'Theme', fromRecord: (theme) => themeValue(theme, ['colors', 'accent']), label: 'sale.stores.appearance.accent', type: 'color', tab: 'public', span: 1 },
    { key: 'themeAnnouncement', source: 'Theme', fromRecord: (theme) => themeValue(theme, ['announcement']), label: 'sale.stores.appearance.announcement', tab: 'public', span: 1 },
    { key: 'themeBanners', source: 'Theme', fromRecord: (theme) => JSON.stringify(themeValue(theme, ['banners']) ?? []), label: 'sale.stores.appearance.banners', type: 'textarea', tab: 'public', span: 4, help: 'sale.stores.appearance.bannersHelp' },
    { key: 'themeMenuCategoryUUIDs', label: 'sale.stores.appearance.categories', type: 'multi-select', tab: 'public', multiple: true, remoteLookup: { endpoint: 'sale/categories', uuidField: 'ScaUUID', labelField: 'ScaName' }, quickCreate: quickCreateFor('SaleCategoryScaUUID'), span: 1 },
    { key: 'themeShowcaseFeatured', label: 'sale.stores.appearance.featured', type: 'select', options: BOOLEAN_OPTIONS, tab: 'public', span: 1 },
    { key: 'themeShowcaseBestSellers', label: 'sale.stores.appearance.bestSellers', type: 'select', options: BOOLEAN_OPTIONS, tab: 'public', span: 1 },
    { key: 'themeShowcaseNewest', label: 'sale.stores.appearance.newest', type: 'select', options: BOOLEAN_OPTIONS, tab: 'public', span: 1 },
    { key: 'notes', label: 'sale.stores.fields.notes', type: 'textarea', tab: 'notes', span: 4 },
  ],
  tabLabels: { financial: 'sale.stores.tabs.payment', public: 'sale.stores.tabs.appearance', contacts: 'sale.stores.tabs.contact', notes: 'sale.stores.tabs.notes' },
  relatedCollections: [{
    key: 'products',
    label: 'sale.stores.tabs.products',
    emptyLabel: 'sale.stores.products.empty',
    endpoint: (uuid) => `sale/stores/${uuid}/products`,
    deleteEndpoint: (uuid, row) => `sale/stores/${uuid}/products/${row['LinkUUID']}`,
    updateEndpoint: (uuid) => `sale/stores/${uuid}/products`,
    bulkDelete: true,
    bulkDeleteEndpoint: (uuid) => `sale/stores/${uuid}/products/bulk-delete`,
    bulkDeletePayload: (rows) => ({ linkUUIDs: rows.map((row) => row['LinkUUID']) }),
    uuidField: 'LinkUUID',
    initialValues: {},
    fields: productCollection('').fields,
    columns: [
      { id: 'cover', label: 'sale.stores.products.cover', field: 'CoverObjectUUID', kind: 'identity' },
      { id: 'product', label: 'sale.stores.products.product', field: 'ProductName', kind: 'identity' },
      { id: 'category', label: 'sale.stores.products.category', field: 'CategoryName' },
      { id: 'price', label: 'sale.stores.products.price', field: 'Price', kind: 'number' },
      { id: 'available', label: 'sale.stores.products.available', field: 'Available', kind: 'number' },
      { id: 'published', label: 'sale.stores.products.published', field: 'Published', kind: 'status' },
      { id: 'featured', label: 'sale.stores.products.featured', field: 'Featured', kind: 'status' },
    ],
    config: productCollection,
  }],
  rowActions: [
    { key: 'activate', label: 'sale.stores.actions.activate', icon: 'play_arrow', visible: (row) => row['Status'] === 'draft' || row['Status'] === 'paused', request: { method: 'put', endpoint: (row) => `sale/stores/${row['StoreUUID']}/status`, body: (row) => ({ revision: row['Revision'], status: 'active' }), successMessage: 'sale.stores.saved' } },
    { key: 'pause', label: 'sale.stores.actions.pause', icon: 'pause', visible: (row) => row['Status'] === 'active', request: { method: 'put', endpoint: (row) => `sale/stores/${row['StoreUUID']}/status`, body: (row) => ({ revision: row['Revision'], status: 'paused' }), successMessage: 'sale.stores.saved' } },
    { key: 'close', label: 'sale.stores.actions.close', icon: 'block', visible: (row) => row['Status'] !== 'closed', request: { method: 'put', endpoint: (row) => `sale/stores/${row['StoreUUID']}/status`, body: (row) => ({ revision: row['Revision'], status: 'closed' }), successMessage: 'sale.stores.saved', confirm: { title: 'sale.stores.actions.close', message: 'sale.stores.actions.closeConfirm', confirmLabel: 'sale.stores.actions.close' } } },
  ],
  canDeleteRow: (row) => row['Status'] !== 'active',
  formNotice: (context) => context?.values['projectionDirty'] ? { tone: 'warning', icon: 'sync', message: 'sale.stores.projection.updating' } : context?.values['projectedAt'] ? { tone: 'info', icon: 'schedule', message: 'sale.stores.projection.updatedAt' } : null,
  fieldChange: (key, value, current) => key === 'accountUUID' ? { ...current, accountKind: '', customerUUID: '', siteUUID: '' } : current,
  editRevisionField: 'revision',
  payload: (values, editing) => ({ ...(editing ? { revision: values['revision'] } : {}), name: values['name'], accountUUID: values['accountUUID'], siteUUID: values['siteUUID'] || null, priceListUUID: values['priceListUUID'] || null, stockLocationUUID: values['stockLocationUUID'], companyUUID: values['companyUUID'] || null, pixEnabled: Boolean(values['pixEnabled']), pixDiscountPct: Number(values['pixDiscountPct'] ?? 0), boletoEnabled: Boolean(values['boletoEnabled']), boletoDueDays: Number(values['boletoDueDays'] ?? 3), maxInstallments: Number(values['maxInstallments'] ?? 1), minInstallmentValue: Number(values['minInstallmentValue'] ?? 0), pixReservationMinutes: Number(values['pixReservationMinutes'] ?? 30), freeShippingFrom: values['freeShippingFrom'] === '' ? null : values['freeShippingFrom'], pickupEnabled: Boolean(values['pickupEnabled']), pickupInstructions: values['pickupInstructions'] || null, contactEmail: values['contactEmail'] || null, contactPhone: values['contactPhone'] || null, whatsapp: values['whatsapp'] || null, theme: buildTheme(values), terms: values['terms'] || null, privacy: values['privacy'] || null, notes: values['notes'] || null }),
});

function parseTheme(value: unknown): unknown {
  if (typeof value !== 'string') return value ?? null;
  try {
    const parsed = JSON.parse(value);
    const errors = validateSaleStoreTheme(parsed);
    if (errors.length) throw new Error(errors[0]);
    return parsed;
  } catch (error) {
    throw error instanceof Error ? error : new Error('sale.stores.theme.invalid');
  }
}

function buildTheme(values: ConfigurableCrudRecord): unknown {
  const rawBanners = values['themeBanners'];
  let banners: unknown = rawBanners;
  if (typeof rawBanners === 'string') {
    try { banners = JSON.parse(rawBanners); } catch { throw new Error('sale.stores.theme.banners'); }
  }
  if (banners !== undefined && banners !== null && !Array.isArray(banners)) throw new Error('sale.stores.theme.banners');
  const theme = {
    version: 1,
    ...(values['themeLogoObjectUUID'] ? { logoObjectUUID: values['themeLogoObjectUUID'] } : {}),
    colors: { primary: values['themePrimary'] || undefined, secondary: values['themeSecondary'] || undefined, accent: values['themeAccent'] || undefined },
    ...(values['themeAnnouncement'] ? { announcement: values['themeAnnouncement'] } : {}),
    ...(banners && Array.isArray(banners) && banners.length ? { banners } : {}),
    ...(Array.isArray(values['themeMenuCategoryUUIDs']) && values['themeMenuCategoryUUIDs'].length ? { menuCategoryUUIDs: values['themeMenuCategoryUUIDs'] } : {}),
    showcase: { featured: Boolean(values['themeShowcaseFeatured']), bestSellers: Boolean(values['themeShowcaseBestSellers']), newest: Boolean(values['themeShowcaseNewest']) },
  };
  const errors = validateSaleStoreTheme(theme);
  if (errors.length) throw new Error(errors[0]);
  return theme;
}

function themeValue(value: unknown, path: string[]): unknown {
  let current = value;
  for (const key of path) current = current && typeof current === 'object' ? (current as ConfigurableCrudRecord)[key] : undefined;
  return current;
}

@Component({
  selector: 'app-sale-stores',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleStoresPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() { super(config); }
}

export { config as saleStoresConfig, productCollection as saleStoreProductsConfig };
