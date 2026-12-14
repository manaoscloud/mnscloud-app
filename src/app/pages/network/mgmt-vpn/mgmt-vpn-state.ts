import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import type {
  DataViewerDialogData,
  DataViewerTone,
} from '../../../shared/data-viewer-dialog/data-viewer-dialog';

export type MgmtVpnTunnelState = 'up' | 'down' | 'unknown';
export type MgmtVpnSshState = 'unknown' | 'ok' | 'failed';

export type MgmtVpnBackupState = {
  addressUUID: string;
  address: string;
  hubName: string | null;
  peerProtocol: 'wireguard' | 'sstp' | 'proxied' | null;
  tunnelState: MgmtVpnTunnelState;
  lastHandshakeAt: string | null;
  sshState: MgmtVpnSshState | null;
  connectedAt: string | null;
  downSince: string | null;
};

/** Response of `GET /network/devices/:uuid/mgmt-vpn/state` (and platform equivalent). */
export type MgmtVpnDeviceStateResponse = {
  addressUUID: string;
  address: string;
  hubName: string | null;
  peerProtocol: 'wireguard' | 'sstp' | 'proxied' | null;
  tunnelState: MgmtVpnTunnelState;
  lastHandshakeAt: string | null;
  rxBytes: number | string | null;
  txBytes: number | string | null;
  endpoint: string | null;
  sshState: MgmtVpnSshState | null;
  sshCheckedAt: string | null;
  sshError: string | null;
  connectedAt: string | null;
  downSince: string | null;
  alertOpen: boolean | number;
  observedAt: string | null;
  backups?: MgmtVpnBackupState[];
};

/** Normalizes any raw tunnel state value to one of the three known states. */
export function normalizeTunnelState(value: unknown): MgmtVpnTunnelState {
  if (value === 'up' || value === 'down') return value;
  return 'unknown';
}

/** Status chip class for the management addresses table. */
export function tunnelStateChipClass(value: unknown): string {
  const state = normalizeTunnelState(value);
  if (state === 'up') return 'chip-success';
  if (state === 'down') return 'chip-failed';
  return 'chip-skipped';
}

/** Status pill tone for the read-only DataViewerDialog. */
export function tunnelStateTone(value: unknown): DataViewerTone {
  const state = normalizeTunnelState(value);
  if (state === 'up') return 'success';
  if (state === 'down') return 'danger';
  return 'neutral';
}

/** Display label for the SSH probe state column and detail view. */
export function sshStateLabel(value: unknown, translate: (key: string) => string): string {
  if (value === 'ok') return translate('network.mgmtVpn.sshState.ok');
  if (value === 'failed') return translate('network.mgmtVpn.sshState.failed');
  return '—';
}

const NAIVE_DATETIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

/** Parses an instant; database datetimes without a zone are UTC. */
export function parseUtcInstant(value: string): number {
  const text = value.trim();
  if (NAIVE_DATETIME.test(text)) {
    const [date, time] = text.split(/[ T]/);
    const [clock, fraction = ''] = time.split('.');
    return new Date(`${date}T${clock}.${(fraction + '000').slice(0, 3)}Z`).getTime();
  }
  return new Date(text).getTime();
}

/** Formats a timestamp as a concise relative string (or `—` when absent/invalid). */
export function formatRelativeHandshake(
  value: unknown,
  translate: (key: string, params?: Record<string, unknown>) => string,
  nowMs = Date.now(),
): string {
  if (value === null || value === undefined || value === '') return '—';
  const parsed = value instanceof Date ? value.getTime() : parseUtcInstant(String(value));
  if (!Number.isFinite(parsed)) return '—';
  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSeconds < 5) return translate('network.mgmtVpn.relative.justNow');
  if (diffSeconds < 60)
    return translate('network.mgmtVpn.relative.secondsAgo', { count: diffSeconds });
  if (diffSeconds < 3600)
    return translate('network.mgmtVpn.relative.minutesAgo', {
      count: Math.floor(diffSeconds / 60),
    });
  if (diffSeconds < 86400)
    return translate('network.mgmtVpn.relative.hoursAgo', {
      count: Math.floor(diffSeconds / 3600),
    });
  return translate('network.mgmtVpn.relative.daysAgo', {
    count: Math.floor(diffSeconds / 86400),
  });
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** Formats a byte counter into a human-readable unit, or `—` when absent. */
export function formatTunnelBytesValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return '—';
  let scaled = numeric;
  let unitIndex = 0;
  while (scaled >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    scaled /= 1024;
    unitIndex += 1;
  }
  const formatted =
    unitIndex === 0 || scaled >= 10 ? Math.round(scaled).toString() : scaled.toFixed(1);
  return `${formatted} ${BYTE_UNITS[unitIndex]}`;
}

