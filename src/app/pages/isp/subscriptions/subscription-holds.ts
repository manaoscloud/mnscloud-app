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

function firstText(row: ConfigurableCrudRecord, keys: readonly string[]): string {
  for (const key of keys) {
    const value = String(row[key] ?? '').trim();
    if (value) return value;
  }
  return '';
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

/** Related collection tab listing manual blocks (holds) of a subscription with release action. */
export function subscriptionHoldsCollection(
  canUnblock: () => boolean,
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
