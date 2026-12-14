import { listPayload } from '../../../shared/forms/list-field-value';
import { mgmtVpnErrorMessage } from '../../../core/mgmt-vpn-error';
import { openDataViewerDialog } from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import { Component } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
  ConfigurableCrudSaveContext,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { asText, prefixedOptions, textOrNull } from '../network-runtime-install';
import {
  addressRowToDeviceState,
  formatRelativeHandshake,
  formatTunnelBytesPair,
  mgmtVpnStateDialogData,
  sshStateLabel,
  tunnelStateChipClass,
} from './mgmt-vpn-state';

/**
 * Rede › Endereços de gerência (master, `/system/network/mgmt-vpn/addresses`): the /32 addresses of
 * the management VPN hubs assigned to a tenant (or kept by the platform) and, optionally, to one of
 * its devices. Rows of kind `gateway_source` are the gateway source address of an owner, created and
 * removed by the API: they are shown read-only.
 */

const ENDPOINT = 'system/network/mgmt-vpn/addresses';

export const MGMT_VPN_KIND_OPTIONS = prefixedOptions('network.mgmtVpn.kind', [
  'device',
  'gateway_source',
]);

/** Gateway source rows are managed by the API and cannot be edited or removed here. */
export function isGatewaySource(row: ConfigurableCrudRecord): boolean {
  return asText(row['NvaKind']) === 'gateway_source';
}

/** Whether this address belongs to a backup hub rather than the device's primary hub. */
export function isBackupAddress(row: ConfigurableCrudRecord): boolean {
  const raw = row['IsBackup'];
  return raw === true || raw === 1 || raw === '1';
}

/** Create includes the assignment; update retains it and replaces the peer configuration. */
export function mgmtVpnAddressPayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const protocol = textOrNull(values['peerProtocol']);
  const common = {
    peerProtocol: protocol,
    peerPublicKey: protocol === 'wireguard' ? textOrNull(values['peerPublicKey']) : null,
    peerName: protocol === 'sstp' ? textOrNull(values['peerName']) : null,
    viaUuid: protocol === 'proxied' ? textOrNull(values['viaUuid']) : null,
    mgmtPorts: listPayload(values['mgmtPorts'], 'port'),
    deviceUuid: textOrNull(values['deviceUuid']),
    notes: textOrNull(values['notes']),
  };
  if (editing) return { ...common, revision: asText(values['revision']) };
  const address = asText(values['address']).trim();
  return {
    hubUuid: textOrNull(values['hubUuid']),
    ownerUuid: textOrNull(values['ownerUuid']),
    ...(address ? { address } : {}),
    ...common,
  };
}

