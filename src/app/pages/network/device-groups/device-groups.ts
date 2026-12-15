import { Component } from '@angular/core';

import { injectPlatformScope } from '../../../core/scope/route-scope';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRelatedCollection,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { enumColumn, formText, injectNetworkPermission, networkBase } from '../network-options';

/** Group currently open in the form (members are added to it), or null. */
type CurrentGroup = () => ConfigurableCrudRecord | null;

function sameUUID(left: unknown, right: unknown): boolean {
  const a = formText(left)?.toLowerCase() ?? '';
  return Boolean(a) && a === (formText(right)?.toLowerCase() ?? '');
}

/**
 * Whether a device fits the boundary of a group: a customer group only takes devices of that
 * customer's sites; an own-infrastructure group only takes devices outside customer sites (no site
 * counts as own). UX only: the API refuses the rest (422 NETWORK_DEVICE_GROUP_BOUNDARY).
 */
export function deviceInGroupBoundary(
  group: ConfigurableCrudRecord | null,
  device: ConfigurableCrudRecord,
): boolean {
  if (!group) return true;
  const customer = formText(group['RegCustomerRcuUUID']);
  if (customer) {
    return device['SiteKind'] === 'customer' && sameUUID(device['RegCustomerRcuUUID'], customer);
  }
  return device['SiteKind'] !== 'customer';
}

/** Customer of the group, or "own infrastructure" when the group has none. */
export function groupBoundaryLabel(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  return formText(row['RegCustomerRcuUUID'])
    ? String(row['CustomerName'] ?? '')
    : translate('network.deviceGroup.ownInfrastructure');
}

/**
 * Device lookup of the member form: a customer group asks the API only for that customer's devices
 * (`customerUUID`); an own-infrastructure group lists every device and the boundary filter below
 * hides customer sites. `accept` stays as the safety net in both cases.
 */
export function memberDeviceLookupEndpoint(
  base: string,
  group: ConfigurableCrudRecord | null,
): string {
  const customer = formText(group?.['RegCustomerRcuUUID']);
  return `${base}/devices?status=1${customer ? `&customerUUID=${encodeURIComponent(customer)}` : ''}`;
}

const MEMBER_COLUMNS: ConfigurableCrudConfig['columns'] = [
  {
    id: 'device',
    label: 'network.deviceGroup.device',
    field: 'NwdName',
    kind: 'identity',
    uuidField: 'NetworkDeviceNwdUUID',
  },
  enumColumn(
    { id: 'class', label: 'network.deviceClassLabel', field: 'NwdDeviceClass' },
    'network.deviceClass',
  ),
  { id: 'model', label: 'Model', field: 'NwdModel' },
  { id: 'osVersion', label: 'network.osVersion', field: 'NwdOsVersion' },
  { id: 'site', label: 'network.site', field: 'SiteName' },
  enumColumn({ id: 'path', label: 'network.pathLabel', field: 'NwdNetworkPath' }, 'network.path'),
  {
    id: 'remoteSupport',
    label: 'network.remoteSupport.column',
    field: 'NwdRemoteSupportEnabled',
    value: (row, t) =>
      t(
        Number(row['NwdRemoteSupportEnabled'] ?? 0) === 1
          ? 'network.remoteSupport.on'
          : 'network.remoteSupport.off',
      ),
  },
];

/** Members of one group: add (write) and remove (write); no edit, no address, no credential. */
export function memberCollectionConfig(
  base: string,
  groupUUID: string,
  canWrite: boolean,
  group: CurrentGroup,
): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: `${base}/device-groups/${groupUUID}/members`,
    uuidField: 'NdmUUID',
    pageTitle: 'network.deviceGroup.members',
    pageDescription: 'network.deviceGroup.memberDialogDescription',
    createTitle: 'network.deviceGroup.addMember',
    editTitle: 'network.deviceGroup.addMember',
    // Header action buttons have a fixed width: the short label fits beside Refresh.
    createLabel: 'network.deviceGroup.addMemberButtonShort',
    createTooltip: 'network.deviceGroup.addMemberShort',
    dialogDescription: 'network.deviceGroup.memberDialogDescription',
    emptyLabel: 'network.deviceGroup.noMembers',
    savedMessage: 'network.deviceGroup.memberAdded',
    deletedMessage: 'network.deviceGroup.memberRemoved',
    serverSidePagination: true,
    statusFilter: false,
    bulkDelete: 'per-row',
    canCreate: canWrite,
    canEdit: false,
    canDelete: canWrite,
    initialValues: { deviceUUID: '' },
    fields: [
      {
        key: 'deviceUUID',
        payloadKey: 'deviceUUID',
        source: 'NetworkDeviceNwdUUID',
        label: 'network.deviceGroup.device',
        type: 'search-select',
        required: true,
        span: 1,
        help: 'network.deviceGroup.deviceHelp',
        quickCreate: false,
        quickCreateExemptReason:
          'A member is an existing device of the group boundary; devices are created in Network › Inventory.',
        remoteLookup: {
          endpoint: memberDeviceLookupEndpoint(base, group()),
          uuidField: 'NwdUUID',
          labelField: 'NwdName',
          descriptionField: 'SiteName',
          accept: (device) => deviceInGroupBoundary(group(), device),
        },
      },
    ],
    columns: MEMBER_COLUMNS,
    payload: (values) => ({ deviceUUID: formText(values['deviceUUID']) }),
  });
}

