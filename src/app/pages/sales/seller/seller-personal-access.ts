import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import {
  DataViewerDialogComponent,
  DataViewerDialogData,
} from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import { openCrudTemplateDialog } from '../../../shared/dialog/crud-dialog.util';

export type SellerPersonalAccess = {
  LoginCode?: string;
  TemporaryPassword?: string;
  TemporaryPasswordExpiresAt?: string;
  EmailDelivery?: string;
};

export function sellerAccessEmailNote(delivery: string | undefined): string {
  switch (delivery) {
    case 'sent':
      return 'seller.personalAccess.emailSent';
    case 'no_email':
      return 'seller.personalAccess.noEmail';
    case 'failed':
      return 'seller.personalAccess.emailFailed';
    default:
      return 'seller.personalAccess.emailUnknown';
  }
}

/** Reuse the shared viewer while masking the entire credential dialog in support captures. */
@Component({
  selector: 'app-seller-personal-access',
  standalone: true,
  imports: [DataViewerDialogComponent],
  template: '<mns-data-viewer-dialog data-report-mask [data]="data" />',
})
export class SellerPersonalAccessDialog {
  readonly data = inject<DataViewerDialogData>(MAT_DIALOG_DATA);
}

/** Credentials live only in this dialog, never in seller rows or browser storage. */
export function showSellerPersonalAccess(dialog: MatDialog, access: SellerPersonalAccess): void {
  const data: DataViewerDialogData = {
    title: 'seller.personalAccess.title',
    description: 'seller.personalAccess.instructions',
    details: [
      {
        label: 'Login code',
        value: access.LoginCode ?? '',
        monospace: true,
        copy: true,
        translate: false,
      },
      {
        label: 'Temporary password',
        value: access.TemporaryPassword ?? '',
        monospace: true,
        copy: true,
        secret: true,
        translate: false,
      },
      {
        label: 'Expires at',
        value: access.TemporaryPasswordExpiresAt ?? '',
        kind: 'datetime',
      },
      {
        label: 'seller.personalAccess.email',
        value: sellerAccessEmailNote(access.EmailDelivery),
        translate: true,
        wide: true,
      },
    ],
  };
  const binding = openCrudTemplateDialog(dialog, SellerPersonalAccessDialog, 'crud-form-dialog', {
    data,
  });
  void firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
}
