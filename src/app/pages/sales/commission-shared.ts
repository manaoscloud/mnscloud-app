import { inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import { quickCreateFor } from '../../shared/crud/configurable-crud/quick-create';
import type {
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudListFilter,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const sellerField: ConfigurableCrudField = {
  key: 'sellerUUID',
  source: 'SaleSellerSslUUID',
  label: 'Seller',
  type: 'search-select',
  span: 1,
  remoteLookup: {
    endpoint: 'sale/sellers',
    uuidField: 'SaleSellerUUID',
    labelField: 'EmployeeName',
    descriptionField: 'Code',
  },
};
export const sellerFilter: ConfigurableCrudListFilter = {
  key: 'sellerUUID',
  label: 'Seller',
  type: 'search-select',
  span: 1,
  remoteLookup: sellerField.remoteLookup,
};

export const teamField: ConfigurableCrudField = {
  key: 'teamUUID',
  source: 'TeamUUID',
  quickCreate: quickCreateFor('SaleTeamSltUUID'),
  label: 'Team',
  type: 'search-select',
  span: 1,
  remoteLookup: {
    endpoint: 'sale/teams',
    uuidField: 'SaleTeamUUID',
    labelField: 'Name',
    selectedLabelField: 'TeamName',
  },
};

/** Injects `tenant.sale.<resource>.*` permissions into a CRUD config. */
export function withSaleCrudPermissions(
  config: ConfigurableCrudConfig,
  resource: string,
): ConfigurableCrudConfig {
  const permissions = inject(AuthService).user()?.permissions ?? [];
  return {
    ...config,
    canCreate: hasEffectivePermission(permissions, `tenant.sale.${resource}.write`),
    canEdit: hasEffectivePermission(permissions, `tenant.sale.${resource}.write`),
    canDelete: hasEffectivePermission(permissions, `tenant.sale.${resource}.delete`),
  };
}

/** Appends optimistic revision query parameter to a CRUD delete URL. */
export function saleDeleteUrl(base: string, row: Record<string, unknown>, revisionField: string): string {
  return `${base}?revision=${Number(row[revisionField])}`;
}

/** One safe recovery instruction for both commission workflows. */
export function commissionError(error: unknown): string {
  const problem = error as { status?: number; error?: { code?: string } } | null;
  return problem?.error?.code === 'COMMISSION_CONFLICT' || problem?.status === 409
    ? 'Commission data changed. Reload before retrying. If sales or payments changed, generate the draft again before approval.'
    : '';
}
