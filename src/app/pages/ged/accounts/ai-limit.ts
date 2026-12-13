import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';

const usd = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(2) : null;
};

/** "spent / limit" in USD for the month; a missing limit reads "no account limit". */
export function gedAccountAiMonthText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  const spent = usd(row['GacAiMonthSpentUsd']) ?? '0.00';
  const limit = usd(row['GacAiMonthlyLimitUsd']);
  return `${spent} / ${limit ?? translate('ged.aiLimit.none')}`;
}

/** Body of `PUT ged/accounts/:uuid/ai-limit`; an empty field removes the account limit. */
export function gedAccountAiLimitPayload(values: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const raw = values['limitUsd'];
  const empty = raw === null || raw === undefined || String(raw).trim() === '';
  return { revision: values['revision'], limitUsd: empty ? null : Number(raw) };
}

export function gedAccountModeText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  return String(row['GacOperationMode'] || 'customer') === 'reseller'
    ? translate('ged.operation.mode.reseller')
    : translate('ged.operation.mode.customer');
}

export function gedAccountStorageLimitText(
  row: ConfigurableCrudRecord,
  translate: (key: string) => string,
): string {
  const bytes = row['GacStorageLimitBytes'];
  if (bytes === null || bytes === undefined || bytes === '') return translate('ged.storage.none');
  const gb = Number(bytes) / 1024 ** 3;
  return `${Number.isInteger(gb) ? gb : gb.toFixed(2)} GB`;
}

export function gedAccountOperationPayload(values: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const raw = values['storageLimitGb'];
  const empty = raw === null || raw === undefined || String(raw).trim() === '';
  return {
    operationMode: values['operationMode'],
    storageLimitBytes: empty ? null : Math.round(Number(raw) * 1024 ** 3),
    revision: values['revision'],
  };
}
