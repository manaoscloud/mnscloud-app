import { Component, inject } from '@angular/core';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const STATES = [
  { value: 'pending', label: 'Pending' },
  { value: 'applying', label: 'Applying' },
  { value: 'active', label: 'Active' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'failed', label: 'Failed' },
  { value: 'drift', label: 'Out of sync' },
  { value: 'removed', label: 'Removed' },
];

const JOB_STATES = [
  { value: 'queued', label: 'Queued' },
  { value: 'running', label: 'Running' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'failed', label: 'Failed' },
];

const OPERATIONS = [
  { value: 'provision', label: 'Authorization' },
  { value: 'deprovision', label: 'Removal' },
  { value: 'admin_state', label: 'Block or unblock' },
  { value: 'reboot', label: 'Reboot' },
  { value: 'status', label: 'Signal reading' },
];

/** Chip palette of the access service states. */
export function accessStateChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'active':
      return 'chip-success';
    case 'blocked':
      return 'chip-warning';
    case 'failed':
    case 'drift':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
}

const uuidOf = (row: ConfigurableCrudRecord) => String(row['NxsUUID']);
const revisionOf = (row: ConfigurableCrudRecord) => Number(row['NxsRevision']);
const desiredOf = (row: ConfigurableCrudRecord) => String(row['NxsDesiredState'] ?? '');

const optionLabel = (
  options: readonly { value: string; label: string }[],
  value: unknown,
  translate: (key: string) => string,
) => {
  const option = options.find((item) => item.value === String(value ?? ''));
  return option ? translate(option.label) : String(value ?? '');
};

const deviceLookup = {
  endpoint: 'network/devices?status=1',
  uuidField: 'NwdUUID',
  labelField: 'NwdName',
};

const reasonField: ConfigurableCrudField = {
  key: 'reason',
  label: 'Reason',
  type: 'textarea',
  required: true,
  span: 4,
  rows: 4,
};

/** One-shot dialog posting to `isp/access-services/:uuid/<action>` with the row revision and a reason. */
function reasonForm(
  row: ConfigurableCrudRecord,
  spec: {
    action: string;
    title: string;
    description: string;
    savedMessage: string;
    extra?: ConfigurableCrudRecord;
  },
): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: `isp/access-services/${uuidOf(row)}/${spec.action}`,
    uuidField: 'NxsUUID',
    pageTitle: spec.title,
    pageDescription: spec.description,
    createTitle: spec.title,
    dialogDescription: spec.description,
    savedMessage: spec.savedMessage,
    statusFilter: false,
    canEdit: false,
    canDelete: false,
    columns: [],
    initialValues: { reason: '' },
    fields: [reasonField],
    payload: (values) => ({
      revision: revisionOf(row),
      ...(spec.extra ?? {}),
      reason: values['reason'],
    }),
  });
}

const diagnoseAction = (
  key: 'status' | 'reboot',
  icon: string,
  can: () => boolean,
  messages: { label: string; saved: string; confirm?: { message: string; confirmLabel: string } },
): ConfigurableCrudRowAction => ({
  key,
  label: messages.label,
  icon,
  visible: (row) => can() && String(row['NxsAppliedState']) !== 'removed',
  request: {
    method: 'post',
    endpoint: (row) => `isp/access-services/${uuidOf(row)}/${key}`,
    body: () => ({}),
    successMessage: messages.saved,
    ...(messages.confirm ? { confirm: { title: messages.label, ...messages.confirm } } : {}),
  },
});

