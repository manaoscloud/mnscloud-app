import { Component, DestroyRef, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ConfigurableCrudRecord, CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudFilterAction } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { injectIspAccountApi } from '../../../shared/isp/isp-account-context';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { IspMigrationDialogComponent } from './migration-dialog';
import { IspMigrationDetailDialogComponent } from './migration-detail-dialog';

const states = [
  { value: 'validated', label: 'isp.migration.state.validated' },
  { value: 'applying', label: 'isp.migration.state.applying' },
  { value: 'applied', label: 'isp.migration.state.applied' },
  { value: 'failed', label: 'isp.migration.state.failed' },
];

export function migrationStateChipClass(value: unknown): string {
  return ({ validated: 'chip-queued', applying: 'chip-running', applied: 'chip-success', failed: 'chip-failed' } as Record<string, string>)[String(value)] ?? 'chip-skipped';
}

@Component({
  selector: 'app-isp-migrations',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspMigrationsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const api = injectIspAccountApi('isp/migrations');
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    const auth = inject(AuthService);
    const can = (permission: string) => hasEffectivePermission(auth.user()?.permissions ?? [], permission);
    const openNew = () => {
      const binding = openCrudComponentDialog(dialog, IspMigrationDialogComponent, 'crud-form-dialog', { data: { api, canApply: can('tenant.isp.migrations.write') } });
      bindDialogClosed(binding.ref, () => binding.stop(), destroyRef);
    };
    const openDetail = (row: ConfigurableCrudRecord) => {
      const binding = openCrudComponentDialog(dialog, IspMigrationDetailDialogComponent, 'crud-form-dialog', { data: { api, row, canApply: can('tenant.isp.migrations.write') } });
      bindDialogClosed(binding.ref, () => binding.stop(), destroyRef);
    };
    super(defineCrud({
      endpoint: 'isp/migrations', uuidField: 'ImbUUID', requestApi: api,
      pageTitle: 'isp.migration.pageTitle', pageDescription: 'isp.migration.pageDescription', emptyLabel: 'isp.migration.empty',
      canCreate: false, canEdit: false, canDelete: false, statusFilter: false, searchEnabled: false,
      serverSidePagination: true, initialValues: {}, fields: [],
      filterActions: [{ key: 'new', label: 'isp.migration.new', icon: 'upload_file' }],
      columns: [
        { id: 'file', label: 'isp.migration.file', field: 'ImbFileName', kind: 'identity', rowAction: 'detail' },
        { id: 'sourceKey', label: 'isp.migration.sourceKey', field: 'ImbSourceKey', translateValue: false },
        { id: 'state', label: 'State', field: 'ImbState', kind: 'status', options: states, chipClass: migrationStateChipClass },
        { id: 'rows', label: 'isp.migration.rows', field: 'ImbRowCount', kind: 'number' },
        { id: 'created', label: 'Created at', field: 'ImbDateCreated', kind: 'datetime' },
        { id: 'applied', label: 'isp.migration.appliedAt', field: 'ImbAppliedAt', kind: 'datetime', optional: true },
      ],
      rowActions: [{ key: 'detail', label: 'isp.migration.detail', icon: 'visibility', inline: true, run: (row) => openDetail(row) }],
    }));
    this.launchMigration = openNew;
  }
  private launchMigration: () => void = () => undefined;
  override handleFilterAction(action: ConfigurableCrudFilterAction): void { if (action.key === 'new') this.launchMigration(); }
}
