import {
  DataViewerDetail,
  DataViewerDialogData,
  DataViewerSection,
  DataViewerStatus,
  DataViewerTone,
} from '../../shared/data-viewer-dialog/data-viewer-dialog';

/** Formats a date value for display (the caller passes the App date-time service). */
export type CyberDateFormatter = (value: unknown) => string;

type JsonRecord = Record<string, unknown>;

const record = (value: unknown): JsonRecord => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed.startsWith('{')) return {};
    try {
      return record(JSON.parse(trimmed));
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
};

const list = (value: unknown): JsonRecord[] => {
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      return list(JSON.parse(value));
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value.map(record) : [];
};

const text = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim();

const label = (value: unknown): string => {
  const raw = text(value);
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
};

/** `3h16m24s`, `5.468294902s` or `1m` (Go/CrowdSec durations) to seconds; null when unknown. */
export function durationSeconds(value: unknown): number | null {
  const raw = text(value);
  if (!raw) return null;
  const parts = raw.match(/(\d+(?:\.\d+)?)(ms|h|m|s)/g);
  if (!parts || parts.join('') !== raw.replace(/^-/, '')) return null;
  const factor: Record<string, number> = { h: 3600, m: 60, s: 1, ms: 0.001 };
  const total = parts.reduce((sum, part) => {
    const [, amount, unit] = part.match(/(\d+(?:\.\d+)?)(ms|h|m|s)/) ?? [];
    return sum + Number(amount) * factor[unit];
  }, 0);
  return raw.startsWith('-') ? -total : total;
}

/** Seconds as a short readable duration: `3 h 16 min`, `5.5 s`, `2 d 4 h`. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) {
    const rounded = Math.round(seconds * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} s`;
  }
  const minutes = Math.floor(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return hours ? `${days} d ${hours} h` : `${days} d`;
  if (hours) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  return `${rest} min`;
}

const secondsBetween = (start: unknown, end: unknown): number | null => {
  const from = Date.parse(text(start));
  const to = Date.parse(text(end));
  return Number.isFinite(from) && Number.isFinite(to) && to >= from ? (to - from) / 1000 : null;
};

export function alertLevelTone(level: unknown): DataViewerTone {
  switch (text(level)) {
    case 'critical':
    case 'error':
      return 'danger';
    case 'warning':
      return 'warning';
    case 'info':
      return 'info';
    default:
      return 'neutral';
  }
}

export function alertStatusTone(status: unknown): DataViewerTone {
  switch (text(status)) {
    case 'open':
      return 'warning';
    case 'acknowledged':
      return 'info';
    case 'resolved':
      return 'success';
    default:
      return 'neutral';
  }
}

export function decisionActionTone(action: unknown): DataViewerTone {
  switch (text(action)) {
    case 'ban':
      return 'danger';
    case 'captcha':
      return 'warning';
    case 'allow':
      return 'success';
    default:
      return 'neutral';
  }
}

export function decisionStatusTone(status: unknown): DataViewerTone {
  return text(status) === 'active' ? 'success' : 'neutral';
}

const chip = (value: unknown, tone: DataViewerTone, title: string): DataViewerStatus | null =>
  text(value) ? { label: title, value: label(value), tone } : null;

const rawSection = (row: JsonRecord): DataViewerSection => ({
  title: 'Raw record (technical)',
  collapsed: true,
  code: { value: row, format: 'json', copy: true },
});

const identifiers = (items: readonly [string, unknown][]): DataViewerSection => ({
  title: 'Identifiers',
  details: items.map(([title, value]) => ({
    label: title,
    value: text(value),
    monospace: true,
    copy: true,
  })),
});

/** Readable view of a Cyber Security alert (CrowdSec alert with its decisions). */
export function cyberAlertDetails(
  row: JsonRecord,
  formatDate: CyberDateFormatter,
): DataViewerDialogData {
  const details = record(row['details']);
  const source = record(details['source']);
  const decisions = list(details['decisions']);
  const ip = text(row['sourceIP']) || text(source['ip']) || text(source['value']);
  const scenario = text(row['scenario']) || text(details['scenario']);
  const message = text(row['message']);
  const fromMessage = message.match(/\((\d+) events over ([\d.]+(?:ms|h|m|s))\)/);
  const events = text(details['events_count']) || fromMessage?.[1] || '';
  const window = formatDuration(
    secondsBetween(details['start_at'], details['stop_at']) ?? durationSeconds(fromMessage?.[2]),
  );
  const block = decisions.find((item) => text(item['type']) === 'ban');
  const blockFor = formatDuration(durationSeconds(block?.['duration']));
  const asName = text(source['as_name']);
  const asNumber = text(source['as_number']);
  const provider = [asName, asNumber ? `AS${asNumber}` : ''].filter(Boolean).join(' · ');
  const capacity = text(details['capacity']);
  const leak = formatDuration(durationSeconds(details['leakspeed']));

  const summary =
    events && window
      ? {
          key: blockFor
            ? '{{events}} events in {{window}} matched {{scenario}}. The address was blocked for {{duration}}.'
            : '{{events}} events in {{window}} matched {{scenario}}.',
          params: { events, window, scenario: scenario || '-', duration: blockFor },
        }
      : undefined;

  const detection: DataViewerDetail[] = [
    { label: 'Scenario', value: scenario, monospace: true },
    { label: 'Service', value: text(row['serviceSlug']) },
    { label: 'Server', value: text(row['serverName']) || text(details['machine_id']) },
    { label: 'Events', value: events && window ? `${events} / ${window}` : events },
    {
      label: 'Trigger limit',
      value: capacity ? (leak ? `${capacity} / ${leak}` : capacity) : '',
    },
    { label: 'Started at', value: formatDate(details['start_at']) },
    { label: 'Ended at', value: formatDate(details['stop_at']) },
    { label: 'Detected at', value: formatDate(row['detectedAt'] ?? details['created_at']) },
    { label: 'Message', value: message, wide: true },
  ];

  const sections: DataViewerSection[] = [
    {
      title: 'Attack source',
      details: [
        { label: 'IP address', value: ip, monospace: true, copy: true },
        { label: 'Network range', value: text(source['range']), monospace: true, copy: true },
        { label: 'Country', value: text(source['cn']) },
        { label: 'Network provider', value: provider },
      ],
    },
    { title: 'Detection', details: detection },
  ];
  if (decisions.length) {
    sections.push({
      title: 'Applied decisions',
      table: {
        columns: [
          { key: 'action', label: 'Action', translate: true },
          { key: 'value', label: 'Value', monospace: true, translate: false },
          { key: 'scope', label: 'Scope', translate: false },
          { key: 'duration', label: 'Duration', translate: false },
          { key: 'origin', label: 'Origin', translate: false },
          { key: 'simulated', label: 'Simulated', translate: true },
          { key: 'id', label: 'ID', monospace: true, translate: false },
        ],
        rows: decisions.map((item) => ({
          action: label(item['type']),
          value: text(item['value']),
          scope: text(item['scope']),
          duration: formatDuration(durationSeconds(item['duration'])) || text(item['duration']),
          origin: text(item['origin']),
          simulated: item['simulated'] === true ? 'Yes' : 'No',
          id: text(item['id']),
        })),
      },
    });
  }
  sections.push(
    identifiers([
      ['UUID', row['uuid']],
      ['ID', row['id']],
    ]),
    rawSection(row),
  );

  return {
    title: 'Alert details',
    headline: ip,
    summary,
    status: chip(row['level'], alertLevelTone(row['level']), 'Level') ?? undefined,
    badges: [chip(row['status'], alertStatusTone(row['status']), 'Status')].filter(
      (item): item is DataViewerStatus => item !== null,
    ),
    sections,
  };
}

