/** Bind a child FK lookup to parent form values without losing the parent's draft. */
export function remoteLookupParameters(
  bindings: Readonly<Record<string, string>> | undefined,
  values: Readonly<Record<string, unknown>>,
  mapValue?: (parameter: string, value: unknown) => unknown,
  optional = false,
): { ready: boolean; query: string } {
  const query = new URLSearchParams();
  for (const [parameter, field] of Object.entries(bindings ?? {})) {
    const value = mapValue ? mapValue(parameter, values[field]) : values[field];
    if (value === undefined || value === null || value === '') {
      if (optional) continue;
      return { ready: false, query: '' };
    }
    query.set(parameter, String(value));
  }
  return { ready: true, query: query.toString() };
}
