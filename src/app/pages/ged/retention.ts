import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudColumn,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import {
  documentDisposalChipClass,
  documentDisposalText,
  documentCustomerHoldAtText,
  documentCustomerHoldChipClass,
  documentCustomerHoldText,
  documentLegalHoldChipClass,
  documentLegalHoldText,
  documentRetentionRowActions,
  documentRetentionUntilText,
  gedCustomerMode,
} from '../registry/document-retention';

export const GED_RETENTION_FILTER_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'hold', label: 'ged.retention.filter.hold' },
  { value: 'due', label: 'ged.retention.filter.due' },
  { value: 'requested', label: 'ged.retention.filter.requested' },
];

/** Endpoint of the collection that owns a retention row (versions, hold and disposal live there). */
export function gedRetentionDocumentsEndpoint(row: ConfigurableCrudRecord): string {
  return `ged/dossiers/${row['GedDossierGdsUUID']}/documents`;
}

export const GED_RETENTION_COLUMNS: readonly ConfigurableCrudColumn[] = [
  { id: 'title', field: 'RdcTitle', label: 'Title', kind: 'identity' },
  { id: 'type', field: 'RdtName', label: 'documents.type' },
  { id: 'dossier', field: 'GdsName', label: 'ged.dossiers' },
  { id: 'account', field: 'GacName', label: 'ged.account' },
  {
    id: 'retentionUntil',
    field: 'RdcRetentionUntil',
    label: 'documents.retention.until',
    value: (row, t) => documentRetentionUntilText(row, t),
  },
  {
    id: 'legalHold',
    field: 'RdcLegalHold',
    label: 'documents.retention.legalHold',
    kind: 'status',
    value: (row, t) => documentLegalHoldText(row, t),
    chipClass: (_value, row) => documentLegalHoldChipClass(row),
  },
  { id: 'holdReason', field: 'RdcLegalHoldReason', label: 'documents.retention.holdReason' },
  {
    id: 'customerHold',
    field: 'RdcCustomerHold',
    label: 'documents.retention.customerHold',
    kind: 'status',
    value: (row, t) => documentCustomerHoldText(row, t),
    chipClass: (_value, row) => documentCustomerHoldChipClass(row),
  },
  {
    id: 'customerHoldReason',
    field: 'RdcCustomerHoldReason',
    label: 'documents.retention.customerHoldReason',
  },
  {
    id: 'customerHoldAt',
    field: 'RdcCustomerHoldAt',
    label: 'documents.retention.customerHoldAt',
    value: (row) => documentCustomerHoldAtText(row),
  },
  {
    id: 'disposal',
    field: 'RdcDisposalState',
    label: 'documents.retention.disposal',
    kind: 'status',
    value: (row, t) =>
      gedCustomerMode(row) && !row['RdcDisposalState']
        ? t('ged.retention.customerModeDisposalHint')
        : documentDisposalText(row, t),
    chipClass: (_value, row) => documentDisposalChipClass(row),
  },
  {
    id: 'disposalReason',
    field: 'RdcDisposalReason',
    label: 'documents.retention.disposalReason',
  },
];

@Component({
  selector: 'app-ged-retention',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedRetentionPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const router = inject(Router);
    const canReview = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.registry.documents.review');
    super(
      defineCrud({
        endpoint: 'ged/retention',
        uuidField: 'RdcUUID',
        pageTitle: 'ged.retention.title',
        pageDescription: 'ged.retention.description',
        emptyLabel: 'ged.retention.empty',
        canCreate: false,
        canEdit: false,
        canDelete: false,
        statusFilter: false,
        serverSidePagination: true,
        listFilters: [
          {
            key: 'filter',
            paramKey: 'filter',
            label: 'ged.retention.filter.label',
            type: 'select',
            span: 1,
            emptyValueLabel: 'ged.retention.filter.all',
            translateOptions: true,
            options: GED_RETENTION_FILTER_OPTIONS,
          },
        ],
        columns: [...GED_RETENTION_COLUMNS],
        fields: [],
        rowActions: [
          {
            key: 'dossier',
            label: 'ged.retention.openDossier',
            icon: 'folder_open',
            run: async (row) => {
              await router.navigate(['/ged/dossiers'], {
                queryParams: { search: String(row['GdsName'] ?? '') },
              });
            },
          },
          ...documentRetentionRowActions({
            endpoint: gedRetentionDocumentsEndpoint,
            canManage: canReview,
            canDispose: () =>
              hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.dossiers.delete'),
            currentUserUuid: () => auth.user()?.uuid,
          }),
        ],
      }),
    );
  }
}
