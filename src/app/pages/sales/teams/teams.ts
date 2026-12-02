import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { sellerField } from '../commission-shared';

const config = defineCrud({
  endpoint: 'sale/teams', uuidField: 'StmUUID', pageTitle: 'Teams',
  pageDescription: 'Sales teams and their leaders for organizing sellers and tracking shared targets.', createTitle: 'New team', editTitle: 'Edit team',
  bulkDelete: true, initialPageSize: 5, serverSidePagination: true, serverSideFiltering: true,
  initialValues: { name: '', leaderSellerUUID: '', status: 1, notes: '', revision: null },
  fields: [
    { key: 'status', source: 'StmStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'StmName', label: 'Name', required: true, span: 1 },
    { ...sellerField, key: 'leaderSellerUUID', source: 'StmLeaderSslUUID', label: 'Team leader', quickCreate: quickCreateFor('SaleSellerSslUUID') },
    { key: 'revision', source: 'StmRevision', label: 'Revision', hidden: true },
    { key: 'notes', source: 'StmNotes', label: 'Notes', type: 'textarea', tab: 'notes', span: 4, rows: 4 },
  ],
  columns: [
    { id: 'name', field: 'StmName', label: 'Name', kind: 'identity', uuidField: 'StmUUID' },
    { id: 'leader', field: 'LeaderSellerName', label: 'Team leader' },
    { id: 'status', field: 'StmStatus', label: 'Status', kind: 'status' },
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
    const permissions = inject(AuthService).user()?.permissions ?? [];
    super({ ...config,
      canCreate: hasEffectivePermission(permissions, 'tenant.sale.teams.write'),
      canEdit: hasEffectivePermission(permissions, 'tenant.sale.teams.write'),
      canDelete: hasEffectivePermission(permissions, 'tenant.sale.teams.delete'),
    });
  }
  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return `${super.deleteUrlFor(row)}?revision=${Number(row['StmRevision'])}`;
  }
  protected override validatePayload(v: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(v)) return false;
    if (String(v['name'] ?? '').trim().length > 120) return this.rejectField('name', 'Use at most 120 characters.');
    if (String(v['notes'] ?? '').length > 2000) return this.rejectField('notes', 'Use at most 2000 characters.');
    return true;
  }
}
