import type { ApiService } from '../../../services/api.service';

export type FinancialExportResource =
  | 'dashboard'
  | 'receivables'
  | 'payables'
  | 'settlements'
  | 'delinquency-risk'
  | 'dre';

export type FinancialExportFormat = 'csv' | 'pdf';

export interface FinancialExportAuditPayload {
  resource: FinancialExportResource;
  format: FinancialExportFormat;
  rows: number;
  capped: boolean;
  filters: Record<string, unknown>;
}

/**
 * Audits a financial CSV/PDF export before downloading. A failed audit call never blocks the
 * download or surfaces extra UI.
 */
export async function auditFinancialExport(
  api: Pick<ApiService, 'post'>,
  payload: FinancialExportAuditPayload,
): Promise<void> {
  try {
    await api.post('financial/exports/audit', payload, { silent: true });
  } catch {
    // Audit failures must not block export downloads.
  }
}
