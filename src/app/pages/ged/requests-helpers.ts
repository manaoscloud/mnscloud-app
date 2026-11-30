import type {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const GED_REQUEST_STATE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'open', label: 'ged.requests.state.open' },
  { value: 'submitted', label: 'ged.requests.state.submitted' },
  { value: 'fulfilled', label: 'ged.requests.state.fulfilled' },
  { value: 'cancelled', label: 'ged.requests.state.cancelled' },
];

const STATES = new Set(['open', 'submitted', 'fulfilled', 'cancelled']);

export function gedRequestState(row: ConfigurableCrudRecord): string {
  const state = String(row['GdrState'] ?? '').toLowerCase();
  return STATES.has(state) ? state : 'open';
}

export function gedRequestStateText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  return translate(`ged.requests.state.${gedRequestState(row)}`);
}

export function gedRequestStateChipClass(row: ConfigurableCrudRecord): string {
  switch (gedRequestState(row)) {
    case 'fulfilled':
      return 'chip-success';
    case 'submitted':
      return 'chip-warning';
    case 'cancelled':
      return 'chip-skipped';
    default:
      return 'chip-failed';
  }
}

/** Open and submitted requests can still be cancelled. */
export function gedRequestCancellable(row: ConfigurableCrudRecord): boolean {
  const state = gedRequestState(row);
  return state === 'open' || state === 'submitted';
}

/** Body of `POST ged/requests`; empty notes and due date are left out. */
export function gedRequestPayload(values: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const body: ConfigurableCrudRecord = {
    accountUUID: values['accountUUID'],
    typeUUID: values['typeUUID'],
    title: String(values['title'] ?? '').trim(),
  };
  const notes = String(values['notes'] ?? '').trim();
  if (notes) body['notes'] = notes;
  const dueDate = String(values['dueDate'] ?? '').trim();
  if (dueDate) body['dueDate'] = dueDate.slice(0, 10);
  return body;
}
