import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const REMINDER_CHANNEL_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'email', label: 'financial.alert_settings.channel.email' },
];

const ACTIVE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

/** Formats the offset in days relative to the title due date (e.g. -3, 0, +5). */
export function formatReminderOffsetDays(
  value: unknown,
  translate: (key: string, params?: Record<string, unknown>) => string,
): string {
  const days = Number(value ?? 0);
  if (!Number.isFinite(days)) return '—';
  if (days === 0) return translate('financial.alert_settings.step.on_due_date');
  if (days < 0) {
    return translate('financial.alert_settings.step.days_before', { days: Math.abs(days) });
  }
  return translate('financial.alert_settings.step.days_after', { days });
}

export const financialReminderStepsConfig = defineCrud({
  endpoint: 'financial/reminder-steps',
  uuidField: 'FrsUUID',
  embedded: true,
  serverSidePagination: true,
  serverSideFiltering: true,
  searchEnabled: false,
  pageTitle: 'financial.alert_settings.steps.title',
  pageDescription: 'financial.alert_settings.steps.description',
  createTitle: 'financial.alert_settings.steps.create_title',
  editTitle: 'financial.alert_settings.steps.edit_title',
  emptyLabel: 'financial.alert_settings.steps.empty',
  savedMessage: 'financial.alert_settings.steps.saved',
  canDelete: true,
  bulkDelete: true,
  statusOptions: ACTIVE_OPTIONS,
  initialValues: {
    offsetDays: 0,
    channel: 'email',
    active: 1,
  },
  columns: [
    {
      id: 'offsetDays',
      label: 'financial.alert_settings.step.offset_days',
      field: 'FrsOffsetDays',
      uuidField: 'FrsUUID',
      kind: 'identity',
      value: (row, translate) => formatReminderOffsetDays(row['FrsOffsetDays'], translate),
    },
    {
      id: 'channel',
      label: 'financial.alert_settings.step.channel',
      field: 'FrsChannel',
      options: REMINDER_CHANNEL_OPTIONS,
    },
    {
      id: 'active',
      label: 'Status',
      field: 'FrsActive',
      kind: 'status',
      options: ACTIVE_OPTIONS,
    },
  ],
  fields: [
    {
      key: 'offsetDays',
      source: 'FrsOffsetDays',
      label: 'financial.alert_settings.step.offset_days',
      type: 'number',
      required: true,
      span: 1,
      help: 'financial.alert_settings.step.offset_help',
    },
    {
      key: 'channel',
      source: 'FrsChannel',
      label: 'financial.alert_settings.step.channel',
      type: 'select',
      required: true,
      options: REMINDER_CHANNEL_OPTIONS,
      translateOptions: true,
      span: 1,
    },
    {
      key: 'active',
      source: 'FrsActive',
      label: 'Status',
      type: 'status',
      options: ACTIVE_OPTIONS,
      span: 1,
    },
  ],
  payload: (values: ConfigurableCrudRecord) => ({
    offsetDays: Number(values['offsetDays']),
    channel: String(values['channel'] || 'email'),
    active: Number(values['active'] ?? 1),
  }),
});

/** Embedded CRUD table of collection reminder steps (offset days, channel, active state). */
@Component({
  selector: 'app-financial-reminder-steps',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialReminderStepsComponent extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(financialReminderStepsConfig);
  }
}
