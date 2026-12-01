import {
  DataViewerDetail,
  DataViewerSection,
} from '../../../shared/data-viewer-dialog/data-viewer-dialog';

const TYPE_LABELS: Record<string, string> = {
  database: 'Database',
  password: 'Password',
  api_token: 'API token',
  ssh: 'SSH key',
  certificate: 'Certificate',
  generic: 'Generic',
  runtime_env: 'Runtime env',
};

/** Field key -> label; the order is the display order. */
const FIELD_LABELS: readonly [string, string][] = [
  ['engine', 'Database engine'],
  ['host', 'Host'],
  ['port', 'Port'],
  ['dbname', 'Database name'],
  ['url', 'Service URL'],
  ['mode', 'Credential format'],
  ['username', 'Username'],
  ['accessKeyId', 'Access key ID'],
  ['password', 'Password'],
  ['secretAccessKey', 'Secret access key'],
  ['token', 'API token'],
  ['passphrase', 'Passphrase'],
  ['certificate', 'Certificate (PEM)'],
  ['chain', 'Certificate chain'],
  ['privateKey', 'Private key'],
  ['text', 'Secret value'],
];

const SECRET_FIELDS = new Set([
  'password',
  'secretAccessKey',
  'token',
  'passphrase',
  'privateKey',
  'text',
]);
const MULTILINE_FIELDS = new Set(['certificate', 'chain', 'privateKey', 'text']);
const SKIPPED_FIELDS = new Set(['entries']);

export type SecretRevealView = { typeLabel: string; sections: DataViewerSection[] };

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const plain = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value);

/**
 * Structured view of a revealed secret (`contentSchemaVersion` 1: `{ type, fields }`).
 * Sensitive values start masked; nothing offers a copy, as before. Unknown content falls back to
 * one masked value so it is never hidden from the operator.
 */
export function secretRevealView(secretValue: string, schemaVersion: number): SecretRevealView {
  let content: Record<string, unknown> | null = null;
  if (schemaVersion === 1) {
    try {
      content = asRecord(JSON.parse(secretValue));
    } catch {
      content = null;
    }
  }
  if (!content || !Object.keys(asRecord(content['fields'])).length) {
    return {
      typeLabel: '',
      sections: [
        {
          title: 'Secret value',
          details: [
            { label: 'Value', value: secretValue, secret: true, wide: true, monospace: true },
          ],
        },
      ],
    };
  }

  const type = plain(content['type']);
  const fields = asRecord(content['fields']);
  const known = new Map(FIELD_LABELS);
  const keys = [
    ...FIELD_LABELS.map(([key]) => key).filter((key) => key in fields),
    ...Object.keys(fields).filter((key) => !known.has(key) && !SKIPPED_FIELDS.has(key)),
  ];
  const details: DataViewerDetail[] = keys.map((key) => ({
    label: known.get(key) ?? key,
    value: plain(fields[key]),
    secret: SECRET_FIELDS.has(key) || !known.has(key),
    monospace: key !== 'engine' && key !== 'mode',
    wide: MULTILINE_FIELDS.has(key),
  }));
  const sections: DataViewerSection[] = [{ title: 'Secret value', details }];

  const entries = Array.isArray(fields['entries']) ? fields['entries'].map(asRecord) : [];
  if (entries.length) {
    sections.push({
      title: 'Name/value pairs',
      details: entries.map((entry) => ({
        label: plain(entry['name']) || '-',
        value: plain(entry['value']),
        secret: true,
        monospace: true,
      })),
    });
  }
  return { typeLabel: TYPE_LABELS[type] ?? type, sections };
}
