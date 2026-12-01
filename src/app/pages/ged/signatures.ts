import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { openGedSignatureSigners } from './signature-signers-dialog';
import {
  GED_SIGNATURE_STATE_OPTIONS,
  gedSignatureCancellable,
  gedSignatureFetchable,
  gedSignatureLevelText,
  gedSignatureNative,
  gedSignatureProviderLabel,
  gedSignatureSignersText,
  gedSignatureStateChipClass,
  gedSignatureStateText,
} from './signature-helpers';

@Component({
  selector: 'app-ged-signatures',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedSignaturesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const dialog = inject(MatDialog);
    const canWrite = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.dossiers.write');
    super(
      defineCrud({
        endpoint: 'ged/signatures',
        uuidField: 'GsrUUID',
        pageTitle: 'ged.signature.requests.title',
        pageDescription: 'ged.signature.requests.description',
        emptyLabel: 'ged.signature.requests.empty',
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        serverSidePagination: true,
        searchEnabled: false,
        fields: [],
        columns: [
          { id: 'document', field: 'RdcTitle', label: 'ged.signature.document', kind: 'identity' },
          {
            id: 'state',
            field: 'GsrState',
            label: 'Status',
            kind: 'status',
            value: (row, t) => gedSignatureStateText(row, t),
            chipClass: (_value, row) => gedSignatureStateChipClass(row),
          },
          {
            id: 'provider',
            field: 'GsrProvider',
            label: 'ged.signature.provider',
            value: (row) => gedSignatureProviderLabel(row['GsrProvider']),
          },
          {
            id: 'level',
            field: 'GsrLevel',
            label: 'ged.signature.levelLabel',
            value: (row, t) => gedSignatureLevelText(row['GsrLevel'], t),
          },
          {
            id: 'signers',
            field: 'GsrSigners',
            label: 'ged.signature.signers',
            value: (row) => gedSignatureSignersText(row),
          },
          {
            id: 'code',
            field: 'GsrVerificationCode',
            label: 'ged.signature.verificationCode',
            copyable: true,
          },
          { id: 'dueDate', field: 'GsrDueDate', label: 'ged.requests.dueDate', kind: 'date' },
          { id: 'sentAt', field: 'GsrSentAt', label: 'ged.signature.sentAt', kind: 'datetime' },
          {
            id: 'signedAt',
            field: 'GsrSignedAt',
            label: 'ged.signature.signedAt',
            kind: 'datetime',
            optional: true,
          },
          {
            id: 'created',
            field: 'GsrDateCreated',
            label: 'Date',
            kind: 'datetime',
            optional: true,
          },
          { id: 'failure', field: 'GsrFailure', label: 'ged.signature.failure', optional: true },
        ],
        listFilters: [
          {
            key: 'state',
            paramKey: 'state',
            label: 'ged.requests.state.label',
            type: 'select',
            span: 1,
            emptyValueLabel: 'ged.retention.filter.all',
            translateOptions: true,
            options: GED_SIGNATURE_STATE_OPTIONS,
          },
        ],
        rowActions: [
          {
            key: 'signers',
            label: 'ged.signature.signersDialog.open',
            icon: 'groups',
            visible: (row) => gedSignatureNative(row),
            run: (row) =>
              openGedSignatureSigners(dialog, {
                uuid: String(row['GsrUUID']),
                title: String(row['RdcTitle'] ?? ''),
                canResend: canWrite(),
              }),
          },
          {
            key: 'cancel',
            label: 'ged.signature.cancel',
            icon: 'cancel',
            visible: (row) => canWrite() && gedSignatureCancellable(row),
            request: {
              method: 'post',
              endpoint: (row) => `ged/signatures/${row['GsrUUID']}/cancel`,
              successMessage: 'ged.signature.cancelled',
              confirm: {
                title: 'ged.signature.cancel',
                message: 'ged.signature.cancelConfirm',
                confirmLabel: 'ged.signature.cancel',
              },
            },
          },
          {
            key: 'fetch-signed',
            label: 'ged.signature.fetchSigned',
            icon: 'download_done',
            visible: (row) => canWrite() && gedSignatureFetchable(row),
            request: {
              method: 'post',
              endpoint: (row) => `ged/signatures/${row['GsrUUID']}/fetch-signed`,
              successMessage: 'ged.signature.fetched',
            },
          },
        ],
      }),
    );
  }
}
