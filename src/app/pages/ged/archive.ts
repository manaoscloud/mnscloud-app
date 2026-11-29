import {
  ApplicationRef,
  Component,
  EnvironmentInjector,
  Injector,
  afterNextRender,
  createComponent,
  effect,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { FieldHelpComponent } from '../../shared/forms/field-help';
import { DOCUMENT_REVIEW_OPTIONS, documentCollection } from '../registry/documents';
import { documentRetentionRowActions } from '../registry/document-retention';

export function gedArchiveSnippetText(row: ConfigurableCrudRecord): string {
  const snippet = row['RvtSnippet'];
  if (typeof snippet !== 'string') return '';
  return snippet.replace(/\s+/g, ' ').trim();
}

@Component({
  selector: 'app-ged-archive',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class GedArchivePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly appRef = inject(ApplicationRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly injector = inject(Injector);

  constructor() {
    const api = inject(ApiService),
      dialog = inject(MatDialog),
      auth = inject(AuthService);
    const canReview = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.registry.documents.review');
    const canAssist = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.registry.documents.ai');
    const config = documentCollection('ged/archive', api, dialog, canReview, canAssist);
    const owned = (row: ConfigurableCrudRecord) =>
      documentCollection(
        `ged/dossiers/${row['GedDossierGdsUUID']}/documents`,
        api,
        dialog,
        canReview,
        canAssist,
      );
    super({
      ...config,
      pageTitle: 'ged.archive',
      pageDescription: 'ged.archiveDescription',
      searchPlaceholder: 'ged.archiveSearchHelp',
      serverSideFiltering: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      bulkDelete: false,
      statusFilter: false,
      listFilters: [
        {
          key: 'GedAccountGacUUID',
          label: 'ged.account',
          type: 'search-select',
          span: 1,
          remoteLookup: { endpoint: 'ged/accounts', uuidField: 'GacUUID', labelField: 'GacName' },
        },
        {
          key: 'review',
          label: 'documents.review',
          type: 'select',
          span: 1,
          options: DOCUMENT_REVIEW_OPTIONS,
        },
      ],
      columns: [
        ...config.columns.map((column) =>
          column.id === 'title'
            ? {
                ...column,
                detail: (row: ConfigurableCrudRecord) => gedArchiveSnippetText(row),
              }
            : column,
        ),
        { id: 'account', field: 'GacName', label: 'ged.account' },
        { id: 'dossier', field: 'GdsName', label: 'ged.dossiers' },
        {
          id: 'location',
          field: 'GdsPhysicalLocation',
          label: 'ged.physicalLocation',
        },
      ],
      rowActions: [
        {
          key: 'versions',
          label: 'documents.versions',
          icon: 'history',
          collection: (row) =>
            owned(row).rowActions!.find((a) => a.key === 'versions')!.collection!(row),
        },
        {
          key: 'review',
          label: 'documents.review',
          icon: 'fact_check',
          visible: canReview,
          form: (row) => owned(row).rowActions!.find((a) => a.key === 'review')!.form!(row),
        },
        ...documentRetentionRowActions({
          endpoint: (row) => `ged/dossiers/${row['GedDossierGdsUUID']}/documents`,
          canManage: canReview,
          canDispose: () =>
            hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.ged.dossiers.delete'),
          currentUserUuid: () => auth.user()?.uuid,
          digitization: true,
        }),
      ],
    });
    afterNextRender(() => this.attachSearchFieldHelp());
  }

  private attachSearchFieldHelp(): void {
    const searchField = this.host.nativeElement.querySelector<HTMLElement>(
      '.filter-grid mat-form-field',
    );
    const flex = searchField?.querySelector<HTMLElement>('.mat-mdc-form-field-flex');
    if (!flex || flex.querySelector('mns-field-help')) return;

    let suffix = flex.querySelector<HTMLElement>('.mat-mdc-form-field-icon-suffix');
    let createdSuffix = false;
    if (!suffix) {
      suffix = document.createElement('div');
      suffix.className = 'mat-mdc-form-field-icon-suffix';
      flex.appendChild(suffix);
      createdSuffix = true;
    }

    const helpRef = createComponent(FieldHelpComponent, {
      environmentInjector: this.environmentInjector,
    });
    const updateHelp = () => {
      helpRef.setInput('label', this.t('Search'));
      helpRef.setInput('text', this.t('ged.archiveSearchHelp'));
    };
    updateHelp();
    this.appRef.attachView(helpRef.hostView);
    suffix.appendChild(helpRef.location.nativeElement);

    const lang = toSignal(this.transloco.langChanges$, { injector: this.injector });
    const helpEffect = effect(
      () => {
        lang();
        updateHelp();
      },
      { injector: this.injector },
    );
    this.destroyRef.onDestroy(() => {
      helpEffect.destroy();
      this.appRef.detachView(helpRef.hostView);
      helpRef.destroy();
      if (createdSuffix) suffix?.remove();
    });
  }
}
