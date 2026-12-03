import type { DataViewerDialogData } from '../../../../shared/data-viewer-dialog/data-viewer-dialog';
import type { ImportPreview } from './import-session';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function text(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : '—';
}
function warningLabel(value: unknown): string {
  if (value === 'OBSERVATION_ONLY') return 'webhostImport.warningObservation';
  if (value === 'PACKAGE_QUOTA_PARITY_NOT_VERIFIED') return 'webhostImport.warningQuota';
  if (
    typeof value === 'string' &&
    /^(domains|emails|databases|databaseUsers|databaseGrants|mailingLists|zoneRecords):(incomplete|unsupported)$/.test(
      value,
    )
  ) {
    return value.endsWith(':incomplete')
      ? 'webhostImport.warningIncomplete'
      : 'webhostImport.warningUnsupported';
  }
  return 'webhostImport.warningUnknown';
}

/** Allowlisted presentation: no backend identity, digest, UUIDs or raw manifest. */
export function importPreviewPresentation(preview: ImportPreview): DataViewerDialogData {
  const account = record(preview.manifest['account']);
  const inventory = record(preview.manifest['inventory']);
  const completeness = record(preview.manifest['completeness']);
  const resources = [
    'domains',
    'emails',
    'databases',
    'databaseUsers',
    'databaseGrants',
    'mailingLists',
    'zoneRecords',
  ];
  return {
    title: 'webhostImport.preview',
    description: 'webhostImport.notice',
    details: [
      { label: 'Name', value: preview.mapping.name },
      { label: 'Username', value: preview.mapping.username },
      { label: 'Domain', value: text(account['domain']) },
      { label: 'webhostImport.package', value: text(account['plan']) },
      { label: 'webhostImport.origin', value: 'webhostImport.adopted', translate: true },
    ],
    sections: [
      {
        title: 'webhostImport.warnings',
        details: preview.warnings.length
          ? preview.warnings.map((warning) => ({
              label: 'webhostImport.warnings',
              value: warningLabel(warning),
              translate: true,
            }))
          : [
              {
                label: 'webhostImport.warnings',
                value: 'webhostImport.noWarnings',
                translate: true,
              },
            ],
      },
      {
        title: 'webhostImport.inventory',
        table: {
          columns: [
            { key: 'resource', label: 'webhostImport.resource', translate: true },
            { key: 'count', label: 'webhostImport.count' },
            { key: 'completeness', label: 'webhostImport.completeness', translate: true },
          ],
          rows: resources.map((resource) => {
            const status = completeness[resource];
            return {
              resource: `webhostImport.resource.${resource}`,
              count: Array.isArray(inventory[resource]) ? inventory[resource].length : '—',
              completeness: `webhostImport.status.${typeof status === 'string' && ['complete', 'incomplete', 'unsupported'].includes(status) ? status : 'unknown'}`,
            };
          }),
        },
      },
    ],
  };
}
