import {
  ConfigurableCrudColumn,
  ConfigurableCrudField,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

/** True when an ISP record already carries a non-empty link UUID to the Network module. */
export function hasNetworkLink(row: ConfigurableCrudRecord, uuidField: string): boolean {
  return String(row[uuidField] ?? '').trim().length > 0;
}

function linkedDisplayName(
  row: ConfigurableCrudRecord,
  uuidField: string,
  nameField: string,
  translate: (key: string) => string,
): string {
  const name = String(row[nameField] ?? '').trim();
  if (name) return name;
  return hasNetworkLink(row, uuidField)
    ? translate('isp.networkLinked')
    : translate('isp.networkNotLinked');
}

/** Table column displaying the linked Network site (or unlinked status) of a POP. */
export function ispNetworkSiteColumn(): ConfigurableCrudColumn {
  return {
    id: 'networkSite',
    label: 'isp.networkSite',
    field: 'NetworkSiteNwsName',
    icon: (row) => (hasNetworkLink(row, 'NetworkSiteNwsUUID') ? 'hub' : 'link_off'),
    value: (row, t) => linkedDisplayName(row, 'NetworkSiteNwsUUID', 'NetworkSiteNwsName', t),
  };
}

/** Optional searchable FK field linking an ISP POP to a Network site. */
export function ispNetworkSiteField(): ConfigurableCrudField {
  return {
    key: 'networkSiteUUID',
    source: 'NetworkSiteNwsUUID',
    label: 'isp.networkSite',
    help: 'isp.networkSiteHelp',
    type: 'search-select',
    remoteLookup: {
      endpoint: 'network/sites?status=1',
      uuidField: 'NwsUUID',
      labelField: 'NwsName',
      selectedLabelField: 'NetworkSiteNwsName',
    },
    span: 1,
  };
}

/** One-click row action creating and linking a Network site from an unlinked POP. */
export function ispSyncNetworkSiteAction(): ConfigurableCrudRowAction {
  return {
    key: 'sync-network-site',
    label: 'isp.syncNetworkSite',
    tooltip: 'isp.syncNetworkSiteTooltip',
    icon: 'sync',
    inline: true,
    visible: (row) => !hasNetworkLink(row, 'NetworkSiteNwsUUID'),
    request: {
      method: 'post',
      endpoint: (row) => `isp/pops/${row['IppUUID']}/network-site`,
      body: (row) => ({ revision: Number(row['IppRevision']) }),
      successMessage: 'isp.networkSiteSynced',
    },
  };
}

/** Table columns displaying the linked Network device and its remote support state. */
export function ispNetworkDeviceColumns(): ConfigurableCrudColumn[] {
  return [
    {
      id: 'networkDevice',
      label: 'isp.networkDevice',
      field: 'NetworkDeviceNwdName',
      icon: (row) => (hasNetworkLink(row, 'NetworkDeviceNwdUUID') ? 'router' : 'link_off'),
      value: (row, t) => linkedDisplayName(row, 'NetworkDeviceNwdUUID', 'NetworkDeviceNwdName', t),
    },
    {
      id: 'remoteSupport',
      label: 'network.remoteSupport.column',
      field: 'NwdRemoteSupportEnabled',
      kind: 'status',
      value: (row) => {
        if (!hasNetworkLink(row, 'NetworkDeviceNwdUUID')) return 'isp.networkNotLinked';
        return Number(row['NwdRemoteSupportEnabled'] ?? 0) === 1
          ? 'network.remoteSupport.on'
          : 'network.remoteSupport.off';
      },
      chipClass: (value, row) =>
        hasNetworkLink(row, 'NetworkDeviceNwdUUID') && Number(value ?? 0) === 1
          ? 'chip-success'
          : 'chip-skipped',
    },
  ];
}

/** Optional searchable FK field linking an ISP NAS or OLT to a Network device. */
export function ispNetworkDeviceField(): ConfigurableCrudField {
  return {
    key: 'networkDeviceUUID',
    source: 'NetworkDeviceNwdUUID',
    label: 'isp.networkDevice',
    help: 'isp.networkDeviceHelp',
    type: 'search-select',
    remoteLookup: {
      endpoint: 'network/devices?status=1',
      uuidField: 'NwdUUID',
      labelField: 'NwdName',
      selectedLabelField: 'NetworkDeviceNwdName',
    },
    span: 1,
  };
}

/** One-click row action creating and linking a Network device from an unlinked NAS or OLT. */
export function ispSyncNetworkDeviceAction(
  resource: 'nas' | 'olts',
  uuidField: 'InsUUID' | 'IolUUID',
  revisionField: 'InsRevision' | 'IolRevision',
): ConfigurableCrudRowAction {
  return {
    key: 'sync-network-device',
    label: 'isp.syncNetworkDevice',
    tooltip: 'isp.syncNetworkDeviceTooltip',
    icon: 'sync',
    inline: true,
    visible: (row) => !hasNetworkLink(row, 'NetworkDeviceNwdUUID'),
    request: {
      method: 'post',
      endpoint: (row) => `isp/${resource}/${row[uuidField]}/network-device`,
      body: (row) => ({ revision: Number(row[revisionField]) }),
      successMessage: 'isp.networkDeviceSynced',
    },
  };
}
