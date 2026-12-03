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

function networkLinkColumn(
  id: string,
  label: string,
  uuidField: string,
  nameField: string,
  linkedIcon: string,
): ConfigurableCrudColumn {
  return {
    id,
    label,
    field: nameField,
    icon: (row) => (hasNetworkLink(row, uuidField) ? linkedIcon : 'link_off'),
    value: (row, t) => linkedDisplayName(row, uuidField, nameField, t),
  };
}

function networkLinkField(opts: {
  key: string;
  source: string;
  label: string;
  help: string;
  endpoint: string;
  uuidField: string;
  labelField: string;
  selectedLabelField: string;
}): ConfigurableCrudField {
  return {
    key: opts.key,
    source: opts.source,
    label: opts.label,
    help: opts.help,
    type: 'search-select',
    remoteLookup: {
      endpoint: opts.endpoint,
      uuidField: opts.uuidField,
      labelField: opts.labelField,
      selectedLabelField: opts.selectedLabelField,
    },
    span: 1,
  };
}

function syncNetworkAction(opts: {
  key: string;
  label: string;
  tooltip: string;
  linkField: string;
  endpointPrefix: string;
  actionSuffix: string;
  uuidField: string;
  revisionField: string;
  successMessage: string;
}): ConfigurableCrudRowAction {
  return {
    key: opts.key,
    label: opts.label,
    tooltip: opts.tooltip,
    icon: 'sync',
    inline: true,
    visible: (row) => !hasNetworkLink(row, opts.linkField),
    request: {
      method: 'post',
      endpoint: (row) => `${opts.endpointPrefix}/${row[opts.uuidField]}/${opts.actionSuffix}`,
      body: (row) => ({ revision: Number(row[opts.revisionField]) }),
      successMessage: opts.successMessage,
    },
  };
}

/** Table column displaying the linked Network site (or unlinked status) of a POP. */
export function ispNetworkSiteColumn(): ConfigurableCrudColumn {
  return networkLinkColumn('networkSite', 'isp.networkSite', 'NetworkSiteNwsUUID', 'NetworkSiteNwsName', 'hub');
}

/** Optional searchable FK field linking an ISP POP to a Network site. */
export function ispNetworkSiteField(): ConfigurableCrudField {
  return networkLinkField({
    key: 'networkSiteUUID',
    source: 'NetworkSiteNwsUUID',
    label: 'isp.networkSite',
    help: 'isp.networkSiteHelp',
    endpoint: 'network/sites?status=1',
    uuidField: 'NwsUUID',
    labelField: 'NwsName',
    selectedLabelField: 'NetworkSiteNwsName',
  });
}

/** One-click row action creating and linking a Network site from an unlinked POP. */
export function ispSyncNetworkSiteAction(): ConfigurableCrudRowAction {
  return syncNetworkAction({
    key: 'sync-network-site',
    label: 'isp.syncNetworkSite',
    tooltip: 'isp.syncNetworkSiteTooltip',
    linkField: 'NetworkSiteNwsUUID',
    endpointPrefix: 'isp/pops',
    actionSuffix: 'network-site',
    uuidField: 'IppUUID',
    revisionField: 'IppRevision',
    successMessage: 'isp.networkSiteSynced',
  });
}

/** Table columns displaying the linked Network device and its remote support state. */
export function ispNetworkDeviceColumns(): ConfigurableCrudColumn[] {
  return [
    networkLinkColumn('networkDevice', 'isp.networkDevice', 'NetworkDeviceNwdUUID', 'NetworkDeviceNwdName', 'router'),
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
  return networkLinkField({
    key: 'networkDeviceUUID',
    source: 'NetworkDeviceNwdUUID',
    label: 'isp.networkDevice',
    help: 'isp.networkDeviceHelp',
    endpoint: 'network/devices?status=1',
    uuidField: 'NwdUUID',
    labelField: 'NwdName',
    selectedLabelField: 'NetworkDeviceNwdName',
  });
}

/** One-click row action creating and linking a Network device from an unlinked NAS or OLT. */
export function ispSyncNetworkDeviceAction(
  resource: 'nas' | 'olts',
  uuidField: 'InsUUID' | 'IolUUID',
  revisionField: 'InsRevision' | 'IolRevision',
): ConfigurableCrudRowAction {
  return syncNetworkAction({
    key: 'sync-network-device',
    label: 'isp.syncNetworkDevice',
    tooltip: 'isp.syncNetworkDeviceTooltip',
    linkField: 'NetworkDeviceNwdUUID',
    endpointPrefix: `isp/${resource}`,
    actionSuffix: 'network-device',
    uuidField,
    revisionField,
    successMessage: 'isp.networkDeviceSynced',
  });
}
