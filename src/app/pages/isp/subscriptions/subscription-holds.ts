import { Component, inject } from '@angular/core';
import { CONFIGURABLE_CRUD_EMBEDDED } from '../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { ConfigurableCrudEmbeddedCollection } from '../../../shared/crud/configurable-crud/configurable-crud-embedded-collection';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudColumn,
  ConfigurableCrudConfig,
  ConfigurableCrudRecord,
  ConfigurableCrudRelatedCollection,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import {
  NOTICE_MANUAL_DELIVERY_CHANNELS,
  openNoticeDeliveryDialog,
} from './notice-delivery-dialog';

export const HOLD_REASONS = [
  { value: 'customer_request', label: 'isp.hold.reason.customer_request' },
  { value: 'billing', label: 'isp.hold.reason.billing' },
  { value: 'fraud_abuse', label: 'isp.hold.reason.fraud_abuse' },
  { value: 'legal_order', label: 'isp.hold.reason.legal_order' },
  { value: 'technical', label: 'isp.hold.reason.technical' },
  { value: 'other', label: 'isp.hold.reason.other' },
] as const;

export const HOLD_LAYERS = [
  { value: 'access', label: 'isp.hold.layer.access' },
  { value: 'access_l2', label: 'isp.hold.layer.access_l2' },
] as const;

export const HOLD_STATES = [
  { value: 'scheduled', label: 'isp.hold.state.scheduled' },
  { value: 'active', label: 'isp.hold.state.active' },
  { value: 'released', label: 'isp.hold.state.released' },
  { value: 'cancelled', label: 'isp.hold.state.cancelled' },
] as const;

export const HOLD_EFFECT_STATES = [
  { value: 'applied', label: 'isp.hold.effect.applied' },
  { value: 'pending', label: 'isp.hold.effect.pending' },
  { value: 'failed', label: 'isp.hold.effect.failed' },
] as const;

export const NOTICE_KINDS = [
  { value: 'billing_notice', label: 'isp.notice.kind.billing_notice' },
  { value: 'hold_started', label: 'isp.notice.kind.hold_started' },
  { value: 'hold_released', label: 'isp.notice.kind.hold_released' },
  { value: 'suspension_requested', label: 'isp.notice.kind.suspension_requested' },
] as const;

export const NOTICE_EMAIL_STATES = [
  { value: 'pending', label: 'isp.notice.emailState.pending' },
  { value: 'sent', label: 'isp.notice.emailState.sent' },
  { value: 'skipped', label: 'isp.notice.emailState.skipped' },
  { value: 'failed', label: 'isp.notice.emailState.failed' },
] as const;

export const NOTICE_DELIVERY_CHANNELS = [
  { value: 'email', label: 'isp.notice.channel.email' },
  ...NOTICE_MANUAL_DELIVERY_CHANNELS,
] as const;

export const HOLD_BATCH_RESULT_CODES = [
  'not_eligible',
  'billing_notice_pending',
  'no_billing_overdue',
  'no_matching_hold',
  'already_held',
  'customer_suspension_window',
] as const;

const YES_NO_OPTIONS = [
  { value: '1', label: 'Yes' },
  { value: '0', label: 'No' },
] as const;

/** Chip palette of hold lifecycle states. */
export function holdStateChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'active':
      return 'chip-failed';
    case 'scheduled':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

/** Chip palette of hold network effect states (applied green, pending neutral, failed red). */
export function holdEffectChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'applied':
      return 'chip-success';
    case 'failed':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
}

/** Chip palette of subscriber notice e-mail delivery states. */
export function noticeEmailChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'sent':
      return 'chip-success';
    case 'pending':
      return 'chip-queued';
    case 'failed':
      return 'chip-failed';
    default:
      return 'chip-skipped';
  }
}

/** Translates a bulk hold batch skip/result code into a localized description. */
export function formatBatchResultCode(code: unknown, translate: (key: string) => string): string {
  const normalized = String(code ?? '').trim();
  if (!normalized) return '';
  if ((HOLD_BATCH_RESULT_CODES as readonly string[]).includes(normalized)) {
    return translate(`isp.holdBatch.resultCode.${normalized}`);
  }
  return normalized;
}

