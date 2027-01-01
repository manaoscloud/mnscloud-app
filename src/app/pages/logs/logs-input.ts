import type {
  ConfigurableCrudColumn,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const LOGS_BOOLEAN_OPTIONS = [
  { value: 0, label: 'No' },
  { value: 1, label: 'Yes' },
] as const;

/** Numeric fields go as numbers; the revision only on update (the API rejects unknown keys). */
export function logsPayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const payload = { ...values };
  if (!editing) delete payload['revision'];
  for (const field of [
    'status',
    'revision',
    'published',
    'syslogUdpPort',
    'syslogTcpPort',
    'syslogTlsPort',
    'syslogUdp',
    'syslogTcp',
    'syslogTls',
    'dailyCapMb',
    'warnPercent',
    'journalMinPriority',
    'journalRateLimit',
  ]) {
    if (field in payload && payload[field] != null && payload[field] !== '')
      payload[field] = Number(payload[field]);
  }
  // TLS certificate metadata is reported by the node and is never writable in this form.
  delete payload['tlsCaFingerprintSHA256'];
  delete payload['tlsCertNotAfter'];
  delete payload['tlsReportedAt'];
  if (payload['notes'] === '') payload['notes'] = null;
  const kind = String(payload['kind'] ?? 'syslog');
  if (kind === 'agent_journal') {
    for (const field of ['journalUnitsAllow', 'journalUnitsDeny']) {
      payload[field] = parseJournalUnits(payload[field]);
    }
    // Journal sources always use the TLS listener; UDP/TCP are not valid transports.
    payload['syslogUdp'] = 0;
    payload['syslogTcp'] = 0;
    payload['syslogTls'] = 1;
  } else {
    // Do not send LP5-only fields from legacy syslog forms.
    delete payload['monitoringAgentUUID'];
    delete payload['journalMinPriority'];
    delete payload['journalUnitsAllow'];
    delete payload['journalUnitsDeny'];
    delete payload['journalRateLimit'];
  }
  // An empty IPv6 ingest address publishes the node on its private IPv4 only; never sent on create.
  if ('ingestAddress6' in payload) {
    if (!editing) delete payload['ingestAddress6'];
    else if (payload['ingestAddress6'] === '' || payload['ingestAddress6'] == null)
      payload['ingestAddress6'] = null;
  }
  // An empty daily cap means no cap.
  if ('dailyCapMb' in payload && (payload['dailyCapMb'] === '' || payload['dailyCapMb'] == null))
    payload['dailyCapMb'] = null;
  return payload;
}

/** Journal filters are persisted as JSON text by the API but are arrays on the wire. */
export function parseJournalUnits(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === '') return [];
  if (typeof value !== 'string') return [value];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [value];
  }
}

export const LOGS_TIER_OPTIONS = [
  { value: '7d', label: 'logs.tiers.7d' },
  { value: '30d', label: 'logs.tiers.30d' },
  { value: '90d', label: 'logs.tiers.90d' },
  { value: '365d', label: 'logs.tiers.365d' },
] as const;

const LOGS_SOURCE_TRANSPORTS = new Set(['udp', 'tcp', 'tls']);

export function logsSourceTransportLabel(
  value: unknown,
  translate: (key: string) => string,
): string {
  const transport = String(value ?? '').toLowerCase();
  return LOGS_SOURCE_TRANSPORTS.has(transport) ? translate(`logs.transports.${transport}`) : '—';
}

export function logsSourceColumns(): ConfigurableCrudColumn[] {
  return [
    {
      id: 'lastEventAt',
      field: 'LsrLastEventAt',
      label: 'logs.lastEventAt',
      kind: 'datetime',
      emptyValue: '—',
    },
    {
      id: 'lastEventTransport',
      field: 'LsrLastEventTransport',
      label: 'logs.lastEventTransport',
      kind: 'text',
      value: (row, translate) => logsSourceTransportLabel(row['LsrLastEventTransport'], translate),
    },
  ];
}

/** Tenant Logs list: name, the resource's own columns, the parent and the status. */
export function logsTenantColumns(
  prefix: string,
  parent: { id: string; field: string; label: string; uuidField: string },
  own: ConfigurableCrudColumn[] = [],
): ConfigurableCrudColumn[] {
  return [
    { id: 'name', field: `${prefix}Name`, label: 'Name', kind: 'identity' },
    ...own,
    { ...parent, kind: 'related' },
    { id: 'status', field: `${prefix}Status`, label: 'Status', kind: 'status' },
  ];
}
