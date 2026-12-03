import {
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

const linkDef = (
  key: 'networkSiteUUID' | 'networkDeviceUUID',
  source: 'NetworkSiteNwsUUID' | 'NetworkDeviceNwdUUID',
  nameField: 'NetworkSiteNwsName' | 'NetworkDeviceNwdName',
  prefix: 'isp.networkSite' | 'isp.networkDevice',
  syncPrefix: 'isp.syncNetworkSite' | 'isp.syncNetworkDevice',
  syncKey: 'sync-network-site' | 'sync-network-device',
  syncSuccess: 'isp.networkSiteSynced' | 'isp.networkDeviceSynced',
  endpoint: string,
  uuidField: string,
  labelField: string,
  icon: string,
) => ({ key, source, nameField, label: prefix, help: `${prefix}Help`, endpoint, uuidField, labelField, icon, syncKey, syncLabel: syncPrefix, syncTooltip: `${syncPrefix}Tooltip`, syncSuccess });

const LINK_CONFIG = {
  site: linkDef('networkSiteUUID', 'NetworkSiteNwsUUID', 'NetworkSiteNwsName', 'isp.networkSite', 'isp.syncNetworkSite', 'sync-network-site', 'isp.networkSiteSynced', 'network/sites?status=1', 'NwsUUID', 'NwsName', 'hub'),
  device: linkDef('networkDeviceUUID', 'NetworkDeviceNwdUUID', 'NetworkDeviceNwdName', 'isp.networkDevice', 'isp.syncNetworkDevice', 'sync-network-device', 'isp.networkDeviceSynced', 'network/devices?status=1', 'NwdUUID', 'NwdName', 'router'),
} as const;

type LinkKind = keyof typeof LINK_CONFIG;

/** True when an ISP record already carries a non-empty link UUID to the Network module. */
export function hasNetworkLink(row: ConfigurableCrudRecord, uuidField: string): boolean {
  return String(row[uuidField] ?? '').trim().length > 0;
}

function linkedDisplayName(row: ConfigurableCrudRecord, cfg: (typeof LINK_CONFIG)[LinkKind], t: (k: string) => string): string {
  const name = String(row[cfg.nameField] ?? '').trim();
  if (name) return name;
  return hasNetworkLink(row, cfg.source) ? t('isp.networkLinked') : t('isp.networkNotLinked');
}

function makeColumn(kind: LinkKind): ConfigurableCrudColumn {
  const cfg = LINK_CONFIG[kind];
  return {
    id: kind === 'site' ? 'networkSite' : 'networkDevice',
    label: cfg.label,
    field: cfg.nameField,
    icon: (row) => (hasNetworkLink(row, cfg.source) ? cfg.icon : 'link_off'),
    value: (row, t) => linkedDisplayName(row, cfg, t),
  };
}

function makeField(kind: LinkKind): ConfigurableCrudField {
  const cfg = LINK_CONFIG[kind];
  return {
    key: cfg.key,
    source: cfg.source,
    label: cfg.label,
    help: cfg.help,
    type: 'search-select',
    remoteLookup: { endpoint: cfg.endpoint, uuidField: cfg.uuidField, labelField: cfg.labelField, selectedLabelField: cfg.nameField },
    span: 1,
  };
}

function makeSyncAction(
  kind: LinkKind,
  endpointPrefix: string,
  actionSuffix: string,
  uuidField: string,
  revisionField: string,
): ConfigurableCrudRowAction {
  const cfg = LINK_CONFIG[kind];
  return {
    key: cfg.syncKey,
    label: cfg.syncLabel,
    tooltip: cfg.syncTooltip,
    icon: 'sync',
    inline: true,
    visible: (row) => !hasNetworkLink(row, cfg.source),
    request: {
      method: 'post',
      endpoint: (row) => `${endpointPrefix}/${row[uuidField]}/${actionSuffix}`,
      body: (row) => ({ revision: Number(row[revisionField]) }),
      successMessage: cfg.syncSuccess,
    },
  };
}

function insertBeforeId<T extends { id?: string; key?: string }>(items: readonly T[], anchor: string, added: readonly T[], prop: 'id' | 'key'): T[] {
  const idx = items.findIndex((item) => item[prop] === anchor);
  if (idx < 0) return [...items, ...added];
  return [...items.slice(0, idx), ...added, ...items.slice(idx)];
}

/** Attaches Network Site/Device columns, search-select field, and 1-click sync action to an ISP CRUD config. */
export function withIspNetworkBridge(
  base: ConfigurableCrudConfig,
  kind: LinkKind,
  endpointPrefix: string,
  uuidField: string,
  revisionField: string,
): ConfigurableCrudConfig {
  const cfg = LINK_CONFIG[kind];
  const actionSuffix = kind === 'site' ? 'network-site' : 'network-device';
  const extraCols: ConfigurableCrudColumn[] =
    kind === 'device'
      ? [
          makeColumn('device'),
          {
            id: 'remoteSupport',
            label: 'network.remoteSupport.column',
            field: 'NwdRemoteSupportEnabled',
            kind: 'status',
            value: (row) => {
              if (!hasNetworkLink(row, 'NetworkDeviceNwdUUID')) return 'isp.networkNotLinked';
              return Number(row['NwdRemoteSupportEnabled'] ?? 0) === 1 ? 'network.remoteSupport.on' : 'network.remoteSupport.off';
            },
            chipClass: (value, row) =>
              hasNetworkLink(row, 'NetworkDeviceNwdUUID') && Number(value ?? 0) === 1 ? 'chip-success' : 'chip-skipped',
          },
        ]
      : [makeColumn('site')];
  return {
    ...base,
    initialValues: { ...(base.initialValues ?? {}), [cfg.key]: '' },
    columns: insertBeforeId(base.columns, 'status', extraCols, 'id'),
    rowActions: [...(base.rowActions ?? []), makeSyncAction(kind, endpointPrefix, actionSuffix, uuidField, revisionField)],
    fields: insertBeforeId(base.fields, 'notes', [makeField(kind)], 'key'),
  };
}

/** Normalizes status and optional Network link UUID in ISP CRUD payloads. */
export function augmentIspNetworkPayload(
  payload: ConfigurableCrudRecord,
  linkKey: 'networkSiteUUID' | 'networkDeviceUUID',
): ConfigurableCrudRecord {
  return { ...payload, status: Number(payload['status']), [linkKey]: payload[linkKey] || null };
}
