import { Component, afterNextRender, inject } from '@angular/core';
import { AuthService } from '../../../../services/auth.service';
import { readStoredEnvironmentUUID } from '../../../../core/environment/environment-context';
import { hasEffectivePermission } from '../../../../core/guards/permission.guard';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudSaveContext,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { openDataViewerDialog } from '../../../../shared/data-viewer-dialog/data-viewer-dialog';
import { importPreviewPresentation } from './import-presentation';
import { ImportPreview, WebhostImportSession } from './import-session';

@Component({
  selector: 'mns-webhost-import-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class WebhostImportDialog extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly hostDialog = inject(MatDialogRef<WebhostImportDialog>);
  constructor() {
    super(inject<ConfigurableCrudConfig>(MAT_DIALOG_DATA));
    afterNextRender(() => this.startCreate());
  }
  override closeCollectionDialog(): void {
    this.hostDialog.close();
  }
  override closeDialog(): void {
    super.closeDialog();
    this.hostDialog.close();
  }
  private readonly auth = inject(AuthService);
  private readonly session = new WebhostImportSession(this.api, () => {
    const tenant = readStoredEnvironmentUUID();
    const permissions = this.auth.user()?.permissions ?? [];
    return tenant &&
      hasEffectivePermission(permissions, 'platform.master.access') &&
      hasEffectivePermission(permissions, 'platform.hosting.webhost.manage')
      ? `${tenant}:${this.auth.sessionGeneration()}`
      : '';
  });
  protected override showMetadataSaveSuccess(): boolean {
    return false;
  }
  protected override keepDialogOpenAfterSave(): boolean {
    return true;
  }
  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!this.session.isCurrent())
      return this.rejectField('username', 'webhostImport.invalidPreview');
    return super.validatePayload(payload);
  }
  protected override afterSave(context: ConfigurableCrudSaveContext<ConfigurableCrudRecord>): void {
    this.showPreview(this.session.accept(context.response));
  }
  private showPreview(preview: ImportPreview): void {
    if (!this.session.isCurrent()) return;
    openDataViewerDialog(this.dialog, {
      ...importPreviewPresentation(preview),
      action: {
        label: 'webhostImport.confirm',
        icon: 'visibility',
        run: async () => {
          if (!this.session.isCurrent()) return;
          const confirmed = await this.confirmAction(
            'webhostImport.confirm',
            'webhostImport.notice',
            'webhostImport.confirm',
          );
          if (!this.session.isCurrent()) {
            this.closeDialog();
            return;
          }
          if (!confirmed) {
            this.showPreview(preview);
            return;
          }
          this.saving.set(true);
          try {
            await this.session.confirm();
            if (!this.session.isCurrent()) return;
            this.snack.success(this.t('webhostImport.success'));
            this.closeDialog();
          } catch {
            if (!this.session.isCurrent()) {
              this.closeDialog();
              return;
            }
            this.snack.error(this.t('webhostImport.failed'));
            this.showPreview(preview);
          } finally {
            this.saving.set(false);
          }
        },
      },
    });
  }
}
