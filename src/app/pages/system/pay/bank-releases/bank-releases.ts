import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  BankReleaseDialogData,
  BankReleaseHistoryDialog,
  BankReleaseStateDialog,
  BankReleaseTenantsDialog,
} from './bank-releases-dialogs';
import { bankReleasesConfig } from './bank-releases-crud';

@Component({
  selector: 'app-pay-bank-releases',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SystemPayBankReleasesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(bankReleasesConfig);
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    const data: BankReleaseDialogData = {
      provider: String(row['provider'] ?? ''),
      state: String(row['state'] ?? ''),
      checklistRef: String(row['checklistRef'] ?? ''),
    };
    const panel = { panelClass: 'crud-form-dialog', width: '720px', maxWidth: '95vw', data };
    if (action.key === 'state') {
      const saved = await firstValueFrom(
        this.dialog.open(BankReleaseStateDialog, panel).afterClosed(),
      );
      if (saved) this.itemsResource.reload();
    } else if (action.key === 'history') {
      this.dialog.open(BankReleaseHistoryDialog, { ...panel, width: '900px' });
    } else if (action.key === 'tenants') {
      await firstValueFrom(
        this.dialog.open(BankReleaseTenantsDialog, { ...panel, width: '900px' }).afterClosed(),
      );
      this.itemsResource.reload();
    }
  }
}
