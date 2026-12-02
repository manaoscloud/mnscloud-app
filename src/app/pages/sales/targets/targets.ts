import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { sellerField } from '../commission-shared';

const config = defineCrud({
  endpoint: 'sale/targets', uuidField: 'StgUUID', pageTitle: 'Targets',
  pageDescription: 'Sales goals by seller or team and period, with achieved amounts and progress.', createTitle: 'New target', editTitle: 'Edit target',
  bulkDelete: true, initialPageSize: 5, serverSidePagination: true, serverSideFiltering: true,
  initialValues: { scope: 'seller', sellerUUID: '', teamUUID: '', periodFrom: '', periodUntil: '', goalAmount: 0, goalCount: '', status: 1, notes: '', revision: null },
  fields: [
    { key: 'status', source: 'StgStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'scope', label: 'Target scope', type: 'select', required: true, span: 1,
      options: [{ value: 'seller', label: 'Seller' }, { value: 'team', label: 'Team' }],
      fromRecord: (_value, row) => row['SaleTeamStmUUID'] ? 'team' : 'seller' },
    { ...sellerField, requiredWhen: ({ values }) => values['scope'] === 'seller', hiddenWhen: ({ values }) => values['scope'] !== 'seller' },
    { key: 'teamUUID', source: 'SaleTeamStmUUID', label: 'Team', type: 'search-select', span: 1,
      requiredWhen: ({ values }) => values['scope'] === 'team', hiddenWhen: ({ values }) => values['scope'] !== 'team',
      remoteLookup: { endpoint: 'sale/teams', uuidField: 'StmUUID', labelField: 'StmName', selectedLabelField: 'TeamName' } },
    { key: 'periodFrom', source: 'StgPeriodFrom', label: 'Period from', type: 'date', required: true, span: 1 },
    { key: 'periodUntil', source: 'StgPeriodUntil', label: 'Period until', type: 'date', required: true, span: 1 },
    { key: 'goalAmount', source: 'StgGoalAmount', label: 'Goal amount', type: 'number', required: true, span: 1 },
    { key: 'goalCount', source: 'StgGoalCount', label: 'Goal count', type: 'number', span: 1 },
    { key: 'revision', source: 'StgRevision', label: 'Revision', hidden: true },
    { key: 'notes', source: 'StgNotes', label: 'Notes', type: 'textarea', tab: 'notes', span: 4, rows: 4 },
  ],
  columns: [
    { id: 'seller', field: 'SellerName', label: 'Seller', kind: 'identity', uuidField: 'StgUUID' },
    { id: 'team', field: 'TeamName', label: 'Team' },
    { id: 'from', field: 'StgPeriodFrom', label: 'Period from' },
    { id: 'until', field: 'StgPeriodUntil', label: 'Period until' },
    { id: 'goal', field: 'StgGoalAmount', label: 'Goal amount', kind: 'number', maximumFractionDigits: 4 },
    { id: 'count', field: 'StgGoalCount', label: 'Goal count', kind: 'number' },
    { id: 'achieved', field: 'AchievedAmount', label: 'Achieved amount', kind: 'number', maximumFractionDigits: 4 },
    { id: 'progress', field: 'ProgressPercent', label: 'Progress (%)', kind: 'number', maximumFractionDigits: 2 },
    { id: 'status', field: 'StgStatus', label: 'Status', kind: 'status' },
  ],
  payload: (v, editing) => ({
    sellerUUID: v['scope'] === 'seller' ? v['sellerUUID'] || null : null,
    teamUUID: v['scope'] === 'team' ? v['teamUUID'] || null : null,
    periodFrom: v['periodFrom'], periodUntil: v['periodUntil'], goalAmount: Number(v['goalAmount']),
    goalCount: v['goalCount'] === '' || v['goalCount'] == null ? null : Number(v['goalCount']),
    status: Number(v['status']), notes: String(v['notes'] ?? '').trim() || null,
    ...(editing ? { revision: Number(v['revision']) } : {}),
  }),
});

@Component({
  selector: 'app-sale-targets', standalone: true, imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleTargetsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const permissions = inject(AuthService).user()?.permissions ?? [];
    super({ ...config,
      canCreate: hasEffectivePermission(permissions, 'tenant.sale.targets.write'),
      canEdit: hasEffectivePermission(permissions, 'tenant.sale.targets.write'),
      canDelete: hasEffectivePermission(permissions, 'tenant.sale.targets.delete'),
    });
  }
  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return `${super.deleteUrlFor(row)}?revision=${Number(row['StgRevision'])}`;
  }
  protected override validatePayload(v: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(v)) return false;
    if (!['seller', 'team'].includes(String(v['scope']))) return this.rejectField('scope', 'Select a target scope.');
    if (String(v['periodFrom']) > String(v['periodUntil'])) return this.rejectField('periodUntil', 'The end date must not precede the start date.');
    const amount = Number(v['goalAmount']);
    if (!Number.isFinite(amount) || amount < 0) return this.rejectField('goalAmount', 'Enter a non-negative amount.');
    if (v['goalCount'] !== '' && v['goalCount'] != null && (!Number.isSafeInteger(Number(v['goalCount'])) || Number(v['goalCount']) < 0)) return this.rejectField('goalCount', 'Enter a non-negative whole number.');
    if (String(v['notes'] ?? '').length > 2000) return this.rejectField('notes', 'Use at most 2000 characters.');
    return true;
  }
}