/** Browser `datetime-local` value serialized as UTC ISO-8601, or null when blank. */
export function localDateTimeToIso(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Translates a comma-separated list of active hold reason codes into a readable summary. */
export function formatHoldReasons(raw: unknown, translate: (key: string) => string): string {
  const parts = Array.isArray(raw)
    ? raw.map((item) => String(item ?? '').trim())
    : String(raw ?? '')
        .split(',')
        .map((item) => item.trim());
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const code of parts) {
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const option = HOLD_REASONS.find((item) => item.value === code);
    labels.push(option ? translate(option.label) : code);
  }
  return labels.join(', ');
}

export function firstText(row: ConfigurableCrudRecord, keys: readonly string[]): string {
  for (const key of keys) {
    const value = String(row[key] ?? '').trim();
    if (value) return value;
  }
  return '';
}

/** Returns the delivery timestamp of a notice (`DeliveredAt` or `IsnSentAt`), or empty string. */
export function noticeDeliveredAt(row: ConfigurableCrudRecord): string {
  return firstText(row, ['DeliveredAt', 'IsnSentAt']);
}

/** Translates the notice delivery channel code into its localized label, or empty string when unset. */
export function formatNoticeDeliveryChannel(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  const code = firstText(row, ['DeliveryChannel', 'IsnDeliveryChannel']);
  if (!code) return '';
  const option = NOTICE_DELIVERY_CHANNELS.find((item) => item.value === code);
  return option ? translate(option.label) : code;
}

/** True when an operator with `tenant.isp.subscriptions.notice-evidence` can record manual delivery. */
export function canRecordNoticeDelivery(
  row: ConfigurableCrudRecord,
  hasPermission: boolean,
): boolean {
  return (
    hasPermission && String(row['IsnKind'] ?? '') === 'billing_notice' && !noticeDeliveredAt(row)
  );
}

/**
 * Formats the trust-unlock actor column: uses the customer portal label only when
 * `ItuActorUserUsrUUID` is null; otherwise returns `ActorName` (or `—` when empty).
 */
export function formatTrustUnlockActor(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  if (row['ItuActorUserUsrUUID'] === null) {
    return translate('isp.trustUnlock.customerPortal');
  }
  return firstText(row, ['ActorName', 'ItuActorName', 'GrantedByName', 'CreatedByName']) || '—';
}

function releaseHoldForm(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: `isp/subscription-holds/${String(row['IshUUID'])}/release`,
    uuidField: 'IshUUID',
    pageTitle: 'isp.hold.releaseTitle',
    pageDescription: 'isp.hold.releaseDescription',
    createTitle: 'isp.hold.releaseTitle',
    dialogDescription: 'isp.hold.releaseDescription',
    savedMessage: 'isp.hold.releasedMessage',
    statusFilter: false,
    canEdit: false,
    canDelete: false,
    columns: [],
    initialValues: { note: '' },
    fields: [
      {
        key: 'note',
        label: 'isp.hold.releaseNote',
        type: 'textarea',
        span: 4,
        rows: 4,
        help: 'isp.hold.releaseNoteHelp',
      },
    ],
    payload: (values) => {
      const note = String(values['note'] ?? '').trim();
      return {
        revision: Number(row['IshRevision']),
        ...(note ? { note } : {}),
      };
    },
  });
}

/**
 * Embedded holds table inside the subscription form tab: shows network effect error on failed
 * chips and refreshes the parent subscription list after a hold is released.
 */
