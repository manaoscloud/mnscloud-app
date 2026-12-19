export type SaleStoreTheme = {
  version: 1;
  logoObjectUUID?: string;
  colors?: { primary?: string; secondary?: string; accent?: string };
  announcement?: string;
  banners?: Array<{ title: string; text?: string; imageObjectUUID?: string; link?: string }>;
  menuCategoryUUIDs?: string[];
  showcase?: { featured?: boolean; bestSellers?: boolean; newest?: boolean };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COLOR = /^#[0-9a-f]{6}$/i;
const LINK = /^\/(?!\/)(?!.*:).{0,199}$/;

/** Client-side guard for the compact v1 theme editor payload. */
export function validateSaleStoreTheme(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['sale.stores.theme.invalid'];
  const theme = value as Record<string, unknown>;
  if (theme['version'] !== 1) return ['sale.stores.theme.version'];
  const allowed = new Set(['version', 'logoObjectUUID', 'colors', 'announcement', 'banners', 'menuCategoryUUIDs', 'showcase']);
  const errors = Object.keys(theme).filter((key) => !allowed.has(key)).map(() => 'sale.stores.theme.unknownKey');
  if (theme['logoObjectUUID'] !== undefined && (typeof theme['logoObjectUUID'] !== 'string' || !UUID.test(theme['logoObjectUUID']))) errors.push('sale.stores.theme.logo');
  const colors = theme['colors'];
  if (colors !== undefined && (!colors || typeof colors !== 'object' || Array.isArray(colors))) errors.push('sale.stores.theme.colors');
  else if (colors && typeof colors === 'object') {
    const colorKeys = new Set(['primary', 'secondary', 'accent']);
    Object.keys(colors).filter((key) => !colorKeys.has(key)).forEach(() => errors.push('sale.stores.theme.unknownKey'));
    for (const key of ['primary', 'secondary', 'accent']) {
      const color = (colors as Record<string, unknown>)[key];
      if (color !== undefined && (typeof color !== 'string' || !COLOR.test(color))) errors.push('sale.stores.theme.color');
    }
  }
  if (theme['announcement'] !== undefined && (typeof theme['announcement'] !== 'string' || theme['announcement'].length > 160)) errors.push('sale.stores.theme.announcement');
  const banners = theme['banners'];
  if (banners !== undefined && (!Array.isArray(banners) || banners.length > 6)) errors.push('sale.stores.theme.banners');
  if (Array.isArray(banners)) banners.forEach((banner) => {
    if (!banner || typeof banner !== 'object' || Array.isArray(banner)) {
      errors.push('sale.stores.theme.banner');
      return;
    }
    const item = banner as Record<string, unknown>;
    const bannerKeys = new Set(['title', 'text', 'imageObjectUUID', 'link']);
    Object.keys(item).filter((key) => !bannerKeys.has(key)).forEach(() => errors.push('sale.stores.theme.unknownKey'));
    if (typeof item['title'] !== 'string' || item['title'].length < 1 || item['title'].length > 80) errors.push('sale.stores.theme.bannerTitle');
    if (item['text'] !== undefined && (typeof item['text'] !== 'string' || item['text'].length > 160)) errors.push('sale.stores.theme.bannerText');
    if (item['imageObjectUUID'] !== undefined && (typeof item['imageObjectUUID'] !== 'string' || !UUID.test(item['imageObjectUUID']))) errors.push('sale.stores.theme.bannerImage');
    if (item['link'] !== undefined && (typeof item['link'] !== 'string' || !LINK.test(item['link']))) errors.push('sale.stores.theme.bannerLink');
  });
  const categories = theme['menuCategoryUUIDs'];
  if (categories !== undefined && (!Array.isArray(categories) || categories.length > 12 || new Set(categories).size !== categories.length || categories.some((id) => typeof id !== 'string' || !UUID.test(id)))) errors.push('sale.stores.theme.categories');
  const showcase = theme['showcase'];
  if (showcase !== undefined && (!showcase || typeof showcase !== 'object' || Array.isArray(showcase))) errors.push('sale.stores.theme.showcase');
  else if (showcase && typeof showcase === 'object') {
    const showcaseKeys = new Set(['featured', 'bestSellers', 'newest']);
    Object.keys(showcase).filter((key) => !showcaseKeys.has(key)).forEach(() => errors.push('sale.stores.theme.unknownKey'));
    for (const key of showcaseKeys) if ((showcase as Record<string, unknown>)[key] !== undefined && typeof (showcase as Record<string, unknown>)[key] !== 'boolean') errors.push('sale.stores.theme.showcase');
  }
  return errors;
}