/** Formats RX and TX byte counters together for list and detail views. */
export function formatTunnelBytesPair(rxBytes: unknown, txBytes: unknown): string {
  const rxMissing = rxBytes === null || rxBytes === undefined || rxBytes === '';
  const txMissing = txBytes === null || txBytes === undefined || txBytes === '';
  if (rxMissing && txMissing) return '—';
  return `↓ ${formatTunnelBytesValue(rxBytes)} · ↑ ${formatTunnelBytesValue(txBytes)}`;
}

/** Maps a master address row (`FuncNetworkMgmtVpnAddressJson`) into `MgmtVpnDeviceStateResponse`. */
/** ISO instant (UTC) of a database datetime, or null. */
export function utcIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const ms = value instanceof Date ? value.getTime() : parseUtcInstant(String(value));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function addressRowToDeviceState(
  row: ConfigurableCrudRecord,
): MgmtVpnDeviceStateResponse {
  const protocol = row['NvaPeerProtocol'];
  const ssh = row['SshState'];
  return {
    addressUUID: String(row['NvaUUID'] ?? ''),
    address: String(row['NvaAddress'] ?? ''),
    hubName: row['HubName'] ? String(row['HubName']) : null,
    peerProtocol:
      protocol === 'wireguard' || protocol === 'sstp' || protocol === 'proxied' ? protocol : null,
    tunnelState: normalizeTunnelState(row['TunnelState']),
    lastHandshakeAt: utcIso(row['LastHandshakeAt']),
    rxBytes: (row['RxBytes'] as number | string | null | undefined) ?? null,
    txBytes: (row['TxBytes'] as number | string | null | undefined) ?? null,
    endpoint: row['PeerEndpoint'] ? String(row['PeerEndpoint']) : null,
    sshState: ssh === 'ok' || ssh === 'failed' || ssh === 'unknown' ? ssh : null,
    sshCheckedAt: utcIso(row['SshCheckedAt']),
    sshError: row['SshError'] ? String(row['SshError']) : null,
    connectedAt: utcIso(row['ConnectedAt']),
    downSince: utcIso(row['DownSince']),
    alertOpen: Boolean(Number(row['AlertOpen'] ?? 0)),
    observedAt: utcIso(row['ObservedAt']),
  };
}

/** Builds a table row for the per-address redundancy table in `mgmtVpnStateDialogData`. */
function addressStateTableRow(
  roleKey: 'network.mgmtVpnAddresses.primary' | 'network.mgmtVpnAddresses.backup',
  item: {
    address: string;
    hubName: string | null;
    peerProtocol: 'wireguard' | 'sstp' | 'proxied' | null;
    tunnelState: MgmtVpnTunnelState;
    lastHandshakeAt: string | null;
    sshState: MgmtVpnSshState | null;
    connectedAt: string | null;
    downSince: string | null;
  },
): Record<string, unknown> {
  const tunnel = normalizeTunnelState(item.tunnelState);
  const ssh =
    item.sshState === 'ok'
      ? 'network.mgmtVpn.sshState.ok'
      : item.sshState === 'failed'
        ? 'network.mgmtVpn.sshState.failed'
        : '—';
  return {
    role: roleKey,
    address: item.address || '—',
    hubName: item.hubName || '—',
    peerProtocol: item.peerProtocol ? `network.mgmtVpn.peerProtocol.${item.peerProtocol}` : '—',
    tunnelState: `network.mgmtVpn.tunnelState.${tunnel}`,
    lastHandshakeAt: utcIso(item.lastHandshakeAt),
    sshState: ssh,
    connectedAt: utcIso(item.connectedAt),
    downSince: utcIso(item.downSince),
  };
}

