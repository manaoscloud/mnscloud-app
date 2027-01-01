import {
  ConfigurableCrudRecord,
  ConfigurableCrudRelatedCollection,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { firstText } from './subscription-holds';

function pickNumber(row: ConfigurableCrudRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const raw = row[key];
    if (raw === null || raw === undefined || raw === '') continue;
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

/** Formats a millisecond latency/jitter reading, or `—` when absent. */
export function formatSpeedTestMs(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? `${value} ms` : `${value.toFixed(1)} ms`;
}

/** Formats a measured Mbps rate, or `—` when absent. */
export function formatSpeedTestMbps(value: number | null): string {
  if (value === null) return '—';
  return `${value.toFixed(2)} Mbps`;
}

/** Formats a byte count into B, KB, or MB, or `—` when absent. */
export function formatSpeedTestBytes(bytes: number | null): string {
  if (bytes === null || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Formats download and upload byte counts side by side, or `—` when both are absent. */
export function formatSpeedTestTransferredBytes(row: ConfigurableCrudRecord): string {
  const down = pickNumber(row, ['IstDownloadBytes', 'DownloadBytes', 'downloadBytes']);
  const up = pickNumber(row, ['IstUploadBytes', 'UploadBytes', 'uploadBytes']);
  if (down === null && up === null) return '—';
  return `↓ ${formatSpeedTestBytes(down)} · ↑ ${formatSpeedTestBytes(up)}`;
}

/** Formats test duration in seconds (>= 1000 ms) or milliseconds, or `—` when absent. */
export function formatSpeedTestDuration(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

function formatKbpsForComparison(kbps: number | null): string | null {
  if (kbps === null) return null;
  if (kbps >= 1000) {
    const mbps = kbps / 1000;
    return `${kbps % 1000 === 0 ? mbps.toFixed(0) : mbps.toFixed(2)} Mbps`;
  }
  return `${Math.round(kbps)} Kbps`;
}

/** Formats the contracted plan download/upload snapshot for comparison with measured Mbps. */
export function formatSpeedTestPlanSnapshot(row: ConfigurableCrudRecord): string {
  const downKbps = pickNumber(row, ['IstPlanDownloadKbps', 'PlanDownloadKbps', 'planDownloadKbps']);
  const upKbps = pickNumber(row, ['IstPlanUploadKbps', 'PlanUploadKbps', 'planUploadKbps']);

  const down =
    formatKbpsForComparison(downKbps) ??
    (() => {
      const mbps = pickNumber(row, ['IstPlanDownloadMbps', 'PlanDownloadMbps', 'planDownloadMbps']);
      return mbps !== null ? formatSpeedTestMbps(mbps) : null;
    })();

  const up =
    formatKbpsForComparison(upKbps) ??
    (() => {
      const mbps = pickNumber(row, ['IstPlanUploadMbps', 'PlanUploadMbps', 'planUploadMbps']);
      return mbps !== null ? formatSpeedTestMbps(mbps) : null;
    })();

  if (!down && !up) return '—';
  return `↓ ${down ?? '—'} · ↑ ${up ?? '—'}`;
}

/** Read-only related collection tab listing subscriber portal speed tests for a subscription. */
export function subscriptionSpeedTestsCollection(
  formatDateTime?: (value: unknown) => string,
): ConfigurableCrudRelatedCollection {
  return {
    key: 'speedTests',
    label: 'isp.speedTest.tab',
    emptyLabel: 'isp.speedTest.empty',
    uuidField: 'IstUUID',
    endpoint: (subscription) => `isp/subscriptions/${subscription}/speed-tests`,
    deleteEndpoint: () => '',
    initialValues: {},
    fields: [],
    columns: [],
    config: (subscription) =>
      defineCrud({
        endpoint: `isp/subscriptions/${subscription}/speed-tests`,
        uuidField: 'IstUUID',
        pageTitle: 'isp.speedTest.tab',
        pageDescription: 'isp.speedTest.tabDescription',
        emptyLabel: 'isp.speedTest.empty',
        readOnly: true,
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        searchEnabled: false,
        serverSidePagination: true,
        initialValues: {},
        fields: [],
        columns: [
          {
            id: 'createdAt',
            label: 'isp.speedTest.createdAt',
            field: 'IstDateCreated',
            kind: 'datetime',
            value: (row) => {
              const raw = firstText(row, ['IstDateCreated', 'DateCreated', 'createdAt']);
              return raw ? (formatDateTime ? formatDateTime(raw) : raw) : '—';
            },
          },
          {
            id: 'latency',
            label: 'isp.speedTest.latency',
            field: 'IstLatencyMs',
            value: (row) =>
              formatSpeedTestMs(pickNumber(row, ['IstLatencyMs', 'LatencyMs', 'latencyMs'])),
            translateValue: false,
          },
          {
            id: 'jitter',
            label: 'isp.speedTest.jitter',
            field: 'IstJitterMs',
            value: (row) =>
              formatSpeedTestMs(pickNumber(row, ['IstJitterMs', 'JitterMs', 'jitterMs'])),
            translateValue: false,
          },
          {
            id: 'download',
            label: 'isp.speedTest.download',
            field: 'IstDownloadMbps',
            value: (row) =>
              formatSpeedTestMbps(pickNumber(row, ['IstDownloadMbps', 'DownloadMbps', 'downloadMbps'])),
            translateValue: false,
          },
          {
            id: 'upload',
            label: 'isp.speedTest.upload',
            field: 'IstUploadMbps',
            value: (row) =>
              formatSpeedTestMbps(pickNumber(row, ['IstUploadMbps', 'UploadMbps', 'uploadMbps'])),
            translateValue: false,
          },
          {
            id: 'planSpeed',
            label: 'isp.speedTest.planSpeed',
            field: 'IstPlanDownloadKbps',
            value: formatSpeedTestPlanSnapshot,
            translateValue: false,
          },
          {
            id: 'bytes',
            label: 'isp.speedTest.bytes',
            field: 'IstDownloadBytes',
            value: formatSpeedTestTransferredBytes,
            translateValue: false,
          },
          {
            id: 'duration',
            label: 'isp.speedTest.duration',
            field: 'IstDurationMs',
            value: (row) =>
              formatSpeedTestDuration(pickNumber(row, ['IstDurationMs', 'DurationMs', 'durationMs'])),
            translateValue: false,
          },
          {
            id: 'userAgent',
            label: 'isp.speedTest.userAgent',
            field: 'IstUserAgent',
            width: 'md',
            value: (row) => firstText(row, ['IstUserAgent', 'UserAgent', 'userAgent']) || '—',
            translateValue: false,
          },
        ],
      }),
  };
}