function servicesConfig(can: (permission: string) => boolean) {
  const canDiagnose = () => can('tenant.isp.access.diagnose');
  const canProvision = () => can('tenant.isp.access.provision');
  const notRemoved = (row: ConfigurableCrudRecord) => String(row['NxsAppliedState']) !== 'removed';
  return defineCrud({
    endpoint: 'isp/access-services',
    uuidField: 'NxsUUID',
    serverSidePagination: true,
    serverSideSorting: true,
    pageTitle: 'Access services',
    pageDescription:
      'ONUs already authorized to a subscription: applied state, optical signal, VLAN and the last operation sent to the OLT.',
    createTitle: 'Access service',
    editTitle: 'Access service',
    statusFilter: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    // crud-bulk-delete-exempt: Services leave through Deauthorize, which confirms and removes the ONU from the OLT.
    bulkDelete: false,
    listFilters: [
      {
        key: 'subscription',
        label: 'Subscription',
        paramKey: 'subscription',
        type: 'search-select',
        span: 1,
        remoteLookup: {
          endpoint: 'isp/subscriptions',
          uuidField: 'IsbUUID',
          labelField: 'IsbID',
          descriptionField: 'CustomerName',
        },
      },
      {
        key: 'device',
        label: 'Device',
        paramKey: 'device',
        type: 'search-select',
        span: 1,
        remoteLookup: deviceLookup,
      },
      {
        key: 'state',
        label: 'State',
        paramKey: 'state',
        type: 'select',
        span: 1,
        options: STATES,
        emptyLabel: 'All',
      },
    ],
    initialValues: {},
    columns: [
      { id: 'serial', label: 'Serial', field: 'NxsSerial', uuidField: 'NxsUUID', kind: 'identity' },
      { id: 'subscription', label: 'Subscription', field: 'IsbID', translateValue: false },
      { id: 'profile', label: 'Access profile', field: 'NapName', translateValue: false },
      { id: 'pon', label: 'PON', field: 'NdiName', translateValue: false },
      { id: 'vlan', label: 'VLAN', field: 'Vlan', kind: 'number' },
      {
        id: 'state',
        label: 'Applied state',
        field: 'NxsAppliedState',
        kind: 'status',
        options: STATES,
        chipClass: accessStateChipClass,
      },
      {
        id: 'signal',
        label: 'Signal Rx/Tx (dBm)',
        field: 'NxsLastRxPower',
        value: (row) => {
          const rx = row['NxsLastRxPower'];
          const tx = row['NxsLastTxPower'];
          return rx == null && tx == null ? '-' : `${rx ?? '-'} / ${tx ?? '-'}`;
        },
      },
      {
        id: 'job',
        label: 'Last operation',
        field: 'lastJob',
        value: (row, translate) => {
          const job = row['lastJob'] as ConfigurableCrudRecord | null | undefined;
          if (!job) return '-';
          return `${optionLabel(OPERATIONS, job['NpjOperation'], translate)} · ${optionLabel(
            JOB_STATES,
            job['NpjState'],
            translate,
          )}`;
        },
      },
    ],
    fields: [],
    rowActions: [
      diagnoseAction('status', 'network_check', canDiagnose, {
        label: 'Read signal',
        saved: 'isp.accessStatusSaved',
      }),
      diagnoseAction('reboot', 'restart_alt', canDiagnose, {
        label: 'Reboot ONU',
        saved: 'isp.accessRebootSaved',
        confirm: { message: 'isp.accessRebootConfirm', confirmLabel: 'Reboot ONU' },
      }),
      {
        key: 'block',
        label: 'Block (L2)',
        icon: 'block',
        visible: (row) => canProvision() && desiredOf(row) !== 'down' && notRemoved(row),
        form: (row) =>
          reasonForm(row, {
            action: 'admin',
            title: 'Block (L2)',
            description: 'isp.accessBlockDescription',
            savedMessage: 'isp.accessBlockSaved',
            extra: { state: 'down' },
          }),
      },
      {
        key: 'unblock',
        label: 'Unblock (L2)',
        icon: 'lock_open',
        visible: (row) => canProvision() && desiredOf(row) === 'down' && notRemoved(row),
        form: (row) =>
          reasonForm(row, {
            action: 'admin',
            title: 'Unblock (L2)',
            description: 'isp.accessUnblockDescription',
            savedMessage: 'isp.accessUnblockSaved',
            extra: { state: 'up' },
          }),
      },
      {
        key: 'deprovision',
        label: 'Deauthorize',
        icon: 'link_off',
        visible: (row) => can('tenant.isp.access.deprovision') && notRemoved(row),
        form: (row) =>
          reasonForm(row, {
            action: 'deprovision',
            title: 'Deauthorize',
            description: 'isp.accessDeprovisionDescription',
            savedMessage: 'isp.accessDeprovisionSaved',
          }),
      },
    ],
  });
}

@Component({
  selector: 'app-isp-access-services',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspAccessServicesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    super(
      servicesConfig((permission) =>
        hasEffectivePermission(auth.user()?.permissions ?? [], permission),
      ),
    );
  }
}
