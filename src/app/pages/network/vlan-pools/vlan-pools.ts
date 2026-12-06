import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const PURPOSES = [
  { value: 'subscriber', label: 'Subscriber' },
  { value: 'service', label: 'Service' },
  { value: 'partner', label: 'Partner' },
];

const deviceLookup = {
  endpoint: 'network/devices?status=1',
  uuidField: 'NwdUUID',
  labelField: 'NwdName',
};

const config = defineCrud({
  endpoint: 'network/vlan-pools',
  uuidField: 'NvpUUID',
  serverSidePagination: true,
  serverSideSorting: true,
  deletePayload: (row) => ({ revision: Number(row['NvpRevision']) }),
  pageTitle: 'VLAN pools',
  pageDescription:
    'Ranges of VLANs reserved on a device for subscribers, services or partners, used to place each access on its own VLAN.',
  createTitle: 'New VLAN pool',
  editTitle: 'Edit VLAN pool',
  bulkDelete: 'per-row',
  initialValues: {
    status: 1,
    name: '',
    deviceUuid: '',
    purpose: 'subscriber',
    outerVlan: '',
    vlanStart: '',
    vlanEnd: '',
    notes: '',
  },
  columns: [
    { id: 'name', label: 'Name', field: 'NvpName', uuidField: 'NvpUUID', kind: 'identity' },
    {
      id: 'device',
      label: 'Device',
      field: 'NetworkDeviceNwdUUID',
      lookupKey: 'deviceUuid',
    },
    { id: 'purpose', label: 'Purpose', field: 'NvpPurpose', options: PURPOSES },
    {
      id: 'range',
      label: 'VLAN range',
      field: 'NvpVlanStart',
      value: (row) => `${row['NvpVlanStart'] ?? '-'}–${row['NvpVlanEnd'] ?? '-'}`,
    },
    { id: 'outer', label: 'Outer VLAN', field: 'NvpOuterVlan', kind: 'number' },
    { id: 'status', label: 'Status', field: 'NvpStatus', kind: 'status' },
  ],
  fields: [
    { key: 'revision', source: 'NvpRevision', label: 'Revision', type: 'number', hidden: true },
    { key: 'status', source: 'NvpStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'NvpName', label: 'Name', required: true, span: 1 },
    {
      key: 'deviceUuid',
      source: 'NetworkDeviceNwdUUID',
      label: 'Device',
      type: 'search-select',
      required: true,
      remoteLookup: deviceLookup,
      quickCreate: false,
      quickCreateExemptReason: 'Devices are managed in Network › Inventory.',
      span: 1,
    },
    {
      key: 'purpose',
      source: 'NvpPurpose',
      label: 'Purpose',
      type: 'select',
      options: PURPOSES,
      required: true,
      span: 1,
    },
    {
      key: 'vlanStart',
      source: 'NvpVlanStart',
      label: 'First VLAN',
      type: 'number',
      required: true,
      positive: true,
      help: 'network.vlanPoolRangeHelp',
      span: 1,
    },
    {
      key: 'vlanEnd',
      source: 'NvpVlanEnd',
      label: 'Last VLAN',
      type: 'number',
      required: true,
      positive: true,
      span: 1,
    },
    {
      key: 'outerVlan',
      source: 'NvpOuterVlan',
      label: 'Outer VLAN',
      type: 'number',
      positive: true,
      help: 'network.vlanPoolOuterHelp',
      span: 1,
    },
    {
      key: 'notes',
      source: 'NvpNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  payload: (values, editing) => ({
    ...(editing ? { revision: Number(values['revision']) } : {}),
    deviceUuid: values['deviceUuid'],
    name: values['name'],
    purpose: values['purpose'],
    outerVlan:
      values['outerVlan'] === '' || values['outerVlan'] == null
        ? null
        : Number(values['outerVlan']),
    vlanStart: Number(values['vlanStart']),
    vlanEnd: Number(values['vlanEnd']),
    status: Number(values['status']),
    notes: values['notes'] || null,
  }),
});

@Component({
  selector: 'app-network-vlan-pools',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class NetworkVlanPoolsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
