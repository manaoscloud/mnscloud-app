import { Component } from '@angular/core';
import { CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { saleDeleteUrl, sellerField, withSaleCrudPermissions } from '../commission-shared';

const config = defineCrud({
  endpoint: 'sale/teams', uuidField: 'SltUUID', pageTitle: 'Teams',
  pageDescription: 'Sales teams and their leaders for organizing sellers and tracking shared targets.', createTitle: 'New team', editTitle: 'Edit team',
  bulkDelete: true, initialPageSize: 5, serverSidePagination: true, serverSideFiltering: true,
  initialValues: { name: '', leaderSellerUUID: '', status: 1, notes: '', revision: null },
  fields: [
    { key: 'status', source: 'SltStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'SltName', label: 'Name', required: true, span: 1 },
    { ...sellerField, key: 'leaderSellerUUID', source: 'SltLeaderSslUUID', label: 'Team leader', quickCreate: quickCreateFor('SaleSellerSslUUID') },
    { key: 'revision', source: 'SltRevision', label: 'Revision', hidden: true },
    { key: 'notes', source: 'SltNotes', label: 'Notes', type: 'textarea', tab: 'notes', span: 4, rows: 4 },
  ],
  columns: [
    { id: 'name', field: 'SltName', label: 'Name', kind: 'identity', uuidField: 'SltUUID' },
    { id: 'leader', field: 'LeaderSellerName', label: 'Team leader' },
    { id: 'status', field: 'SltStatus', label: 'Status', kind: 'status' },
  ],
  payload: (v, editing) => ({
    name: String(v['name'] ?? '').trim(), leaderSellerUUID: v['leaderSellerUUID'] || null,
    status: Number(v['status']), notes: String(v['notes'] ?? '').trim() || null,
    ...(editing ? { revision: Number(v['revision']) } : {}),
  }),
});

@Component({
  selector: 'app-sale-teams', standalone: true, imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleTeamsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(withSaleCrudPermissions(config, 'teams'));
  }
  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return saleDeleteUrl(super.deleteUrlFor(row), row, 'SltRevision');
  }
  protected override validatePayload(v: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(v)) return false;
    if (String(v['name'] ?? '').trim().length > 120) return this.rejectField('name', 'Use at most 120 characters.');
    if (String(v['notes'] ?? '').length > 2000) return this.rejectField('notes', 'Use at most 2000 characters.');
    return true;
  }
}
