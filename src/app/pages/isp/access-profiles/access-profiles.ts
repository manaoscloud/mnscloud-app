import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const VENDOR_TYPES = [
  { value: 'huawei_olt', label: 'Huawei OLT' },
  { value: 'zte_olt', label: 'ZTE OLT' },
  { value: 'datacom_dmos', label: 'Datacom DmOS' },
  { value: 'vsol_olt', label: 'V-SOL OLT' },
  { value: 'mns_simulator', label: 'MNSCloud simulator' },
];

const MODES = [
  { value: 'bridge', label: 'Bridge' },
  { value: 'router', label: 'Router' },
  { value: 'router_wifi', label: 'Router with Wi-Fi' },
];

const VLAN_POLICIES = [
  { value: 'pool', label: 'VLAN pool' },
  { value: 'fixed', label: 'Fixed VLAN' },
];

const isPool = ({ values }: { values: ConfigurableCrudRecord }) =>
  String(values['vlanPolicy']) === 'pool';
const isFixed = ({ values }: { values: ConfigurableCrudRecord }) =>
  String(values['vlanPolicy']) === 'fixed';

const config = defineCrud({
  endpoint: 'isp/access-profiles',
  uuidField: 'NapUUID',
  serverSidePagination: true,
  serverSideSorting: true,
  deletePayload: (row) => ({ revision: Number(row['NapRevision']) }),
  pageTitle: 'Access profiles',
  pageDescription:
    'How an ONU is set up on the OLT: vendor, mode, line and service profiles and the VLAN each subscriber gets.',
  createTitle: 'New access profile',
  editTitle: 'Edit access profile',
  bulkDelete: 'per-row',
  initialValues: {
    status: 1,
    name: '',
    vendorType: 'huawei_olt',
    mode: 'bridge',
    lineProfile: '',
    serviceProfile: '',
    vlanPolicy: 'pool',
    vlanPoolUUID: '',
    fixedVlan: '',
    notes: '',
  },
  columns: [
    { id: 'name', label: 'Name', field: 'NapName', uuidField: 'NapUUID', kind: 'identity' },
    { id: 'vendor', label: 'Vendor', field: 'NapVendorType', options: VENDOR_TYPES },
    { id: 'mode', label: 'Mode', field: 'NapMode', options: MODES },
    { id: 'line', label: 'Line profile', field: 'NapLineProfile', translateValue: false },
    {
      id: 'service',
      label: 'Service profile',
      field: 'NapServiceProfile',
      translateValue: false,
      optional: true,
    },
    { id: 'policy', label: 'VLAN policy', field: 'NapVlanPolicy', options: VLAN_POLICIES },
    { id: 'fixed', label: 'Fixed VLAN', field: 'NapFixedVlan', kind: 'number', optional: true },
    { id: 'status', label: 'Status', field: 'NapStatus', kind: 'status' },
  ],
  fields: [
    { key: 'revision', source: 'NapRevision', label: 'Revision', type: 'number', hidden: true },
    { key: 'status', source: 'NapStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'NapName', label: 'Name', required: true, span: 1 },
    {
      key: 'vendorType',
      source: 'NapVendorType',
      label: 'Vendor',
      type: 'select',
      options: VENDOR_TYPES,
      translateOptions: false,
      required: true,
      span: 1,
    },
    {
      key: 'mode',
      source: 'NapMode',
      label: 'Mode',
      type: 'select',
      options: MODES,
      required: true,
      help: 'isp.accessModeHelp',
      span: 1,
    },
    {
      key: 'lineProfile',
      source: 'NapLineProfile',
      label: 'Line profile',
      required: true,
      help: 'isp.accessProfileNameHelp',
      span: 1,
    },
    {
      key: 'serviceProfile',
      source: 'NapServiceProfile',
      label: 'Service profile',
      help: 'isp.accessProfileNameHelp',
      span: 1,
    },
    {
      key: 'vlanPolicy',
      source: 'NapVlanPolicy',
      label: 'VLAN policy',
      type: 'select',
      options: VLAN_POLICIES,
      required: true,
      help: 'isp.accessVlanPolicyHelp',
      span: 1,
    },
    {
      key: 'vlanPoolUUID',
      source: 'NetworkVlanPoolNvpUUID',
      label: 'VLAN pool',
      type: 'search-select',
      requiredWhen: isPool,
      hiddenWhen: (context) => !isPool(context),
      remoteLookup: {
        endpoint: 'network/vlan-pools?status=1',
        uuidField: 'NvpUUID',
        labelField: 'NvpName',
      },
      quickCreate: false,
      quickCreateExemptReason: 'VLAN pools are managed in Network › VLAN pools.',
      span: 1,
    },
    {
      key: 'fixedVlan',
      source: 'NapFixedVlan',
      label: 'Fixed VLAN',
      type: 'number',
      positive: true,
      requiredWhen: isFixed,
      hiddenWhen: (context) => !isFixed(context),
      span: 1,
    },
    {
      key: 'notes',
      source: 'NapNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  payload: (values, editing) => {
    const pool = String(values['vlanPolicy']) === 'pool';
    return {
      ...(editing ? { revision: Number(values['revision']) } : {}),
      name: values['name'],
      vendorType: values['vendorType'],
      mode: values['mode'],
      lineProfile: values['lineProfile'],
      serviceProfile: values['serviceProfile'] || null,
      vlanPolicy: values['vlanPolicy'],
      ...(pool
        ? { vlanPoolUUID: values['vlanPoolUUID'] }
        : { fixedVlan: Number(values['fixedVlan']) }),
      status: Number(values['status']),
      notes: values['notes'] || null,
    };
  },
});

@Component({
  selector: 'app-isp-access-profiles',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspAccessProfilesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
