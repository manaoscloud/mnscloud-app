import { listPayload } from '../../../shared/forms/list-field-value';
import { mgmtVpnErrorMessage } from '../../../core/mgmt-vpn-error';
import { Component } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { asText, prefixedOptions, textOrNull } from '../network-runtime-install';

/**
 * Rede › VPN de gerência (master, `/system/network/mgmt-vpn`): the WireGuard hubs of the management
 * network (`/system/network/mgmt-vpn/hubs`, platform.master.access). The /32 addresses assigned to
 * tenants are the sibling page `mgmt-vpn-addresses.ts`.
 */

const ENDPOINT = 'system/network/mgmt-vpn/hubs';

export const MGMT_VPN_HUB_STATUS_OPTIONS = prefixedOptions('network.mgmtVpn.status', [
  'active',
  'disabled',
]);

export const MGMT_VPN_RECONCILE_MODE_OPTIONS = prefixedOptions('network.mgmtVpn.reconcileMode', [
  'off',
  'report',
  'apply',
]);

/** Hub priority: fixed set 1-9 (1 = primary, lower wins). */
export const MGMT_VPN_PRIORITY_OPTIONS: readonly ConfigurableCrudOption[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9,
].map((n) => ({ value: String(n), label: String(n) }));

const MGMT_VPN_RECONCILE_RESULTS = prefixedOptions('network.mgmtVpn.reconcileResult', [
  'in_sync',
  'drift',
  'applied',
  'failed',
  'unreachable',
  'blocked',
]);

function jsonValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value, null, 2) ?? '—';
}

function reconcileHistoryConfig(parentUUID: string) {
  return defineCrud({
    endpoint: `system/network/mgmt-vpn/hubs/${parentUUID}/reconcile`,
    uuidField: 'NvrUUID',
    pageTitle: 'network.mgmtVpn.syncTab',
    pageDescription: 'network.mgmtVpn.syncDescription',
    dialogDescription: 'network.mgmtVpn.syncDescription',
    createTitle: 'network.mgmtVpn.syncTab',
    editTitle: 'network.mgmtVpn.syncTab',
    searchPlaceholder: 'Search',
    emptyLabel: 'network.mgmtVpn.syncEmpty',
    deleteTitle: 'Delete',
    deleteMessage: 'Delete',
    deleteSelectedTitle: 'Delete',
    deleteSelectedMessage: 'Delete',
    savedMessage: 'network.mgmtVpn.saved',
    deletedMessage: 'network.mgmtVpn.deleted',
    deleteFailedMessage: 'network.mgmtVpn.deleted',
    readOnly: true,
    serverSidePagination: false,
    pagination: false,
    initialValues: {},
    fields: [],
    columns: [
      {
        id: 'result',
        label: 'network.mgmtVpn.syncResult',
        field: 'NvrResult',
        kind: 'status',
        options: MGMT_VPN_RECONCILE_RESULTS,
        value: (row, t) => {
          const result = String(row['NvrResult'] ?? '');
          return result ? t(`network.mgmtVpn.reconcileResult.${result}`) : '—';
        },
      },
      { id: 'observedAt', label: 'network.mgmtVpn.syncDate', field: 'NvrObservedAt' },
      {
        id: 'plan',
        label: 'network.mgmtVpn.syncPlan',
        field: 'NvrPlan',
        value: (row) => jsonValue(row['NvrPlan']),
      },
      {
        id: 'unregistered',
        label: 'network.mgmtVpn.syncUnregistered',
        field: 'NvrUnregistered',
        value: (row) => jsonValue(row['NvrUnregistered']),
      },
      { id: 'error', label: 'network.mgmtVpn.syncError', field: 'NvrError' },
    ],
  });
}

/** Gateway key state shown in the list: the key the gateway reported, or still waiting for it. */
export function gatewayKeyState(row: ConfigurableCrudRecord): 'reported' | 'pending' | 'none' {
  if (!asText(row['AccessGatewayAgwUUID'])) return 'none';
  return asText(row['GatewayKeyReportedAt']) || asText(row['GatewayPublicKey'])
    ? 'reported'
    : 'pending';
}

