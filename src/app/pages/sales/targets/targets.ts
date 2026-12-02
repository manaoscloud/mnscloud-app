import { Component } from '@angular/core';
import { CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { saleDeleteUrl, sellerField, teamField, withSaleCrudPermissions } from '../commission-shared';

const config = defineCrud({
  endpoint: 'sale/targets', uuidField: 'SgtUUID', pageTitle: 'Targets',
  pageDescription: 'Sales goals by seller or team and period, with achieved amounts and progress.', createTitle: 'New target', editTitle: 'Edit target',
  bulkDelete: true, initialPageSize: 5, serverSidePagination: true, serverSideFiltering: true,
  initialValues: { scope: 'seller', sellerUUID: '', teamUUID: '', periodFrom: '', periodUntil: '', goalAmount: 0, goalCount: '', status: 1, notes: '', revision: null },
  fields: [
    { key: 'status', source: 'SgtStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'scope', label: 'Target scope', type: 'select', required: true, span: 1,
      options: [{ value: 'seller', label: 'Seller' }, { value: 'team', label: 'Team' }],
      fromRecord: (_value, row) => row['SaleTeamSltUUID'] ? 'team' : 'seller' },
    { ...sellerField, requiredWhen: ({ values }) => values['scope'] === 'seller', hiddenWhen: ({ values }) => values['scope'] !== 'seller' },
    { ...teamField, requiredWhen: ({ values }) => values['scope'] === 'team', hiddenWhen: ({ values }) => values['scope'] !== 'team' },
    { key: 'periodFrom', source: 'SgtPeriodFrom', label: 'Period from', type: 'date', required: true, span: 1 },
    { key: 'periodUntil', source: 'SgtPeriodUntil', label: 'Period until', type: 'date', required: true, span: 1 },
    { key: 'goalAmount', source: 'SgtGoalAmount', label: 'Goal amount', type: 'number', required: true, span: 1 },
    { key: 'goalCount', source: 'SgtGoalCount', label: 'Goal count', type: 'number', span: 1 },
    { key: 'revision', source: 'SgtRevision', label: 'Revision', hidden: true },
    { key: 'notes', source: 'SgtNotes', label: 'Notes', type: 'textarea', tab: 'notes', span: 4, rows: 4 },
  ],
  columns: [
    { id: 'seller', field: 'SellerName', label: 'Seller', kind: 'identity', uuidField: 'SgtUUID' },
    { id: 'team', field: 'TeamName', label: 'Team' },
    { id: 'from', field: 'SgtPeriodFrom', label: 'Period from' },
    { id: 'until', field: 'SgtPeriodUntil', label: 'Period until' },
    { id: 'goal', field: 'SgtGoalAmount', label: 'Goal amount', kind: 'number', maximumFractionDigits: 4 },
    { id: 'count', field: 'SgtGoalCount', label: 'Goal count', kind: 'number' },
    { id: 'achieved', field: 'AchievedAmount', label: 'Achieved amount', kind: 'number', maximumFractionDigits: 4 },
    { id: 'progress', field: 'ProgressPercent', label: 'Progress (%)', kind: 'number', maximumFractionDigits: 2 },
    { id: 'status', field: 'SgtStatus', label: 'Status', kind: 'status' },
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
    super(withSaleCrudPermissions(config, 'targets'));
  }
  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return saleDeleteUrl(super.deleteUrlFor(row), row, 'SgtRevision');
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