/** Readable view of a Cyber Security protection decision. */
export function cyberDecisionDetails(
  row: JsonRecord,
  formatDate: CyberDateFormatter,
  now: Date = new Date(),
): DataViewerDialogData {
  const value = text(row['value']);
  const active = text(row['status']) === 'active';
  const expires = formatDate(row['expiresAt']);
  const remaining = formatDuration(secondsBetween(now.toISOString(), row['expiresAt']));
  const scenario = text(row['scenario']);
  const reason = text(row['reason']);
  const server = text(row['serverName']) || text(row['serverHostname']);

  let summary: DataViewerDialogData['summary'];
  if (active && expires) {
    summary = remaining
      ? {
          key: 'Enforced on {{server}} until {{expires}} ({{remaining}} left).',
          params: { server: server || '-', expires, remaining },
        }
      : {
          key: 'Enforced on {{server}} until {{expires}}.',
          params: { server: server || '-', expires },
        };
  } else if (expires) {
    summary = { key: 'No longer enforced since {{expires}}.', params: { expires } };
  }

  return {
    title: 'Decision details',
    headline: value,
    summary,
    status: chip(row['action'], decisionActionTone(row['action']), 'Action') ?? undefined,
    badges: [chip(row['status'], decisionStatusTone(row['status']), 'Status')].filter(
      (item): item is DataViewerStatus => item !== null,
    ),
    sections: [
      {
        title: 'Reason',
        details: [
          { label: 'Scenario', value: scenario, monospace: true },
          {
            label: 'Reason',
            value: reason.toLowerCase() === scenario.toLowerCase() ? '' : reason,
          },
          { label: 'Service', value: text(row['serviceSlug']) },
          { label: 'Origin', value: text(row['origin']) },
          { label: 'Scope', value: text(row['scope']) },
        ],
      },
      {
        title: 'Validity',
        details: [
          { label: 'Started at', value: formatDate(row['startedAt']) },
          { label: 'Expires at', value: expires },
          { label: 'Time left', value: active ? remaining : '' },
        ],
      },
      {
        title: 'Applied on',
        details: [
          { label: 'Server', value: server },
          { label: 'Hostname', value: text(row['serverHostname']), monospace: true },
          { label: 'Private IP', value: text(row['serverPrivateIP']), monospace: true, copy: true },
          { label: 'Public IP', value: text(row['serverPublicIP']), monospace: true, copy: true },
          { label: 'Agent', value: text(row['agentName']) },
        ],
      },
      identifiers([
        ['Decision UUID', row['uuid']],
        ['Server UUID', row['serverUUID']],
        ['Agent UUID', row['agentUUID']],
      ]),
      rawSection(row),
    ],
  };
}