export const mgmtVpnAddressConfig = defineCrud({
  endpoint: ENDPOINT,
  uuidField: 'NvaUUID',
  pageTitle: 'network.mgmtVpnAddresses.title',
  pageDescription: 'network.mgmtVpnAddresses.description',
  dialogDescription: 'network.mgmtVpnAddresses.dialogDescription',
  createTitle: 'network.mgmtVpnAddresses.new',
  editTitle: 'network.mgmtVpnAddresses.edit',
  searchPlaceholder: 'network.mgmtVpnAddresses.search',
  emptyLabel: 'network.mgmtVpnAddresses.empty',
  savedMessage: 'network.mgmtVpnAddresses.saved',
  deletedMessage: 'network.mgmtVpnAddresses.deleted',
  serverSidePagination: true,
  bulkDelete: 'per-row',
  deletePayload: (row) => ({ revision: asText(row['NvaRevision']) }),
  canEditRow: (row) => !isGatewaySource(row),
  canDeleteRow: (row) => !isGatewaySource(row),
  initialValues: {
    hubUuid: '',
    ownerUuid: '',
    address: '',
    deviceUuid: '',
    peerProtocol: '',
    peerPublicKey: '',
    peerName: '',
    viaUuid: '',
    mgmtPorts: [],
    notes: '',
    revision: '',
  },
  payload: (values, editing) => mgmtVpnAddressPayload(values, editing),
  listFilters: [
    {
      key: 'hub',
      label: 'network.mgmtVpnAddresses.hub',
      paramKey: 'hub',
      type: 'search-select',
      span: 1,
      placeholder: 'Search',
      remoteLookup: {
        endpoint: 'system/network/mgmt-vpn/hubs',
        uuidField: 'NvhUUID',
        labelField: 'NvhName',
      },
    },
    {
      key: 'owner',
      label: 'network.mgmtVpnAddresses.owner',
      paramKey: 'owner',
      type: 'search-select',
      span: 1,
      placeholder: 'Search',
      remoteLookup: {
        endpoint: 'system/billing/tenants',
        uuidField: 'EnvironmentUUID',
        labelField: 'EnvironmentName',
        descriptionField: 'TenantEmail',
      },
    },
  ],
  fields: [
    {
      key: 'hubUuid',
      source: 'NetworkMgmtVpnHubNvhUUID',
      label: 'network.mgmtVpnAddresses.hub',
      type: 'search-select',
      required: true,
      span: 1,
      disabledWhen: ({ editing }) => editing,
      remoteLookup: {
        endpoint: 'system/network/mgmt-vpn/hubs',
        uuidField: 'NvhUUID',
        labelField: 'NvhName',
        selectedLabelField: 'HubName',
        descriptionField: 'NvhMgmtNet',
      },
      quickCreate: false,
      quickCreateExemptReason: 'Hubs are created in Network > Management VPN.',
    },
    {
      key: 'ownerUuid',
      source: 'UserUsrUUID',
      label: 'network.mgmtVpnAddresses.owner',
      type: 'search-select',
      span: 1,
      help: 'network.mgmtVpnAddresses.ownerHelp',
      disabledWhen: ({ editing }) => editing,
      remoteLookup: {
        endpoint: 'system/billing/tenants',
        uuidField: 'EnvironmentUUID',
        labelField: 'EnvironmentName',
        selectedLabelField: 'OwnerName',
        descriptionField: 'TenantEmail',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'Tenants are provisioned through onboarding; there is no in-place create form.',
    },
    {
      key: 'address',
      source: 'NvaAddress',
      label: 'network.mgmtVpnAddresses.address',
      span: 1,
      placeholder: 'network.mgmtVpnAddresses.addressPlaceholder',
      help: 'network.mgmtVpnAddresses.addressHelp',
      disabledWhen: ({ editing }) => editing,
    },
    {
      key: 'deviceUuid',
      source: 'NetworkDeviceNwdUUID',
      label: 'network.mgmtVpnAddresses.device',
      span: 1,
      placeholder: 'network.mgmtVpnAddresses.devicePlaceholder',
      help: 'network.mgmtVpnAddresses.deviceHelp',
    },
    {
      key: 'peerProtocol',
      source: 'NvaPeerProtocol',
      label: 'network.mgmtVpnAddresses.peerProtocol',
      type: 'select',
      span: 1,
      options: prefixedOptions('network.mgmtVpn.peerProtocol', ['wireguard', 'sstp', 'proxied']),
      help: 'network.mgmtVpnAddresses.peerProtocolHelp',
    },
    {
      key: 'peerPublicKey',
      source: 'NvaPeerPublicKey',
      label: 'network.mgmtVpnAddresses.peerPublicKey',
      reportMask: false,
      span: 1,
      hiddenWhen: ({ values }) => values['peerProtocol'] !== 'wireguard',
      requiredWhen: ({ values }) => values['peerProtocol'] === 'wireguard',
    },
    {
      key: 'peerName',
      source: 'NvaPeerName',
      label: 'network.mgmtVpnAddresses.peerName',
      span: 1,
      hiddenWhen: ({ values }) => values['peerProtocol'] !== 'sstp',
      requiredWhen: ({ values }) => values['peerProtocol'] === 'sstp',
    },
    {
      key: 'viaUuid',
      source: 'ViaUUID',
      label: 'network.mgmtVpnAddresses.via',
      type: 'search-select',
      span: 1,
      hiddenWhen: ({ values }) => values['peerProtocol'] !== 'proxied',
      requiredWhen: ({ values }) => values['peerProtocol'] === 'proxied',
      remoteLookup: {
        endpoint: ENDPOINT,
        uuidField: 'NvaUUID',
        labelField: 'NvaAddress',
        selectedLabelField: 'ViaAddress',
        parameters: { hub: 'hubUuid', owner: 'ownerUuid' },
        parameterValue: (parameter, value) => parameter === 'owner' ? value || 'platform' : value,
        accept: (row) => row['NvaKind'] === 'device' &&
          (row['NvaPeerProtocol'] === 'wireguard' || row['NvaPeerProtocol'] === 'sstp'),
      },
      quickCreate: false,
      quickCreateExemptReason: 'Register the access device peer in Management addresses first.',
      help: 'network.mgmtVpnAddresses.viaHelp',
    },
    {
      key: 'mgmtPorts',
      source: 'NvaMgmtPorts',
      label: 'network.mgmtVpnAddresses.mgmtPorts',
      type: 'list',
      listItem: 'port',
      span: 1,
      help: 'network.mgmtVpnAddresses.mgmtPortsHelp',
    },
    { key: 'revision', source: 'NvaRevision', label: 'Revision', hidden: true },
    {
      key: 'notes',
      source: 'NvaNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  columns: [
    {
      id: 'address',
      label: 'network.mgmtVpnAddresses.address',
      field: 'NvaAddress',
      kind: 'identity',
      uuidField: 'NvaUUID',
      detail: (row, t) => {
        if (isGatewaySource(row)) return t('network.mgmtVpn.kind.gateway_source');
        return isBackupAddress(row) ? t('network.mgmtVpnAddresses.backup') : '';
      },
    },
    {
      id: 'peerProtocol',
      label: 'network.mgmtVpnAddresses.peerProtocol',
      field: 'NvaPeerProtocol',
      value: (row, t) => row['NvaPeerProtocol']
        ? t(`network.mgmtVpn.peerProtocol.${row['NvaPeerProtocol']}`)
        : '—',
    },
    { id: 'hub', label: 'network.mgmtVpnAddresses.hub', field: 'HubName' },
    {
      id: 'owner',
      label: 'network.mgmtVpnAddresses.owner',
      field: 'OwnerName',
      value: (row, t) =>
        asText(row['OwnerName'])
          ? asText(row['OwnerName'])
          : t('network.mgmtVpnAddresses.platform'),
    },
    {
      id: 'kind',
      label: 'network.mgmtVpnAddresses.kind',
      field: 'NvaKind',
      value: (row, t) =>
        t(`network.mgmtVpn.kind.${isGatewaySource(row) ? 'gateway_source' : 'device'}`),
    },
    {
      id: 'device',
      label: 'network.mgmtVpnAddresses.device',
      field: 'DeviceName',
      value: (row) => asText(row['DeviceName']),
      detail: (row) => asText(row['DeviceNetworkPath']),
    },
    {
      id: 'tunnelState',
      label: 'network.mgmtVpnAddresses.tunnel',
      field: 'TunnelState',
      kind: 'status',
      options: prefixedOptions('network.mgmtVpn.tunnelState', ['up', 'down', 'unknown']),
      chipClass: (value) => tunnelStateChipClass(value),
      visibleWhen: (row) => !isGatewaySource(row),
    },
    {
      id: 'lastHandshake',
      label: 'network.mgmtVpnAddresses.lastHandshake',
      field: 'LastHandshakeAt',
      value: (row, t) => formatRelativeHandshake(row['LastHandshakeAt'], t),
      visibleWhen: (row) => !isGatewaySource(row),
    },
    {
      id: 'sshState',
      label: 'network.mgmtVpnAddresses.ssh',
      field: 'SshState',
      value: (row, t) => sshStateLabel(row['SshState'], t),
      visibleWhen: (row) => !isGatewaySource(row),
    },
    {
      id: 'bytes',
      label: 'network.mgmtVpnAddresses.bytes',
      field: 'RxBytes',
      value: (row) => formatTunnelBytesPair(row['RxBytes'], row['TxBytes']),
      optional: true,
    },
    {
      id: 'peerEndpoint',
      label: 'network.mgmtVpnAddresses.peerEndpoint',
      field: 'PeerEndpoint',
      optional: true,
    },
    {
      id: 'connectedAt',
      label: 'network.mgmtVpnAddresses.connectedAt',
      field: 'ConnectedAt',
      kind: 'datetime',
      optional: true,
    },
    {
      id: 'downSince',
      label: 'network.mgmtVpnAddresses.downSince',
      field: 'DownSince',
      kind: 'datetime',
      optional: true,
    },
    { id: 'notes', label: 'Notes', field: 'NvaNotes', optional: true },
  ],
  rowActions: [
    {
      key: 'view-state',
      label: 'network.mgmtVpn.state.action',
      icon: 'lan',
      tooltip: 'network.mgmtVpn.state.tooltip',
      visible: (row) => !isGatewaySource(row),
    },
  ],
});

@Component({
  selector: 'app-network-mgmt-vpn-addresses',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class NetworkMgmtVpnAddressesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key === 'view-state') {
      const deviceName = asText(row['DeviceName']) || asText(row['NvaAddress']);
      openDataViewerDialog(
        this.dialog,
        mgmtVpnStateDialogData(deviceName, addressRowToDeviceState(row)),
      );
      return;
    }
    return super.handleRowAction(action, row);
  }

  protected override errorMessage(error: unknown): string {
    return mgmtVpnErrorMessage(error) ?? super.errorMessage(error);
  }

  protected override showMetadataSaveSuccess(): boolean {
    return false;
  }

  protected override afterSave(context: ConfigurableCrudSaveContext<ConfigurableCrudRecord>): void {
    const response = context.response as { data?: ConfigurableCrudRecord } | null;
    const address = asText(response?.data?.['NvaAddress']);
    this.snack.success(
      context.mode === 'create' && address
        ? this.t('network.mgmtVpnAddresses.allocated', { address })
        : this.t('network.mgmtVpnAddresses.saved'),
    );
  }

  constructor() {
    super(mgmtVpnAddressConfig);
  }
}
