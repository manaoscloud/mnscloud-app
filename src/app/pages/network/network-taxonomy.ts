import type { ConfigurableCrudOption } from '../../shared/crud/configurable-crud/configurable-crud-page-base';

/**
 * Network taxonomy of the API (`GET <network base>/devices/taxonomy`): the single source of device
 * classes, model types, access methods, lifecycles, site kinds, network paths and adapters. The App
 * keeps no list of them; labels are the existing `<prefix>.<code>` translation keys.
 */
export type NetworkTaxonomy = {
  deviceClasses: { code: string; modelTypes: string[] }[];
  modelTypes: { code: string; deviceClasses: string[]; passive: boolean }[];
  accessMethods: string[];
  lifecycles: string[];
  siteKinds: string[];
  networkPaths: string[];
  adapters: { code: string; label: string; deviceClasses: string[]; catalogVendors: string[] }[];
};

/** Options whose labels are the `<prefix>.<code>` translation keys, in the order of the codes. */
export function taxonomyOptions(
  prefix: string,
  codes: readonly string[] | undefined,
): readonly ConfigurableCrudOption[] {
  return (codes ?? []).map((code) => ({ value: code, label: `${prefix}.${code}` }));
}

export const deviceClassOptions = (taxonomy?: NetworkTaxonomy) =>
  taxonomyOptions(
    'network.deviceClass',
    taxonomy?.deviceClasses.map((item) => item.code),
  );
export const lifecycleOptions = (taxonomy?: NetworkTaxonomy) =>
  taxonomyOptions('network.lifecycle', taxonomy?.lifecycles);
export const networkPathOptions = (taxonomy?: NetworkTaxonomy) =>
  taxonomyOptions('network.path', taxonomy?.networkPaths);
export const accessMethodOptions = (taxonomy?: NetworkTaxonomy) =>
  taxonomyOptions('network.method', taxonomy?.accessMethods);

/** Platform sites never belong to a customer. */
export function siteKindOptions(
  taxonomy: NetworkTaxonomy | undefined,
  platform: boolean,
): readonly ConfigurableCrudOption[] {
  return taxonomyOptions(
    'network.siteKind',
    taxonomy?.siteKinds.filter((kind) => !platform || kind !== 'customer'),
  );
}

/**
 * Device class suggested by a catalog model type: the first class the taxonomy allows for it, null
 * for passive types (cables, splitters) and unknown types.
 */
export function suggestedDeviceClass(
  taxonomy: NetworkTaxonomy | undefined,
  modelType: unknown,
): string | null {
  const type = taxonomy?.modelTypes.find((item) => item.code === String(modelType ?? ''));
  return type && !type.passive ? (type.deviceClasses[0] ?? null) : null;
}

/**
 * Adapters whose catalog vendors include the selected vendor code come first; all stay available
 * and each group keeps the catalog order.
 */
export function orderAdaptersByVendor<T extends { value: unknown }>(
  options: readonly T[],
  taxonomy: NetworkTaxonomy | undefined,
  vendorCode: unknown,
): readonly T[] {
  const code = String(vendorCode ?? '')
    .trim()
    .toLowerCase();
  if (!code || !taxonomy) return options;
  const matching = new Set(
    taxonomy.adapters.filter((adapter) => adapter.catalogVendors.includes(code)).map((a) => a.code),
  );
  return [
    ...options.filter((option) => matching.has(String(option.value))),
    ...options.filter((option) => !matching.has(String(option.value))),
  ];
}