@Component({
  selector: 'mns-isp-subscription-holds',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspSubscriptionHoldsCollection extends ConfigurableCrudEmbeddedCollection {
  private readonly parentHost = inject(CONFIGURABLE_CRUD_EMBEDDED);

  override statusChipTooltip(
    row: ConfigurableCrudRecord,
    column: ConfigurableCrudColumn,
  ): string {
    if (column.id !== 'effect' || String(row['IshEffectState'] ?? '') !== 'failed') {
      return super.statusChipTooltip(row, column);
    }
    return String(row['IshEffectError'] ?? '').trim();
  }

  override async runRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    await super.runRowAction(action, row);
    if (action.form) this.parentHost.changed();
  }
}

/** Embedded notices table showing e-mail errors and supporting manual delivery recording. */
@Component({
  selector: 'mns-isp-subscription-notices',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspSubscriptionNoticesCollection extends ConfigurableCrudEmbeddedCollection {
  private readonly parentHost = inject(CONFIGURABLE_CRUD_EMBEDDED);

  override statusChipTooltip(
    row: ConfigurableCrudRecord,
    column: ConfigurableCrudColumn,
  ): string {
    if (column.id !== 'emailState' || String(row['IsnEmailState'] ?? '') !== 'failed') {
      return super.statusChipTooltip(row, column);
    }
    return String(row['IsnEmailError'] ?? '').trim();
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key !== 'record-delivery') return;
    const recorded = await openNoticeDeliveryDialog(this.dialog, this.destroyRef, {
      noticeUUID: String(row['IsnUUID'] ?? ''),
      protocol: firstText(row, ['Protocol', 'IsnProtocol']),
      api: this.api,
    });
    if (recorded) {
      this.refreshList();
      this.parentHost.changed();
    }
  }
}

/** Related collection tab listing manual blocks (holds) of a subscription with release action. */
export function subscriptionHoldsCollection(
  canUnblock: () => boolean,
  openBatch: (batchUUID: string) => void,
): ConfigurableCrudRelatedCollection {
  return {
    key: 'holds',
    label: 'isp.hold.tab',
    emptyLabel: 'isp.hold.empty',
    uuidField: 'IshUUID',
    endpoint: (subscription) => `isp/subscriptions/${subscription}/holds`,
    deleteEndpoint: () => '',
    initialValues: {},
    fields: [],
    columns: [],
    component: async () => IspSubscriptionHoldsCollection,
    config: (subscription) =>
      defineCrud({
        endpoint: `isp/subscriptions/${subscription}/holds`,
        uuidField: 'IshUUID',
        pageTitle: 'isp.hold.tab',
        pageDescription: 'isp.hold.tabDescription',
        emptyLabel: 'isp.hold.empty',
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        searchEnabled: false,
        serverSidePagination: true,
        listFilters: [
          {
            key: 'state',
            label: 'State',
            paramKey: 'state',
            type: 'select',
            span: 1,
            options: HOLD_STATES,
            emptyLabel: 'All',
          },
        ],
        initialValues: {},
        fields: [],
        columns: [
          {
            id: 'protocol',
            label: 'isp.hold.protocol',
            field: 'Protocol',
            value: (row) => firstText(row, ['Protocol', 'IshProtocol']),
            copyable: true,
            translateValue: false,
          },
          {
            id: 'reason',
            label: 'Reason',
            field: 'IshReason',
            kind: 'related',
            options: HOLD_REASONS,
            detail: (row) => String(row['IshNote'] ?? '').trim(),
          },
          {
            id: 'layer',
            label: 'Layer',
            field: 'IshLayer',
            options: HOLD_LAYERS,
          },
          {
            id: 'state',
            label: 'State',
            field: 'IshState',
            kind: 'status',
            options: HOLD_STATES,
            chipClass: holdStateChipClass,
          },
          {
            id: 'batch',
            label: 'isp.hold.batch',
            field: 'BatchUUID',
            sortable: false,
            rowAction: 'open-batch',
            value: (row, translate) => {
              const uuid = firstText(row, ['BatchUUID', 'IspHoldBatchIhbUUID']);
              if (!uuid) return '-';
              return firstText(row, ['BatchID', 'IhbID']) || translate('isp.hold.fromBatch');
            },
          },
          {
            id: 'startsAt',
            label: 'Starts at',
            field: 'IshStartsAt',
            kind: 'datetime',
          },
          {
            id: 'endsAt',
            label: 'Ends at',
            field: 'IshEndsAt',
            kind: 'datetime',
          },
          {
            id: 'effect',
            label: 'isp.hold.effect',
            field: 'IshEffectState',
            kind: 'status',
            options: HOLD_EFFECT_STATES,
            chipClass: holdEffectChipClass,
            icon: (row) =>
              String(row['IshEffectState'] ?? '') === 'failed' &&
              String(row['IshEffectError'] ?? '').trim()
                ? 'error_outline'
                : '',
          },
          {
            id: 'effectError',
            label: 'isp.hold.effectError',
            field: 'IshEffectError',
            translateValue: false,
            optional: true,
          },
          {
            id: 'createdBy',
            label: 'Created by',
            field: 'CreatedByName',
            value: (row) => firstText(row, ['IshCreatedByName', 'CreatedByName']),
            translateValue: false,
          },
          {
            id: 'releasedBy',
            label: 'isp.hold.releasedBy',
            field: 'ReleasedByName',
            kind: 'related',
            value: (row) => firstText(row, ['IshReleasedByName', 'ReleasedByName']),
            detail: (row) => String(row['IshReleaseNote'] ?? '').trim(),
            translateValue: false,
          },
          {
            id: 'releasedAt',
            label: 'isp.hold.releasedAt',
            field: 'IshReleasedAt',
            kind: 'datetime',
            optional: true,
          },
          {
            id: 'effectAt',
            label: 'isp.hold.effectAt',
            field: 'IshEffectAt',
            kind: 'datetime',
            optional: true,
          },
        ],
        rowActions: [
          {
            key: 'open-batch',
            label: 'isp.hold.openBatch',
            icon: 'open_in_new',
            visible: (row) => Boolean(firstText(row, ['BatchUUID', 'IspHoldBatchIhbUUID'])),
            run: (row) => {
              const uuid = firstText(row, ['BatchUUID', 'IspHoldBatchIhbUUID']);
              if (uuid) openBatch(uuid);
            },
          },
          {
            key: 'release',
            label: 'Release',
            icon: 'lock_open',
            visible: (row) =>
              canUnblock() && ['scheduled', 'active'].includes(String(row['IshState'] ?? '')),
            form: releaseHoldForm,
          },
        ],
      }),
  };
}

/** Related collection tab listing subscriber notices (billing notice, hold started/released, suspension). */
export function subscriptionNoticesCollection(
  canRecordDelivery: () => boolean = () => false,
  formatDateTime?: (value: unknown) => string,
): ConfigurableCrudRelatedCollection {
  return {
    key: 'notices',
    label: 'isp.notice.tab',
    emptyLabel: 'isp.notice.empty',
    uuidField: 'IsnUUID',
    endpoint: (subscription) => `isp/subscriptions/${subscription}/notices`,
    deleteEndpoint: () => '',
    initialValues: {},
    fields: [],
    columns: [],
    component: async () => IspSubscriptionNoticesCollection,
    config: (subscription) =>
      defineCrud({
        endpoint: `isp/subscriptions/${subscription}/notices`,
        uuidField: 'IsnUUID',
        pageTitle: 'isp.notice.tab',
        pageDescription: 'isp.notice.tabDescription',
        emptyLabel: 'isp.notice.empty',
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        searchEnabled: false,
        serverSidePagination: true,
        initialValues: {},
        fields: [],
        columns: [
          {
            id: 'kind',
            label: 'isp.notice.kind',
            field: 'IsnKind',
            options: NOTICE_KINDS,
          },
          {
            id: 'protocol',
            label: 'isp.notice.protocol',
            field: 'Protocol',
            value: (row) => firstText(row, ['Protocol', 'IsnProtocol']),
            copyable: true,
            translateValue: false,
          },
          {
            id: 'emailState',
            label: 'isp.notice.emailState',
            field: 'IsnEmailState',
            kind: 'status',
            options: NOTICE_EMAIL_STATES,
            chipClass: noticeEmailChipClass,
            icon: (row) =>
              String(row['IsnEmailState'] ?? '') === 'failed' &&
              String(row['IsnEmailError'] ?? '').trim()
                ? 'error_outline'
                : '',
          },
          {
            id: 'deliveryChannel',
            label: 'isp.notice.deliveryChannel',
            field: 'DeliveryChannel',
            options: NOTICE_DELIVERY_CHANNELS,
            value: formatNoticeDeliveryChannel,
          },
          {
            id: 'deliveredAt',
            label: 'isp.notice.deliveredAt',
            field: 'DeliveredAt',
            kind: 'datetime',
            value: (row) => {
              const raw = noticeDeliveredAt(row);
              return raw ? (formatDateTime ? formatDateTime(raw) : raw) : '';
            },
          },
          {
            id: 'deliveryEvidence',
            label: 'isp.notice.deliveryEvidence',
            field: 'DeliveryEvidence',
            value: (row) => firstText(row, ['DeliveryEvidence', 'IsnDeliveryEvidence']),
            translateValue: false,
          },
          {
            id: 'deliveredBy',
            label: 'isp.notice.deliveredBy',
            field: 'DeliveredByName',
            value: (row) => firstText(row, ['DeliveredByName', 'IsnDeliveredByName']),
            translateValue: false,
          },
          {
            id: 'emailError',
            label: 'isp.notice.emailError',
            field: 'IsnEmailError',
            translateValue: false,
            optional: true,
          },
          {
            id: 'createdAt',
            label: 'Created at',
            field: 'IsnDateCreated',
            kind: 'datetime',
            optional: true,
          },
        ],
        rowActions: [
          {
            key: 'record-delivery',
            label: 'isp.notice.recordDelivery.action',
            icon: 'fact_check',
            visible: (row) => canRecordNoticeDelivery(row, canRecordDelivery()),
          },
        ],
      }),
  };
}

/** Related collection tab listing trust-unlock grants and N2 overrides of a subscription. */
export function subscriptionTrustUnlocksCollection(): ConfigurableCrudRelatedCollection {
  return {
    key: 'trustUnlocks',
    label: 'isp.trustUnlock.tab',
    emptyLabel: 'isp.trustUnlock.empty',
    uuidField: 'ItuUUID',
    endpoint: (subscription) => `isp/subscriptions/${subscription}/trust-unlocks`,
    deleteEndpoint: () => '',
    initialValues: {},
    fields: [],
    columns: [],
    config: (subscription) =>
      defineCrud({
        endpoint: `isp/subscriptions/${subscription}/trust-unlocks`,
        uuidField: 'ItuUUID',
        pageTitle: 'isp.trustUnlock.tab',
        pageDescription: 'isp.trustUnlock.tabDescription',
        emptyLabel: 'isp.trustUnlock.empty',
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        searchEnabled: false,
        serverSidePagination: true,
        initialValues: {},
        fields: [],
        columns: [
          {
            id: 'startsAt',
            label: 'Starts at',
            field: 'ItuStartsAt',
            kind: 'datetime',
          },
          {
            id: 'endsAt',
            label: 'Ends at',
            field: 'ItuEndsAt',
            kind: 'datetime',
          },
          {
            id: 'grantedBy',
            label: 'isp.trustUnlock.grantedBy',
            field: 'ActorName',
            value: formatTrustUnlockActor,
            translateValue: false,
          },
          {
            id: 'override',
            label: 'isp.trustUnlock.overrideColumn',
            field: 'ItuOverride',
            kind: 'status',
            options: YES_NO_OPTIONS,
            value: (row, translate) =>
              Number(row['ItuOverride'] ?? row['Override'] ?? 0) === 1
                ? translate('Yes')
                : translate('No'),
            chipClass: (value, row) =>
              Number(row['ItuOverride'] ?? row['Override'] ?? value ?? 0) === 1
                ? 'chip-warning'
                : 'chip-skipped',
          },
          {
            id: 'reason',
            label: 'isp.trustUnlock.reason',
            field: 'ItuReason',
            value: (row) => firstText(row, ['ItuReason', 'Reason']),
            translateValue: false,
          },
        ],
      }),
  };
}
