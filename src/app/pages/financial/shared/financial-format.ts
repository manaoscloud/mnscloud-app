export interface FinancialPaySummary {
  configured?: boolean;
  kyc?: {
    general?: string | null;
    documentation?: string | null;
    bankAccount?: string | null;
  } | null;
  bankBalance?: number | null;
  balances?: {
    subaccount_balance?: number | null;
    customer_receipts?: number | null;
    fees?: number | null;
    payout_in_transit?: number | null;
    tenant_bank?: number | null;
  } | null;
}

export interface PayKycView {
  labelKey: string;
  chipClass: string;
}

const PAY_KYC_MAP: Record<string, PayKycView> = {
  APPROVED: { labelKey: 'Approved', chipClass: 'chip-success' },
  PENDING: { labelKey: 'Pending', chipClass: 'chip-warning' },
  AWAITING_APPROVAL: { labelKey: 'Awaiting approval', chipClass: 'chip-queued' },
  REJECTED: { labelKey: 'Rejected', chipClass: 'chip-danger' },
};

export function resolvePayKycView(status: unknown): PayKycView {
  const key = String(status ?? '').toUpperCase();
  return PAY_KYC_MAP[key] ?? PAY_KYC_MAP['PENDING'];
}

export function formatFinancialCurrency(
  value: number | null | undefined,
  language: string,
  currency = 'BRL',
): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: currency || 'BRL',
  }).format(Number(value));
}

export function formatFinancialNumber(
  value: number | null | undefined,
  language: string,
  maximumFractionDigits = 0,
): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat(language, { maximumFractionDigits }).format(Number(value));
}

export function formatFinancialPercent(
  value: number | null | undefined,
  language: string,
  maximumFractionDigits = 2,
): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return `${new Intl.NumberFormat(language, { maximumFractionDigits }).format(Number(value))}%`;
}
