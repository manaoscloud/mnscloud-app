import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import {
  GED_REQUEST_STATE_OPTIONS,
  gedRequestCancellable,
  gedRequestPayload,
  gedRequestStateChipClass,
  gedRequestStateText,
} from './requests-helpers';

@Component({
  selector: 'app-ged-requests',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedRequestsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const api = inject(ApiService);
    const router = inject(Router);
    const canWrite = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.dossiers.write');
    super(
      defineCrud({
        endpoint: 'ged/requests',
        uuidField: 'GdrUUID',
        pageTitle: 'ged.requests.title',
        pageDescription: 'ged.requests.description',
        createTitle: 'ged.requests.new',
        emptyLabel: 'ged.requests.empty',
        savedMessage: 'ged.requests.saved',
        canCreate: canWrite(),
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        serverSidePagination: true,
        initialValues: {
          accountUUID: null,
          typeUUID: null,
          title: '',
          notes: '',
          dueDate: '',
        },
        payload: (values) => gedRequestPayload(values),
        fields: [
          {
            key: 'accountUUID',
            source: 'GedAccountGacUUID',
            label: 'ged.account',
            type: 'search-select',
            required: true,
            span: 1,
            remoteLookup: {
              endpoint: 'ged/accounts?status=1',
              uuidField: 'GacUUID',
              labelField: 'GacName',
              selectedLabelField: 'GacName',
            },
          },
          {
            key: 'typeUUID',
            source: 'RegDocumentTypeRdtUUID',
            label: 'documents.type',
            type: 'search-select',
            required: true,
            span: 1,
            remoteLookup: {
              endpoint: 'registry/document-types?status=1',
              uuidField: 'RdtUUID',
              labelField: 'RdtName',
              selectedLabelField: 'RdtName',
            },
          },
          { key: 'title', source: 'GdrTitle', label: 'Title', required: true, span: 1 },
          {
            key: 'dueDate',
            source: 'GdrDueDate',
            label: 'ged.requests.dueDate',
            type: 'date',
            span: 1,
          },
          {
            key: 'notes',
            source: 'GdrNotes',
            label: 'Notes',
            type: 'textarea',
            tab: 'notes',
            span: 4,
          },
        ],
        columns: [
          { id: 'title', field: 'GdrTitle', label: 'Title', kind: 'identity' },
          { id: 'account', field: 'GacName', label: 'ged.account' },
          { id: 'type', field: 'RdtName', label: 'documents.type' },
          { id: 'dueDate', field: 'GdrDueDate', label: 'ged.requests.dueDate', kind: 'date' },
          {
            id: 'state',
            field: 'GdrState',
            label: 'Status',
            kind: 'status',
            value: (row, t) => gedRequestStateText(row, t),
            chipClass: (_value, row) => gedRequestStateChipClass(row),
          },
          { id: 'notes', field: 'GdrNotes', label: 'Notes', optional: true },
        ],
        listFilters: [
          {
            key: 'accountUUID',
            paramKey: 'accountUUID',
            label: 'ged.account',
            type: 'search-select',
            span: 1,
            remoteLookup: { endpoint: 'ged/accounts', uuidField: 'GacUUID', labelField: 'GacName' },
          },
          {
            key: 'state',
            paramKey: 'state',
            label: 'ged.requests.state.label',
            type: 'select',
            span: 1,
            emptyValueLabel: 'ged.retention.filter.all',
            translateOptions: true,
            options: GED_REQUEST_STATE_OPTIONS,
          },
        ],
        rowActions: [
          {
            key: 'dossier',
            label: 'ged.requests.openDossier',
            icon: 'folder_open',
            visible: (row) => !!row['GedDossierGdsUUID'],
            run: async (row) => {
              const dossier = await api.get<ConfigurableCrudRecord>(
                `ged/dossiers/${row['GedDossierGdsUUID']}`,
              );
              await router.navigate(['/ged/dossiers'], {
                queryParams: { search: String(dossier['GdsName'] ?? '') },
              });
            },
          },
          {
            key: 'cancel',
            label: 'ged.requests.cancel',
            icon: 'cancel',
            visible: (row) => canWrite() && gedRequestCancellable(row),
            request: {
              method: 'post',
              endpoint: (row) => `ged/requests/${row['GdrUUID']}/cancel`,
              body: (row) => ({ revision: row['GdrRevision'] }),
              successMessage: 'ged.requests.cancelled',
              confirm: {
                title: 'ged.requests.cancel',
                message: 'ged.requests.cancelConfirm',
                confirmLabel: 'ged.requests.cancel',
              },
            },
          },
        ],
      }),
    );
  }
}
