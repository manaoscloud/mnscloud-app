export type ListItemKind = 'text' | 'ip-cidr' | 'port' | 'path';

/** Preserve malformed/legacy values so editing never silently discards stored data. */
export function parseListValue(value: unknown): unknown[] {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) return [...value];
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [value];
    }
  }
  return [value];
}

function ipv4(value: string): boolean {
  const parts = value.split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
  );
}

function ipv6(value: string): boolean {
  // Count an embedded IPv4 tail as two IPv6 groups.
  if (value.includes('.')) {
    const colon = value.lastIndexOf(':');
    if (colon < 0 || !ipv4(value.slice(colon + 1))) return false;
    value = value.slice(0, colon + 1) + '0:0';
  }
  const halves = value.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(':') : []));
  if (!groups.every((group) => /^[\da-f]{1,4}$/i.test(group))) return false;
  return halves.length === 2 ? groups.length < 8 : groups.length === 8;
}

export function validListItem(value: unknown, kind: ListItemKind = 'text'): boolean {
  if (typeof value !== 'string' && !(kind === 'port' && typeof value === 'number')) return false;
  const text = String(value).trim();
  if (!text || /[\r\n]/.test(text) || text.includes(String.fromCodePoint(0))) return false;
  if (kind === 'text') return true;
  if (kind === 'path') return text.startsWith('/');
  if (kind === 'port') {
    const match = /^(\d+)(?:-(\d+))?(?:\/(tcp|udp))?$/.exec(text);
    if (!match) return false;
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    return start >= 1 && end <= 65535 && start <= end;
  }
  const parts = text.split('/');
  if (parts.length > 2) return false;
  const version = ipv4(parts[0]) ? 4 : ipv6(parts[0]) ? 6 : 0;
  return (
    !!version &&
    (parts.length === 1 ||
      (/^\d+$/.test(parts[1]) && Number(parts[1]) <= (version === 4 ? 32 : 128)))
  );
}

/** The API receives arrays, with bare port numbers represented as JSON numbers. */
export function listPayload(value: unknown, kind: ListItemKind = 'text'): unknown[] {
  return parseListValue(value).map((item) => {
    if (typeof item !== 'string') return item;
    const text = item.trim();
    return kind === 'port' && /^\d+$/.test(text) && validListItem(text, kind) ? Number(text) : text;
  });
}

export function listItemLabel(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : JSON.stringify(value);
}

export function listDisplay(value: unknown): string {
  return parseListValue(value).map(listItemLabel).join(', ');
}
