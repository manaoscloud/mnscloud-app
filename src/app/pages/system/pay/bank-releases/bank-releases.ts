import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { openCrudComponentDialog } from '../../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../../shared/dialog/dialog-events.util';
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
    if (action.key === 'state') {
      const binding = openCrudComponentDialog(
        this.dialog,
        BankReleaseStateDialog,
        'crud-form-dialog',
        { data },
      );
      try {
        const saved = await firstValueFrom(binding.ref.afterClosed());
        if (saved) this.itemsResource.reload();
      } finally {
        binding.stop();
      }
    } else if (action.key === 'history') {
      const binding = openCrudComponentDialog(
        this.dialog,
        BankReleaseHistoryDialog,
        'crud-form-dialog',
        { data },
      );
      bindDialogClosed(binding.ref, () => binding.stop(), this.destroyRef);
    } else if (action.key === 'tenants') {
      const binding = openCrudComponentDialog(
        this.dialog,
        BankReleaseTenantsDialog,
        'crud-form-dialog',
        { data },
      );
      try {
        await firstValueFrom(binding.ref.afterClosed());
        this.itemsResource.reload();
      } finally {
        binding.stop();
      }
    }
  }
}
