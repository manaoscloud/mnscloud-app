import { Component, DestroyRef, computed, inject, resource } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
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
import { injectIspAccountApi } from '../../../shared/isp/isp-account-context';
import {
  DEFAULT_SIGNAL_THRESHOLDS,
  SignalThresholds,
  downCauseLabel,
  finiteNumber,
  formatOpticalDbm,
  onlineChipClass,
  onlineLabelKey,
  openAccessDiagnoseDialog,
  openAccessServiceDetailDialog,
  rxSignalChipClass,
} from './access-service-assurance';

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

interface ServicesConfigDeps {
  can: (permission: string) => boolean;
  thresholds: () => SignalThresholds;
  openDetail: (row: ConfigurableCrudRecord, tab: 0 | 1 | 2) => Promise<void>;
  openDiagnose: (row: ConfigurableCrudRecord) => Promise<void>;
}

function rowThresholds(
  row: ConfigurableCrudRecord,
  fallback: SignalThresholds,
): SignalThresholds {
  const warn = finiteNumber(row['IstRxWarnDbm'] ?? row['rxWarnDbm']);
  const critical = finiteNumber(row['IstRxCriticalDbm'] ?? row['rxCriticalDbm']);
  return {
    warn: warn ?? fallback.warn,
    critical: critical ?? fallback.critical,
  };
}

function servicesConfig(deps: ServicesConfigDeps) {
  const canDiagnose = () => deps.can('tenant.isp.access.diagnose');
  const canProvision = () => deps.can('tenant.isp.access.provision');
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
      {
        id: 'serial',
        label: 'Serial',
        field: 'NxsSerial',
        uuidField: 'NxsUUID',
        kind: 'identity',
        rowAction: 'detail',
      },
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
        id: 'online',
        label: 'isp.access.onlineColumn',
        field: 'NxsOnline',
        kind: 'status',
        value: (row) => onlineLabelKey(row['NxsOnline']),
        chipClass: (value) => onlineChipClass(value),
      },
      {
        id: 'rx',
        label: 'isp.access.rxColumn',
        field: 'NxsLastRxPower',
        kind: 'status',
        value: (row) => formatOpticalDbm(row['NxsLastRxPower']),
        chipClass: (value, row) => rxSignalChipClass(value, rowThresholds(row, deps.thresholds())),
      },
      {
        id: 'lastDownCause',
        label: 'isp.access.lastDownCause',
        field: 'NxsLastDownCause',
        value: (row, translate) => downCauseLabel(row['NxsLastDownCause'], translate),
      },
      {
        id: 'tx',
        label: 'isp.access.txColumn',
        field: 'NxsLastTxPower',
        optional: true,
        value: (row) => formatOpticalDbm(row['NxsLastTxPower']),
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
      {
        key: 'detail',
        label: 'isp.access.details',
        icon: 'visibility',
        run: (row) => deps.openDetail(row, 0),
      },
      {
        key: 'signal',
        label: 'isp.access.signalTab',
        icon: 'show_chart',
        inline: true,
        run: (row) => deps.openDetail(row, 1),
      },
      {
        key: 'alarms',
        label: 'isp.access.alarmsTab',
        icon: 'notifications_active',
        run: (row) => deps.openDetail(row, 2),
      },
      {
        key: 'diagnose',
        label: 'isp.access.diagnose',
        icon: 'auto_awesome',
        inline: true,
        visible: (row) => canDiagnose() && notRemoved(row),
        run: (row) => deps.openDiagnose(row),
      },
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
        visible: (row) => deps.can('tenant.isp.access.deprovision') && notRemoved(row),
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
  private readonly auth = inject(AuthService);

  private readonly settingsResource = resource<SignalThresholds, boolean>({
    defaultValue: DEFAULT_SIGNAL_THRESHOLDS,
    params: () =>
      hasEffectivePermission(this.auth.user()?.permissions ?? [], 'tenant.isp.settings.read'),
    loader: async ({ params: allowed }) => {
      if (!allowed) return DEFAULT_SIGNAL_THRESHOLDS;
      try {
        const response = await this.api.get<{ data?: { item?: Record<string, unknown> } }>(
          'isp/settings',
          { silent: true },
        );
        const item = response?.data?.item ?? {};
        return {
          warn: finiteNumber(item['IstRxWarnDbm']) ?? DEFAULT_SIGNAL_THRESHOLDS.warn,
          critical: finiteNumber(item['IstRxCriticalDbm']) ?? DEFAULT_SIGNAL_THRESHOLDS.critical,
        };
      } catch {
        return DEFAULT_SIGNAL_THRESHOLDS;
      }
    },
  });

  private readonly thresholds = computed<SignalThresholds>(() =>
    this.settingsResource.hasValue() ? this.settingsResource.value() : DEFAULT_SIGNAL_THRESHOLDS,
  );

  constructor() {
    const auth = inject(AuthService);
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    const scopedApi = injectIspAccountApi('isp/access-services');
    const can = (permission: string) =>
      hasEffectivePermission(auth.user()?.permissions ?? [], permission);
    let readThresholds = () => DEFAULT_SIGNAL_THRESHOLDS;

    super(
      servicesConfig({
        can,
        thresholds: () => readThresholds(),
        openDetail: (row, tab) =>
          openAccessServiceDetailDialog(dialog, destroyRef, {
            serviceUUID: uuidOf(row),
            row,
            api: scopedApi,
            canDiagnose: can('tenant.isp.access.diagnose'),
            thresholds: readThresholds(),
            initialTab: tab,
          }),
        openDiagnose: (row) =>
          openAccessDiagnoseDialog(dialog, destroyRef, {
            serviceUUID: uuidOf(row),
            row,
            api: scopedApi,
          }),
      }),
    );

    readThresholds = () => this.thresholds();
  }
}
