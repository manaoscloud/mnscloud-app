export type FinancialAiBillingStatus =
  | 'platform'
  | 'included'
  | 'billable'
  | 'no_credit'
  | 'not_entitled'
  | 'unpriced'
  | 'unavailable';

export interface FinancialAiFeatureStatus {
  ready: boolean;
  billing: FinancialAiBillingStatus;
}

export interface FinancialAiStatusResponse {
  dashboardSummary: FinancialAiFeatureStatus;
  ask: FinancialAiFeatureStatus;
  delinquencyRisk: FinancialAiFeatureStatus;
}

export type FinancialAiFactUnit = 'brl' | 'percent' | 'days' | 'count' | 'date';

export interface FinancialAiFact {
  label: string;
  value: number | string | null;
  unit: FinancialAiFactUnit;
}

export interface FinancialAiSummaryItem {
  text: string;
  factKeys: string[];
}

export interface FinancialAiSummaryAction {
  text: string;
}

export interface FinancialAiSummaryPayload {
  headline: string;
  highlights: FinancialAiSummaryItem[];
  risks: FinancialAiSummaryItem[];
  actions: FinancialAiSummaryAction[];
}

export interface FinancialAiSummaryResponse {
  period: { from: string; to: string };
  generatedAt: string;
  facts: Record<string, FinancialAiFact>;
  summary: FinancialAiSummaryPayload;
}

export interface FinancialAiAskResponse {
  answer: string;
  sources: string[];
}

export type FinancialDelinquencyRiskBand = 'high' | 'medium' | 'low';

export type FinancialDelinquencySuggestedAction =
  | 'monitor'
  | 'send_reminder'
  | 'call_customer'
  | 'negotiate'
  | 'review_contract';

export interface FinancialDelinquencyRiskRow {
  CustomerUUID: string;
  CustomerName: string;
  OpenAmount: number;
  OverdueAmount: number;
  OverdueCount: number;
  MaxDaysOverdue: number;
  PaidCount12m: number;
  OnTimeRatio12m: number | null;
  AvgDelayDays12m: number | null;
  ReversalCount12m: number;
  LastPaymentDate: string | null;
  RiskScore: number;
  RiskBand: FinancialDelinquencyRiskBand;
  explanation?: string;
  suggestedAction?: FinancialDelinquencySuggestedAction;
}

export interface FinancialDelinquencyRiskListResponse {
  items: FinancialDelinquencyRiskRow[];
  total: number;
  limit: number;
  offset: number;
}

export interface FinancialDelinquencyRiskExplainResponse {
  items: FinancialDelinquencyRiskRow[];
}

export const EMPTY_FINANCIAL_AI_STATUS: FinancialAiStatusResponse = {
  dashboardSummary: { ready: false, billing: 'unavailable' },
  ask: { ready: false, billing: 'unavailable' },
  delinquencyRisk: { ready: false, billing: 'unavailable' },
};

export const FINANCIAL_AI_FEATURE_META: Readonly<
  Record<string, { labelKey: string; hintKey: string }>
> = {
  'financial.dashboard_summary': {
    labelKey: 'financial.ai.feature.dashboardSummary',
    hintKey: 'financial.ai.feature.dashboardSummaryHint',
  },
  'financial.ask': {
    labelKey: 'financial.ai.feature.ask',
    hintKey: 'financial.ai.feature.askHint',
  },
  'financial.delinquency_risk': {
    labelKey: 'financial.ai.feature.delinquencyRisk',
    hintKey: 'financial.ai.feature.delinquencyRiskHint',
  },
};

export function financialAiFeatureHintKey(feature: unknown): string | null {
  return FINANCIAL_AI_FEATURE_META[String(feature ?? '')]?.hintKey ?? null;
}

const KNOWN_ERROR_KEYS: Readonly<Record<string, string>> = {
  FIN_AI_DISABLED: 'financial.ai.error.FIN_AI_DISABLED',
  FIN_AI_UNAVAILABLE: 'financial.ai.error.FIN_AI_UNAVAILABLE',
  FIN_AI_INVALID_OUTPUT: 'financial.ai.error.FIN_AI_INVALID_OUTPUT',
  AI_NO_CREDIT: 'financial.ai.error.AI_NO_CREDIT',
  AI_NOT_ENTITLED: 'financial.ai.error.AI_NOT_ENTITLED',
  AI_BILLING_UNAVAILABLE: 'financial.ai.error.AI_BILLING_UNAVAILABLE',
  AI_TENANT_NOT_CONFIGURED: 'financial.ai.error.AI_TENANT_NOT_CONFIGURED',
  AI_TENANT_KEY_INVALID: 'financial.ai.error.AI_TENANT_KEY_INVALID',
  AI_INPUT_TOO_LARGE: 'financial.ai.error.AI_INPUT_TOO_LARGE',
  QUESTION_INVALID: 'financial.ai.error.QUESTION_INVALID',
  AI_QUOTA_EXCEEDED: 'financial.ai.error.AI_RATE_LIMIT',
  AI_RATE_LIMIT: 'financial.ai.error.AI_RATE_LIMIT',
  AI_TENANT_QUOTA: 'financial.ai.error.AI_RATE_LIMIT',
  AI_TENANT_RATE_LIMIT: 'financial.ai.error.AI_RATE_LIMIT',
};

export function financialAiErrorKey(error: unknown): string {
  const errObj = error as {
    status?: number;
    error?: { code?: string; error?: string; message?: string };
  } | null;
  const body = errObj?.error;
  const rawCode =
    body?.code ||
    (typeof body?.error === 'string' ? body.error.split(':')[0] : undefined) ||
    (typeof body?.message === 'string' ? body.message.split(':')[0] : undefined);

  if (rawCode && KNOWN_ERROR_KEYS[rawCode]) {
    return KNOWN_ERROR_KEYS[rawCode];
  }
  switch (errObj?.status) {
    case 400:
      return KNOWN_ERROR_KEYS['QUESTION_INVALID'];
    case 402:
      return KNOWN_ERROR_KEYS['AI_NO_CREDIT'];
    case 409:
      return KNOWN_ERROR_KEYS['FIN_AI_DISABLED'];
    case 413:
      return KNOWN_ERROR_KEYS['AI_INPUT_TOO_LARGE'];
    case 429:
      return KNOWN_ERROR_KEYS['AI_RATE_LIMIT'];
    case 502:
      return KNOWN_ERROR_KEYS['FIN_AI_INVALID_OUTPUT'];
    case 503:
      return KNOWN_ERROR_KEYS['FIN_AI_UNAVAILABLE'];
    default:
      return 'financial.ai.error.generic';
  }
}