/** Builds the read-only `DataViewerDialogData` payload for a device's management VPN state. */
export function mgmtVpnStateDialogData(
  deviceName: string,
  state: MgmtVpnDeviceStateResponse,
  onRefresh?: () => void,
): DataViewerDialogData {
  const tunnelState = normalizeTunnelState(state.tunnelState);
  const sshTranslation =
    state.sshState === 'ok'
      ? 'network.mgmtVpn.sshState.ok'
      : state.sshState === 'failed'
        ? 'network.mgmtVpn.sshState.failed'
        : '—';
  const backups = state.backups ?? [];
  const addressesSection = backups.length
    ? [
        {
          title: 'network.mgmtVpn.state.addressesSection',
          table: {
            columns: [
              { key: 'role', label: 'network.mgmtVpnAddresses.role', translate: true },
              { key: 'address', label: 'network.mgmtVpnAddresses.address', monospace: true },
              { key: 'hubName', label: 'network.mgmtVpnAddresses.hub' },
              {
                key: 'peerProtocol',
                label: 'network.mgmtVpnAddresses.peerProtocol',
                translate: true,
              },
              { key: 'tunnelState', label: 'network.mgmtVpnAddresses.tunnel', translate: true },
              {
                key: 'lastHandshakeAt',
                label: 'network.mgmtVpnAddresses.lastHandshake',
                kind: 'datetime' as const,
              },
              { key: 'sshState', label: 'network.mgmtVpnAddresses.ssh', translate: true },
              {
                key: 'connectedAt',
                label: 'network.mgmtVpnAddresses.connectedAt',
                kind: 'datetime' as const,
              },
              {
                key: 'downSince',
                label: 'network.mgmtVpnAddresses.downSince',
                kind: 'datetime' as const,
              },
            ],
            rows: [
              addressStateTableRow('network.mgmtVpnAddresses.primary', state),
              ...backups.map((b) => addressStateTableRow('network.mgmtVpnAddresses.backup', b)),
            ],
          },
        },
      ]
    : [];
  return {
    title: 'network.mgmtVpn.state.dialogTitle',
    description: 'network.mgmtVpn.state.dialogDescription',
    headline: state.address,
    status: {
      value: `network.mgmtVpn.tunnelState.${tunnelState}`,
      tone: tunnelStateTone(tunnelState),
    },
    badges:
      state.alertOpen === true || Number(state.alertOpen) === 1
        ? [{ value: 'network.mgmtVpn.state.alertOpen', tone: 'danger' }]
        : undefined,
    details: [
      { label: 'network.mgmtVpnAddresses.device', value: deviceName || '—' },
      { label: 'network.mgmtVpnAddresses.hub', value: state.hubName || '—' },
      {
        label: 'network.mgmtVpnAddresses.peerProtocol',
        value: state.peerProtocol ? `network.mgmtVpn.peerProtocol.${state.peerProtocol}` : '—',
        translate: Boolean(state.peerProtocol),
      },
      {
        label: 'network.mgmtVpnAddresses.lastHandshake',
        value: state.lastHandshakeAt,
        kind: 'datetime',
      },
      {
        label: 'network.mgmtVpn.state.observedAt',
        value: state.observedAt,
        kind: 'datetime',
      },
    ],
    sections: [
      ...addressesSection,
      {
        title: 'network.mgmtVpn.state.connectionSection',
        details: [
          {
            label: 'network.mgmtVpnAddresses.bytes',
            value: formatTunnelBytesPair(state.rxBytes, state.txBytes),
            monospace: true,
          },
          {
            label: 'network.mgmtVpnAddresses.peerEndpoint',
            value: state.endpoint || '—',
            monospace: true,
          },
          {
            label: 'network.mgmtVpnAddresses.connectedAt',
            value: state.connectedAt,
            kind: 'datetime',
          },
          {
            label: 'network.mgmtVpnAddresses.downSince',
            value: state.downSince,
            kind: 'datetime',
          },
        ],
      },
      {
        title: 'network.mgmtVpn.state.sshSection',
        details: [
          {
            label: 'network.mgmtVpnAddresses.ssh',
            value: sshTranslation,
            translate: state.sshState === 'ok' || state.sshState === 'failed',
          },
          {
            label: 'network.mgmtVpn.state.sshCheckedAt',
            value: state.sshCheckedAt,
            kind: 'datetime',
          },
          ...(state.sshError
            ? [
                {
                  label: 'network.mgmtVpn.state.sshError',
                  value: state.sshError,
                  monospace: true,
                  wide: true,
                },
              ]
            : []),
        ],
      },
    ],
    ...(onRefresh
      ? {
          action: {
            label: 'network.mgmtVpn.state.refresh',
            icon: 'refresh',
            run: onRefresh,
          },
        }
      : {}),
  };
}