/** Create and update send the same fields; update also carries the revision (partial PUT). */
export function mgmtVpnHubPayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const rawPriority = values['priority'];
  const priorityMissing =
    rawPriority === null || rawPriority === undefined || String(rawPriority).trim() === '';
  const parsedPriority = priorityMissing ? 1 : Number(rawPriority);
  const body: ConfigurableCrudRecord = {
    name: textOrNull(values['name']),
    priority: Number.isFinite(parsedPriority) ? Math.trunc(parsedPriority) : 1,
    endpoint: textOrNull(values['endpoint']),
    publicKey: textOrNull(values['publicKey']),
    mgmtNet: textOrNull(values['mgmtNet']),
    gatewayNet: textOrNull(values['gatewayNet']),
    deviceNet: textOrNull(values['deviceNet']),
    deviceTcpPorts: listPayload(values['deviceTcpPorts'], 'port').length
      ? listPayload(values['deviceTcpPorts'], 'port')
      : null,
    excludedNets: values['excludedNets'] ?? [],
    gatewayUuid: textOrNull(values['gatewayUuid']),
    deviceUuid: textOrNull(values['deviceUuid']),
    apiAddress: textOrNull(values['apiAddress']),
    apiTlsSha256: textOrNull(values['apiTlsSha256']),
    reconcileMode: values['reconcileMode'] || 'off',
    supportNet: textOrNull(values['supportNet']),
    sstpEndpoint: textOrNull(values['sstpEndpoint']),
    sstpCaCertificate: textOrNull(values['sstpCaCertificate']),
    status: values['status'] === 'disabled' ? 'disabled' : 'active',
    notes: textOrNull(values['notes']),
  };
  return editing ? { ...body, revision: asText(values['revision']) } : body;
}