function memberCollection(
  base: string,
  canWrite: boolean,
  group: CurrentGroup,
): ConfigurableCrudRelatedCollection {
  const endpoint = (groupUUID: string) => `${base}/device-groups/${groupUUID}/members`;
  return {
    key: 'members',
    label: 'network.deviceGroup.members',
    emptyLabel: 'network.deviceGroup.noMembers',
    endpoint,
    deleteEndpoint: (groupUUID, row) =>
      `${endpoint(groupUUID)}/${String(row['NetworkDeviceNwdUUID'] ?? '')}`,
    uuidField: 'NdmUUID',
    initialValues: {},
    fields: [],
    columns: [],
    // Config form (like the device credentials): the rights follow tenant.network.devices.write.
    config: (groupUUID) => memberCollectionConfig(base, groupUUID, canWrite, group),
  };
}

/**
 * Device access groups (Rede › Equipamentos › Grupos): a named set of devices of one boundary (a
 * customer, or the own infrastructure) that a remote support session uses as its AI scope. The
 * customer is fixed at creation; members never show an address or a credential.
 */
export function deviceGroupConfig(
  platform: boolean,
  can: (permission: string) => boolean,
  group: CurrentGroup = () => null,
): ConfigurableCrudConfig {
  const base = networkBase(platform);
  const canWrite = can('tenant.network.devices.write');
  return defineCrud({
    endpoint: `${base}/device-groups`,
    uuidField: 'NdgUUID',
    pageTitle: platform ? 'network.deviceGroup.platformTitle' : 'network.deviceGroup.title',
    pageDescription: platform
      ? 'network.deviceGroup.platformDescription'
      : 'network.deviceGroup.description',
    createTitle: 'network.deviceGroup.new',
    editTitle: 'network.deviceGroup.edit',
    dialogDescription: 'network.deviceGroup.dialogDescription',
    searchPlaceholder: 'network.deviceGroup.search',
    emptyLabel: 'network.deviceGroup.empty',
    deleteTitle: 'network.deviceGroup.delete',
    deleteMessage: 'network.deviceGroup.deleteMessage',
    savedMessage: 'network.deviceGroup.saved',
    deletedMessage: 'network.deviceGroup.deleted',
    deleteFailedMessage: 'network.deviceGroup.deleteFailed',
    serverSidePagination: true,
    bulkDelete: 'per-row',
    deletePayload: (row) => ({ revision: row['NdgRevision'] }),
    canCreate: canWrite,
    canEdit: canWrite,
    canDelete: can('tenant.network.devices.delete'),
    initialValues: { name: '', customerUUID: '', description: '', revision: null },
    fields: [
      { key: 'revision', source: 'NdgRevision', label: 'Revision', type: 'number', hidden: true },
      { key: 'name', source: 'NdgName', label: 'Name', required: true, span: 1 },
      {
        key: 'customerUUID',
        source: 'RegCustomerRcuUUID',
        label: 'Customer',
        type: 'search-select',
        span: 1,
        // Platform groups never have a customer (platform sites have none).
        hidden: platform,
        // The boundary is fixed at creation (409 NETWORK_DEVICE_GROUP_BOUNDARY_IMMUTABLE).
        disabledWhen: ({ editing }) => editing,
        help: 'network.deviceGroup.customerHelp',
        remoteLookup: {
          endpoint: 'registry/customers?status=1',
          uuidField: 'CustomerUUID',
          labelField: 'Name',
          selectedLabelField: 'CustomerName',
        },
      },
      // business-description: what the group covers, shown to technicians choosing a session scope.
      {
        key: 'description',
        source: 'NdgDescription',
        label: 'Description',
        type: 'textarea',
        span: 4,
        rows: 4,
      },
    ],
    columns: [
      { id: 'name', label: 'Name', kind: 'identity', field: 'NdgName', uuidField: 'NdgUUID' },
      ...(platform
        ? []
        : [
            {
              id: 'customer',
              label: 'Customer',
              field: 'CustomerName',
              sortable: false,
              value: groupBoundaryLabel,
            },
          ]),
      {
        id: 'members',
        label: 'network.deviceGroup.members',
        field: 'MemberCount',
        kind: 'number' as const,
      },
      { id: 'description', label: 'Description', field: 'NdgDescription', optional: true },
    ],
    // The customer goes only on create: it never changes afterwards.
    payload: (values, editing) => ({
      ...(editing ? { revision: Number(values['revision']) } : {}),
      name: formText(values['name']),
      description: formText(values['description']),
      ...(editing || platform ? {} : { customerUUID: formText(values['customerUUID']) }),
    }),
    relatedCollections: [memberCollection(base, canWrite, group)],
  });
}

@Component({
  selector: 'app-network-device-groups',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class NetworkDeviceGroupsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const platform = injectPlatformScope();
    const holder: { page: NetworkDeviceGroupsPage | null } = { page: null };
    super(
      deviceGroupConfig(
        platform,
        injectNetworkPermission(platform),
        () => holder.page?.editingRecord() ?? null,
      ),
    );
    holder.page = this;
  }
}