export const mgmtVpnHubConfig = defineCrud({
  endpoint: ENDPOINT,
  uuidField: 'NvhUUID',
  pageTitle: 'network.mgmtVpn.title',
  pageDescription: 'network.mgmtVpn.description',
  dialogDescription: 'network.mgmtVpn.dialogDescription',
  createTitle: 'network.mgmtVpn.new',
  editTitle: 'network.mgmtVpn.edit',
  searchPlaceholder: 'network.mgmtVpn.search',
  emptyLabel: 'network.mgmtVpn.empty',
  savedMessage: 'network.mgmtVpn.saved',
  deletedMessage: 'network.mgmtVpn.deleted',
  serverSidePagination: true,
  // Each deletion carries its own revision; a hub with live addresses is refused by the API.
  bulkDelete: 'per-row',
  deletePayload: (row) => ({ revision: asText(row['NvhRevision']) }),
  statusMode: 'string',
  activeValue: 'active',
  inactiveValue: 'disabled',
  statusOptions: MGMT_VPN_HUB_STATUS_OPTIONS,
  initialStatus: '',
  initialValues: {
    status: 'active',
    name: '',
    priority: '1',
    endpoint: '',
    publicKey: '',
    mgmtNet: '',
    gatewayNet: '',
    deviceNet: '',
    deviceTcpPorts: [22, 443, 830, 8291],
    excludedNets: [],
    gatewayUuid: '',
    deviceUuid: '',
    apiAddress: '',
    apiTlsSha256: '',
    reconcileMode: 'off',
    supportNet: '',
    sstpEndpoint: '',
    sstpCaCertificate: '',
    notes: '',
    revision: '',
  },
  payload: (values, editing) => mgmtVpnHubPayload(values, editing),
  fields: [
    {
      key: 'name',
      source: 'NvhName',
      label: 'Name',
      required: true,
      span: 1,
      placeholder: 'network.mgmtVpn.namePlaceholder',
    },
    {
      key: 'priority',
      source: 'Priority',
      fromRecord: (value, row) => String(value ?? row['NvhPriority'] ?? 1),
      label: 'network.mgmtVpn.priority',
      type: 'select',
      options: MGMT_VPN_PRIORITY_OPTIONS,
      required: true,
      span: 1,
      help: 'network.mgmtVpn.priorityHelp',
    },
    {
      key: 'endpoint',
      source: 'NvhEndpoint',
      label: 'network.mgmtVpn.endpoint',
      required: true,
      span: 1,
      placeholder: 'network.mgmtVpn.endpointPlaceholder',
      help: 'network.mgmtVpn.endpointHelp',
    },
    {
      key: 'publicKey',
      source: 'NvhPublicKey',
      label: 'network.mgmtVpn.publicKey',
      span: 1,
      help: 'network.mgmtVpn.publicKeyHelp',
    },
    {
      key: 'mgmtNet',
      source: 'NvhMgmtNet',
      label: 'network.mgmtVpn.mgmtNet',
      required: true,
      span: 1,
      placeholder: 'network.mgmtVpn.mgmtNetPlaceholder',
      help: 'network.mgmtVpn.mgmtNetHelp',
    },
    {
      key: 'gatewayNet',
      source: 'NvhGatewayNet',
      label: 'network.mgmtVpn.gatewayNet',
      required: true,
      span: 1,
      placeholder: 'network.mgmtVpn.gatewayNetPlaceholder',
      help: 'network.mgmtVpn.gatewayNetHelp',
    },
    {
      key: 'deviceNet',
      source: 'NvhDeviceNet',
      label: 'network.mgmtVpn.deviceNet',
      span: 1,
      help: 'network.mgmtVpn.deviceNetHelp',
    },
    {
      key: 'deviceTcpPorts',
      source: 'NvhDeviceTcpPorts',
      label: 'network.mgmtVpn.deviceTcpPorts',
      type: 'list',
      listItem: 'port',
      span: 1,
      help: 'network.mgmtVpn.deviceTcpPortsHelp',
    },
    {
      key: 'excludedNets',
      source: 'ExcludedNets',
      label: 'network.mgmtVpn.excludedNets',
      type: 'list',
      listItem: 'ip-cidr',
      span: 1,
      help: 'network.mgmtVpn.excludedNetsHelp',
    },
    {
      key: 'gatewayUuid',
      source: 'AccessGatewayAgwUUID',
      label: 'network.mgmtVpn.gateway',
      type: 'search-select',
      span: 1,
      help: 'network.mgmtVpn.gatewayHelp',
      remoteLookup: {
        endpoint: 'system/access-gateways',
        uuidField: 'AgwUUID',
        labelField: 'AgwName',
        selectedLabelField: 'AccessGatewayName',
        descriptionField: 'AgwKey',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'Access gateways are installed from Network > Gateways; create it there.',
    },
    {
      key: 'deviceUuid',
      source: 'NetworkDeviceNwdUUID',
      label: 'network.mgmtVpn.concentratorDevice',
      type: 'search-select',
      tab: 'network',
      span: 1,
      remoteLookup: {
        endpoint: 'system/network/devices?status=1',
        uuidField: 'NwdUUID',
        labelField: 'NwdName',
        selectedLabelField: 'NetworkDeviceName',
      },
      quickCreate: false,
      quickCreateExemptReason: 'Register platform equipment in Network > Devices first.',
    },
    {
      key: 'apiAddress',
      source: 'NvhApiAddress',
      label: 'network.mgmtVpn.apiAddress',
      tab: 'network',
      span: 1,
      placeholder: 'network.mgmtVpn.apiAddressPlaceholder',
      help: 'network.mgmtVpn.apiAddressHelp',
    },
    {
      key: 'apiTlsSha256',
      source: 'NvhApiTlsSha256',
      label: 'network.mgmtVpn.apiTlsSha256',
      tab: 'network',
      span: 1,
      placeholder: 'network.mgmtVpn.apiTlsSha256Placeholder',
      help: 'network.mgmtVpn.apiTlsSha256Help',
    },
    {
      key: 'reconcileMode',
      source: 'NvhReconcileMode',
      label: 'network.mgmtVpn.reconcileMode',
      type: 'select',
      options: MGMT_VPN_RECONCILE_MODE_OPTIONS,
      tab: 'network',
      span: 1,
      help: 'network.mgmtVpn.reconcileModeHelp',
    },
    {
      key: 'supportNet',
      source: 'NvhSupportNet',
      label: 'network.mgmtVpn.supportNet',
      tab: 'network',
      span: 1,
      placeholder: 'network.mgmtVpn.supportNetPlaceholder',
      help: 'network.mgmtVpn.supportNetHelp',
    },
    {
      key: 'sstpEndpoint',
      source: 'NvhSstpEndpoint',
      label: 'network.mgmtVpn.sstpEndpoint',
      tab: 'network',
      span: 1,
      placeholder: 'network.mgmtVpn.sstpEndpointPlaceholder',
      help: 'network.mgmtVpn.sstpEndpointHelp',
    },
    {
      key: 'sstpCaCertificate',
      source: 'NvhSstpCaCertificate',
      label: 'network.mgmtVpn.sstpCaCertificate',
      type: 'textarea',
      tab: 'network',
      span: 4,
      placeholder: 'network.mgmtVpn.sstpCaCertificatePlaceholder',
      help: 'network.mgmtVpn.sstpCaCertificateHelp',
    },
    { key: 'revision', source: 'NvhRevision', label: 'Revision', hidden: true },
    {
      key: 'notes',
      source: 'NvhNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  tabLabels: { network: 'network.mgmtVpn.concentratorTab' },
  relatedCollections: [
    {
      key: 'reconcileHistory',
      label: 'network.mgmtVpn.syncTab',
      emptyLabel: 'network.mgmtVpn.syncEmpty',
      endpoint: (parentUUID) => `system/network/mgmt-vpn/hubs/${parentUUID}/reconcile`,
      deleteEndpoint: () => '',
      uuidField: 'NvrUUID',
      initialValues: {},
      fields: [],
      columns: [],
      config: (parentUUID) => reconcileHistoryConfig(parentUUID),
    },
  ],
  columns: [
    {
      id: 'name',
      label: 'Name',
      field: 'NvhName',
      kind: 'identity',
      uuidField: 'NvhUUID',
      detail: (row) => asText(row['NvhEndpoint']),
    },
    {
      id: 'priority',
      label: 'network.mgmtVpn.priority',
      field: 'Priority',
      kind: 'number',
      value: (row) => {
        const p = row['Priority'] ?? row['NvhPriority'];
        return p === null || p === undefined || p === '' ? '1' : String(p);
      },
    },
    { id: 'mgmtNet', label: 'network.mgmtVpn.mgmtNet', field: 'NvhMgmtNet' },
    { id: 'gatewayNet', label: 'network.mgmtVpn.gatewayNet', field: 'NvhGatewayNet' },
    {
      id: 'gateway',
      label: 'network.mgmtVpn.gateway',
      field: 'AccessGatewayName',
      value: (row, t) =>
        asText(row['AccessGatewayName'])
          ? asText(row['AccessGatewayName'])
          : t('network.mgmtVpn.noGateway'),
    },
    {
      id: 'gatewayKey',
      label: 'network.mgmtVpn.gatewayKey',
      field: 'GatewayKeyReportedAt',
      value: (row, t) => t(`network.mgmtVpn.gatewayKeyState.${gatewayKeyState(row)}`),
    },
    { id: 'addresses', label: 'network.mgmtVpn.addresses', field: 'AddressCount', kind: 'number' },
    { id: 'owners', label: 'network.mgmtVpn.owners', field: 'OwnerCount', kind: 'number' },
    {
      id: 'status',
      label: 'Status',
      field: 'NvhStatus',
      kind: 'status',
      options: MGMT_VPN_HUB_STATUS_OPTIONS,
      chipClass: (value) => (value === 'active' ? 'chip-success' : 'chip-skipped'),
    },
  ],
});

@Component({
  selector: 'app-network-mgmt-vpn-hubs',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class NetworkMgmtVpnHubsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  protected override errorMessage(error: unknown): string {
    return mgmtVpnErrorMessage(error) ?? super.errorMessage(error);
  }

  constructor() {
    super(mgmtVpnHubConfig);
  }
}
