import { IspAccountSelectorComponent } from '../../isp/isp-account-selector';
import { resaleAccountsRoute } from '../../../pages/resale/resale-account-modules';
import { ispAccountApi } from '../../isp/isp-account-context';
import { crudUpdateUrl } from './crud-update-url';
import { buildCsv, csvFilename, downloadCsv } from '../../export/csv';
import { printHtml, printListHtml } from '../../print/print-html';
import { LIST_EXPORT_CAP, fetchAllListPages } from './crud-list-export';
import { registryWorkspaceApi } from './registry-workspace-api';
import { commerceAccountApi } from './commerce-account-api';
import { crudReportMask } from './crud-report-mask';
import { PhoneDialer } from '../../phone-dock/phone-dialer';
import { generateCrudPassword } from './password-generation';
import { PhoneInputComponent } from '../../phone-input/phone-input.component';
import {
  apiErrorMessage,
  CREATED_RECORD_IDENTIFIER_MISSING,
  isHttpError,
  OPERATION_FAILED_MESSAGE,
} from '../../../core/api-error-message';
import { ApiErrorToastService, offersProblemReport } from '../../../core/api-error-toast.service';
import { remoteLookupParameters } from './remote-lookup-parameters';
import { isRecordUUID, shortRecordUUID } from './record-uuid-label';
import { MNS_MENU } from '../../menu/mns-menu';
import type { ComponentType } from '@angular/cdk/portal';
import {
  CrudDensity,
  CrudViewPreferences,
  DEFAULT_CRUD_VIEW,
  crudViewStorageKey,
  isCrudColumnVisible,
  isDefaultCrudView,
  readCrudViewPreferences,
  setCrudColumnVisible,
  writeCrudViewPreferences,
} from './crud-view-preferences';

/** Revealed secrets hide again after this delay. */
const SECRET_REVEAL_MS = 10_000;
/** Table view menus with more columns than this offer a column search. */
const COLUMN_SEARCH_MIN = 8;
import { resolveCrudFieldHelp } from './crud-field-help';
import { crudFieldSpan, TEXTAREA_ROWS } from './crud-field-layout';
import { FieldHelpComponent } from '../../forms/field-help';
import { ListFieldComponent, ListFieldConfig } from '../../forms/list-field';
import {
  ListItemKind,
  parseListValue,
  listPayload,
  validListItem,
} from '../../forms/list-field-value';
import { CheckboxGroupFieldComponent } from '../../forms/checkbox-group-field';
import { AsyncOperationsService } from '../../operations/async-operations.service';
import {
  Directive,
  DestroyRef,
  ElementRef,
  Injector,
  TemplateRef,
  Type,
  afterNextRender,
  computed,
  effect,
  inject,
  resource,
  runInInjectionContext,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgClass, NgComponentOutlet, NgTemplateOutlet } from '@angular/common';

import { firstValueFrom, map, Observable } from 'rxjs';

import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import {
  MatDialog,
  MatDialogConfig,
  MatDialogModule,
  MatDialogRef,
  MatDialogState,
} from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTabGroup, MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';

import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import type { MutationOptions } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { formatDateOnly } from '../../date-time/date-only';
import { SnackbarService } from '../../../services/snackbar.service';
import { SystemParameterService } from '../../../services/system-parameter.service';
import {
  CurrencyMaskDirective,
  parseCurrencyAmount,
} from '../../currency-mask/currency-mask.directive';
import { DateMaskDirective } from '../../date-mask/date-mask.directive';
import { MnsOverflowTooltipDirective } from '../../overflow-tooltip/overflow-tooltip.directive';
import { formatDateInput, toDateOnly } from '../../date-mask/date-input-format';
import { MnsDateAdapterModule } from '../../date-mask/mns-date-adapter.module';
import { CrudDialogBinding, openCrudTemplateDialog } from '../../dialog/crud-dialog.util';
import { CONFIGURABLE_CRUD_QUICK_CREATE, quickCreateRegistryEntry } from './quick-create';
import {
  CONFIGURABLE_CRUD_EMBEDDED,
  ConfigurableCrudEmbeddedHost,
} from './configurable-crud-embedded';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import { bindDialogClosed } from '../../dialog/dialog-events.util';
import {
  MnsSearchSelectFieldComponent,
  MnsSearchSelectFieldOption,
} from '../../forms/mns-search-select-field/mns-search-select-field';
import { MnsPermissionTreeFieldComponent } from '../../forms/mns-permission-tree-field/mns-permission-tree-field';
import { SecretContentFieldComponent } from '../../secret-content/secret-content-field';
import { FieldInvalidDirective } from '../../forms/field-invalid.directive';
import {
  FieldError,
  customFieldError,
  fieldError,
  focusFirstInvalidField,
  isBlankFieldValue,
  missingFieldsToast,
} from '../../forms/field-validation';
import { apiErrorFields } from '../../../services/api-error-fields';
import { RefreshButtonComponent } from '../../refresh-button/refresh-button';
import { ReportProblemButtonComponent } from '../../support-report-dialog/report-problem-button';
import { SlowConfirmDialogComponent } from '../../slow-confirm-dialog/slow-confirm-dialog';
import {
  buildFileUploadViewModel,
  createInitialFileUploadProgress,
  FileUploadExecution,
  FileUploadProgress,
  runFileUploadExecution,
} from '../../upload/file-upload-progress';

export const CONFIGURABLE_CRUD_IMPORTS = [
  IspAccountSelectorComponent,
  FieldInvalidDirective,
  FieldHelpComponent,
  ReportProblemButtonComponent,
  CheckboxGroupFieldComponent,
  ListFieldComponent,
  SecretContentFieldComponent,
  RouterLink,
  RefreshButtonComponent,
  MatBadgeModule,
  MatButtonModule,
  MatCardModule,
  MatCheckboxModule,
  MatChipsModule,
  MatDatepickerModule,
  MatDialogModule,
  MatFormFieldModule,
  MatIconModule,
  MatInputModule,
  MatMenuModule,
  MNS_MENU,
  MatPaginatorModule,
  MatProgressBarModule,
  MatProgressSpinnerModule,
  MatSelectModule,
  MatSortModule,
  MatTableModule,
  MatTabsModule,
  PhoneInputComponent,
  MatTooltipModule,
  NgTemplateOutlet,
  NgComponentOutlet,
  NgClass,
  MnsSearchSelectFieldComponent,
  MnsPermissionTreeFieldComponent,
  TranslocoPipe,
  CurrencyMaskDirective,
  DateMaskDirective,
  MnsDateAdapterModule,
  MnsOverflowTooltipDirective,
];

export type ConfigurableCrudRecord = Record<string, unknown>;

export type ConfigurableCrudOption = MnsSearchSelectFieldOption & {
  value: string | number | boolean | null;
  label: string;
};

export type ConfigurableCrudQuickCreateResult = {
  option: ConfigurableCrudOption | null;
  response?: unknown;
  payload?: ConfigurableCrudRecord;
};

export type ConfigurableCrudQuickCreateContext = {
  editing: boolean;
  values: ConfigurableCrudRecord;
};

/**
 * Opens the referenced resource's canonical configurable CRUD page (`component` or lazy
 * `loadComponent`) in quick-create mode. Never point this at a lightweight duplicate form.
 */
export type ConfigurableCrudQuickCreateConfig = {
  /** Explicit related-resource values, calculated from the parent form; never authority. */
  initialValues?:
    | ConfigurableCrudRecord
    | ((context: ConfigurableCrudQuickCreateContext) => ConfigurableCrudRecord);
  enabled?: boolean | ((context: ConfigurableCrudQuickCreateContext) => boolean);
  label?: string;
  component?: Type<unknown>;
  loadComponent?: () => Promise<Type<unknown>>;
  /** Effective permission required to create the referenced record (e.g. master-only resources). */
  permission?: string;
  /** Route data the referenced page reads (e.g. `scope`, a catalog kind) when opened in place. */
  routeData?: Record<string, unknown>;
};

export type ConfigurableCrudFieldType =
  | 'secret-content'
  | 'time'
  | 'datetime'
  | 'text'
  | 'email'
  | 'password'
  | 'number'
  | 'currency'
  | 'phone'
  | 'color'
  | 'date'
  | 'select'
  | 'list'
  | 'checkbox-group'
  | 'multi-select'
  | 'search-select'
  | 'permission-tree'
  | 'status'
  | 'textarea'
  | 'file';

export type ConfigurableCrudPostalCodeLookup = {
  enabledWhen?: (values: ConfigurableCrudRecord) => boolean;
  streetKey?: string;
  districtKey?: string;
  complementKey?: string;
  cityKey?: string;
  stateKey?: string;
  countryKey?: string;
  /** Receives the IBGE municipality code (7 digits) of Brazilian postal codes. */
  municipalityCodeKey?: string;
  numberKey?: string;
};

export type ConfigurableCrudField = {
  remoteLookup?: {
    endpoint: string;
    uuidField: string;
    labelField: string;
    /** Optional secondary line of each option (for example an e-mail). */
    descriptionField?: string;
    /** Translate or derive the secondary option line. */
    description?: (row: ConfigurableCrudRecord, translate: (key: string) => string) => string;
    /** Adapt a polymorphic lookup row to a stable UI identity before rendering. */
    mapItem?: (row: ConfigurableCrudRecord) => ConfigurableCrudRecord;
    selectedLabel?: (row: ConfigurableCrudRecord) => string;
    parameterValue?: (parameter: string, value: unknown) => unknown;
    selectedLabelField?: string;
    /** Query parameter -> parent form field. Waits until all bound values are present. */
    parameters?: Readonly<Record<string, string>>;
    /** When true, an empty parent value drops the parameter instead of holding the lookup back. */
    optionalParameters?: boolean;
    /**
     * Form field -> field of the selected item. On selection, each empty (or previously filled)
     * target receives the item's value; values typed by the operator are never overwritten.
     */
    fill?: Readonly<Record<string, string>>;
    /**
     * On create only, a target still equal to its `initialValues` default counts as automatic and
     * may receive the item's value; typed values and records being edited are never overwritten.
     */
    fillReplacesCreateDefault?: boolean;
    searchParam?: string;
    /** `false` when the endpoint ignores `search`: the lookup filters the loaded options locally. */
    searchEnabled?: boolean;
    /** Option values never offered (for example the record the action starts from). */
    exclude?: readonly string[];
    /** Awaited before every page is requested (for example to load what `accept` needs). */
    prepare?: () => Promise<void>;
    /** Items that are not accepted are never offered. */
    accept?: (item: ConfigurableCrudRecord) => boolean;
  };
  key: string;
  /** Explicit capture classification for non-secret controls with credential-like names. */
  reportMask?: boolean;
  label: string;
  labelWhen?: (context: ConfigurableCrudFieldContext) => string;
  /** Set to false for protocol/vendor terms that must remain literal. */
  translateLabel?: boolean;
  source?: string;
  /** Maps a persisted value into the field value used by the generic form. */
  fromRecord?: (value: unknown, row: ConfigurableCrudRecord) => unknown;
  payloadKey?: string;
  format?: 'json';
  listItem?: ListItemKind;
  listPlaceholder?: string;
  type?: ConfigurableCrudFieldType;
  typeWhen?: (context: ConfigurableCrudFieldContext) => ConfigurableCrudFieldType;
  tab?:
    | 'record'
    | 'contacts'
    | 'public'
    | 'address'
    | 'financial'
    | 'network'
    | 'routing'
    | 'storage'
    | 'monitoring'
    | 'match'
    | 'transform'
    | 'authentication'
    | 'limits'
    | 'fiscal'
    | 'diagnostics'
    | 'codecs'
    | 'retention'
    /** Opening hours of a place (Registry › Locations). */
    | 'hours'
    /** Expert settings with safe defaults: never needed for the record to work. */
    | 'advanced'
    | 'notes'
    /** Brand per client (Settings › Themes): App, POS, Pulse, PhoneWeb and InfraGIS. */
    | 'brandApp'
    | 'brandPos'
    | 'brandPulse'
    | 'brandPhoneweb'
    | 'brandInfragis'
    | 'loginApp'
    | 'loginPulse'
    | 'loginPos'
    | 'loginPhoneweb'
    | 'loginInfragis';
  addressSection?: string;
  /**
   * Grid columns of composite controls only (file, checkbox group, permission tree, secret
   * content). Single-line controls are always `span-1` and text areas `span-4`
   * (`crud-field-layout.ts`); `npm run check:crud:fields` rejects other values for them, unless
   * the field sets `wideField: true`.
   */
  span?: 1 | 2 | 3 | 4;
  /**
   * User-decided exception to the layout baseline: this single-line control keeps its declared
   * `span`. The field says `// wide-field: <why>` on the line above (`check:crud:fields`).
   */
  wideField?: boolean;
  lineFillAfter?: 1 | 2 | 3;
  breakBefore?: boolean;
  breakBeforeWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  postalLookup?: ConfigurableCrudPostalCodeLookup;
  /** Visible rows of a permission tree. Text areas always show four rows. */
  rows?: number;
  required?: boolean;
  /** Numeric value that must be greater than zero when filled (amounts, quantities). */
  positive?: boolean;
  /** Optional text length bounds enforced by the shared form validator. */
  minLength?: number;
  maxLength?: number;
  hidden?: boolean;
  placeholder?: string;
  autocomplete?: string;
  /** Generated credential length; APIs remain responsible for credential policy. */
  generatedPasswordLength?: number;
  /** Discriminator field for a structured secret editor. */
  contentTypeKey?: string;
  accept?: string;
  /** ISO 4217 code used when the record does not carry its own currency field. */
  currencyCode?: string;
  /** Key holding the ISO 4217 code for this monetary value. */
  currencyKey?: string;
  options?: readonly ConfigurableCrudOption[];
  optionsWhen?: (context: ConfigurableCrudFieldContext) => readonly ConfigurableCrudOption[];
  /**
   * FK quick-create. Omitted: resolved from `QUICK_CREATE_REGISTRY` by `source`. `false` opts
   * out and requires `quickCreateExemptReason` (enforced by `npm run check:crud:fk`).
   */
  quickCreate?: ConfigurableCrudQuickCreateConfig | false;
  quickCreateExemptReason?: string;
  /** Set to false for protocol/vendor option labels that must remain literal. */
  translateOptions?: boolean;
  /** Enables multiple selection for a searchable relation field. */
  multiple?: boolean;
  /**
   * Single remote relation only: when creating and the first unfiltered page has exactly one
   * option, select it. The operator still sees and can change it; nothing is selected on edit.
   */
  autoSelectSingle?: boolean;
  /**
   * Single remote relation only: when creating and the first unfiltered page has a matching
   * option, select it. The operator still sees and can change it; nothing is selected on edit.
   */
  autoSelectWhen?: (item: ConfigurableCrudRecord) => boolean;
  /**
   * Multiple remote relation only: when creating, select every option of the first unfiltered
   * window (up to 200) so the operator unticks exceptions instead of picking each one.
   */
  autoSelectAll?: boolean;
  loading?: () => boolean;
  hiddenWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  requiredWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  disabledWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  /** Date field only: earlier dates are not selectable (the API still validates). */
  minToday?: boolean;
  /** Date field only: latest selectable date, counted from today (the API still validates). */
  maxTodayDays?: number;
  /** Optional supplementary guidance; translated and rendered by the shared help control. */
  help?: string;
  helpWhen?: (context: ConfigurableCrudFieldContext) => string;
  /** Interpolation values for the guidance key (e.g. `{{ ip }}`), so the text stays translatable. */
  helpParams?: (context: ConfigurableCrudFieldContext) => Record<string, string | number>;
  suffixButtons?: readonly ConfigurableCrudFieldSuffixButton[];
};

export type ConfigurableCrudFieldSuffixButton = {
  icon: string;
  tooltip: string;
  color?: 'primary' | 'accent' | 'warn';
  visibleWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  disabledWhen?: (context: ConfigurableCrudFieldContext) => boolean;
  onClick: (
    context: ConfigurableCrudFieldContext,
    host: ConfigurableCrudPageBase<any>,
  ) => void | Promise<void>;
};

export type ConfigurableCrudFieldContext = {
  editing: boolean;
  values: ConfigurableCrudRecord;
};

export type ConfigurableCrudCopyAction = {
  key: string;
  label: string;
  addressSection?: string;
  defaultEnabled?: boolean;
  summaryLabel?: string;
  fromPrefix: string;
  toPrefix: string;
  fields: readonly string[];
};

export type ConfigurableCrudAddressSection = {
  key: string;
  label: string;
};

export type ConfigurableCrudAddressSectionView = ConfigurableCrudAddressSection & {
  fields: readonly ConfigurableCrudField[];
  copyActions: readonly ConfigurableCrudCopyAction[];
};

export type ConfigurableCrudColumn = {
  /** Disable sort controls for fields unsupported by the server. */
  sortable?: boolean;
  id: string;
  label: string;
  field?: string;
  uuidField?: string;
  kind?:
    | 'identity'
    | 'related'
    | 'status'
    | 'boolean'
    | 'text'
    | 'date'
    | 'date-only'
    | 'datetime'
    | 'currency'
    | 'number'
    | 'image'
    | 'checkbox'
    /** Credential shown masked, with per-row show (auto-hides) and copy actions. */
    | 'secret'
    /** Phone number with click-to-call through the App phone dock (when the tenant has PhoneWeb). */
    | 'phone';
  lookupKey?: string;
  className?: string;
  cellClass?: (row: ConfigurableCrudRecord) => string;
  options?: readonly ConfigurableCrudOption[];
  chipClass?: (value: unknown, row: ConfigurableCrudRecord) => string;
  currencyField?: string;
  currencyCode?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  translateValue?: boolean;
  /** Renders a copy action beside the displayed value when the record has a value. */
  copyable?: boolean;
  /**
   * `secret` columns whose value is not in the list: fetched only on Show/Copy (for example a
   * generated password revealed by a dedicated audited endpoint) and dropped again on hide.
   */
  secretLoader?: (row: ConfigurableCrudRecord) => Promise<string>;
  /** With `secretLoader`: whether this row has a value to load (defaults to true). */
  secretAvailable?: (row: ConfigurableCrudRecord) => boolean;
  hiddenWhen?: () => boolean;
  /**
   * Computed display value (also used for sorting); `translate` resolves Transloco keys and
   * `filters` holds the applied list filter values (for example a test number).
   */
  value?: (
    row: ConfigurableCrudRecord,
    translate: (key: string) => string,
    filters: Readonly<Record<string, string | number | boolean | null>>,
  ) => string;
  /** Optional tooltip key shown on the column header (and checkbox cells). */
  headerTooltip?: string;
  /** Interactive checkbox cell used by read-only preference matrices. */
  checkboxChecked?: (row: ConfigurableCrudRecord) => boolean;
  checkboxDisabled?: (row: ConfigurableCrudRecord) => boolean;
  checkboxLabel?: (row: ConfigurableCrudRecord) => string;
  checkboxChange?: (row: ConfigurableCrudRecord, checked: boolean) => void;
  /** Material icon shown before a text cell value or inside a status chip (for example the resource type). */
  icon?: (row: ConfigurableCrudRecord) => string;
  /** Secondary line under identity/related values, shown instead of the UUID when not empty. */
  detail?: (row: ConfigurableCrudRecord, translate: (key: string) => string) => string;
  /** Key of a row action: the cell value becomes a link that runs it (when the action is visible). */
  rowAction?: string;
  /**
   * Maximum width of the single-line cell value before it is truncated with an ellipsis (the
   * full value shows in a tooltip). Defaults to `lg` for text, identity and related columns.
   */
  width?: ConfigurableCrudColumnWidth;
  /** Displayed when a formatted column has no value. */
  emptyValue?: string;
  /** Hidden by default; users can show it from the table view menu. */
  optional?: boolean;
  /** Show the cell only for rows matching this predicate (the column remains in the table). */
  visibleWhen?: (row: ConfigurableCrudRecord) => boolean;
};

export type ConfigurableCrudColumnWidth = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export type ConfigurableCrudListFilter = {
  /** Label for the empty/default query value (defaults to All). */
  emptyValueLabel?: string;
  remoteLookup?: ConfigurableCrudField['remoteLookup'];
  key: string;
  label: string;
  paramKey?: string;
  /** `text` is a free-form input applied like Search (Enter or Apply). */
  type: 'select' | 'search-select' | 'text' | 'date';
  /**
   * Client-side predicate over the loaded rows. A filter with `match` is never sent to the API
   * (for example testing a number against each row regex).
   */
  match?: (row: ConfigurableCrudRecord, value: string | number | boolean) => boolean;
  /** List filters follow the standard single-column grid contract. */
  span?: 1;
  placeholder?: string;
  emptyLabel?: string;
  loading?: () => boolean;
  options?: readonly ConfigurableCrudOption[];
  translateOptions?: boolean;
  hiddenWhen?: () => boolean;
};

export type ConfigurableCrudListSummaryItem = {
  key: string;
  /** Translation key. */
  label: string;
  value: number;
  /** Status chip class (`chip-success`, `chip-failed`, `chip-warning`, `chip-skipped`, ...). */
  chipClass: string;
  /** Translation key. */
  tooltip?: string;
};

/**
 * Toolbar action on the selected records (besides "Delete selected"): the table shows the selection
 * checkboxes whenever a visible bulk action exists, and the button appears with a selection.
 * `run` gets the selected UUIDs (also those on other server pages) and the selected rows loaded on
 * this page; the selection is cleared when it resolves to `true`.
 */
export type ConfigurableCrudBulkAction = {
  key: string;
  /** Translation key. */
  label: string;
  icon: string;
  tooltip?: string;
  color?: 'primary' | 'warn';
  /** At most this many records per run (the button explains it when the selection is larger). */
  max?: number;
  visible?: () => boolean;
  /** Optional declarative request for actions whose selected ids are sent to one endpoint. */
  request?: {
    method: 'post' | 'put' | 'delete';
    endpoint: (ids: string[], rows: ConfigurableCrudRecord[]) => string;
    body?: (ids: string[], rows: ConfigurableCrudRecord[]) => ConfigurableCrudRecord;
  };
  run: (ids: string[], rows: ConfigurableCrudRecord[]) => boolean | void | Promise<boolean | void>;
};

export type ConfigurableCrudRowAction = {
  key: string;
  label: string;
  icon: string;
  tooltip?: string;
  /** When true, renders directly as an icon button in the row actions column instead of inside the 3-dots menu. */
  inline?: boolean;
  visible?: (row: ConfigurableCrudRecord) => boolean;
  /**
   * Keeps the action listed but disabled for this row; the returned translation key tells the
   * user why (shown under the label). Return `null` when the action is available.
   */
  disabledReason?: (row: ConfigurableCrudRecord) => string | null;
  navigate?: (row: ConfigurableCrudRecord) => string[];
  collection?: (row: ConfigurableCrudRecord) => ConfigurableCrudConfig;
  form?: (row: ConfigurableCrudRecord) => ConfigurableCrudConfig;
  /** Declarative one-click API call (for example "set as cover"); reloads the list on success. */
  request?: ConfigurableCrudRowActionRequest;
  /** Client-side action (for example downloading a private file); also works inside collection dialogs. */
  run?: (row: ConfigurableCrudRecord) => void | Promise<void>;
};

export type ConfigurableCrudRowActionRequest = {
  method: 'post' | 'put' | 'delete';
  endpoint: (row: ConfigurableCrudRecord) => string;
  /** Request body; defaults to `{}`. */
  body?: (row: ConfigurableCrudRecord) => Record<string, unknown>;
  successMessage: string;
  confirm?: { title: string; message: string; confirmLabel?: string };
};

export type ConfigurableCrudRelatedCollectionColumn = {
  id: string;
  label: string;
  field?: string;
  kind?: 'text' | 'number' | 'status' | 'related' | 'identity';
  uuidField?: string;
  lookupKey?: string;
  /** Computed display value; `translate` resolves Transloco keys. */
  value?: (row: ConfigurableCrudRecord, translate: (key: string) => string) => string;
};

/**
 * Child records edited inside a parent form tab. The tab renders the global table
 * (`ConfigurableCrudEmbeddedCollection`): search, status filter, density, columns, pagination,
 * mobile cards, report problem and the standard create/edit dialog for `fields`.
 */
export type ConfigurableCrudRelatedCollection = {
  tab?: 'contacts' | 'fiscal';
  visible?: () => boolean;
  /** Reuse a canonical collection configuration for an embedded read-only summary. */
  config?: (parentUUID: string) => ConfigurableCrudConfig;
  key: string;
  label: string;
  emptyLabel: string;
  serverSidePagination?: boolean;
  listFilters?: readonly ConfigurableCrudListFilter[];
  bulkDelete?: ConfigurableCrudBulkDelete;
  /** Label of the header create button (defaults to `New`). */
  addLabel?: string;
  /** Full accessible action text for the abbreviated create label. */
  addTooltip?: string;
  /** Title of the create dialog (defaults to `addLabel`, then `New`). */
  createTitle?: string;
  /** Title of the edit dialog; editing needs `updateEndpoint`. */
  editTitle?: string;
  dialogDescription?: string;
  savedMessage?: string;
  deletedMessage?: string;
  endpoint: (parentUUID: string) => string;
  deleteEndpoint: (parentUUID: string, row: ConfigurableCrudRecord) => string;
  /** Update route without the record UUID (the table appends it); enables the edit action. */
  updateEndpoint?: (parentUUID: string) => string;
  /** Optional bulk lifecycle endpoint for embedded collections. */
  bulkDeleteEndpoint?: (parentUUID: string) => string;
  /** Optional bulk lifecycle payload for embedded collections. */
  bulkDeletePayload?: (rows: ConfigurableCrudRecord[]) => ConfigurableCrudRecord;
  uuidField: string;
  initialValues: ConfigurableCrudRecord;
  fields: readonly ConfigurableCrudField[];
  columns: readonly ConfigurableCrudRelatedCollectionColumn[];
  payload?: (values: ConfigurableCrudRecord) => ConfigurableCrudRecord;
  /** Declarative per-row API actions rendered before delete; the collection reloads on success. */
  rowActions?: readonly ConfigurableCrudRelatedRowAction[];
  /**
   * Table component of this collection, when its dialog flow needs more than declared fields (for
   * example values written to a vault through queued operations). It must extend
   * `ConfigurableCrudEmbeddedCollection`, so the tab still renders the global table.
   */
  component?: () => Promise<Type<unknown>>;
};

export type ConfigurableCrudRelatedRowAction = {
  key: string;
  label: string;
  icon: string;
  visible?: (row: ConfigurableCrudRecord) => boolean;
  request: ConfigurableCrudRowActionRequest;
};

export type ConfigurableCrudFilterAction = {
  key: string;
  label: string;
  icon: string;
  tooltip?: string;
  badge?: () => number | null | undefined;
};

/**
 * Optional contextual action group rendered before the standard Apply/Clear controls.
 * Pages opt in explicitly, so the default CRUD filter layout remains unchanged.
 */
export type ConfigurableCrudFilterActionMenu = {
  label: string;
  icon: string;
  tooltip?: string;
  actions: readonly ConfigurableCrudFilterAction[];
};

export type ConfigurableCrudStatusMode = 'number' | 'string';

export type ConfigurableCrudFormNotice = {
  tone?: 'info' | 'warning';
  icon?: string;
  message: string;
  actionLabel?: string;
  onAction?: (host: ConfigurableCrudPageBase<any>) => void | Promise<void>;
};

export type ConfigurableCrudConfig = {
  /** Optional grouping of the current server page; all mutations keep the canonical row actions. */
  board?: {
    groupField: string;
    groupLabelField: string;
    titleField: string;
    detailColumn: ConfigurableCrudColumn;
  };
  authenticationAfterFiscal?: boolean;
  formTabActions?: readonly {
    tab: 'fiscal' | 'limits' | 'contacts';
    label: string;
    help: string;
    icon: string;
    disabled?: () => boolean;
    run: (host: ConfigurableCrudPageBase<any>) => void | Promise<void>;
  }[];
  saveAndContinue?: boolean;
  collectionDialog?: boolean;
  formOnly?: boolean;
  /** Load the canonical record before opening an existing-record form. */
  editRecordUUID?: string;
  /** Set by `ConfigurableCrudEmbeddedCollection`: the table renders inside a parent form tab. */
  embedded?: boolean;
  /** Label of the header create button (defaults to `New`). */
  createLabel?: string;
  /** Full accessible action text for the abbreviated create label. */
  createTooltip?: string;
  /**
   * Read-only global table (`mns-global-table`): no filters, header actions, create, edit, delete
   * or selection; sorting, density, columns, pagination, mobile cards and row actions remain.
   */
  readOnly?: boolean;
  /** Local rows instead of an API list (dashboards and result panels); `endpoint` is not read. */
  rows?: () => readonly ConfigurableCrudRecord[];
  /** Loading state of local `rows`. */
  rowsLoading?: () => boolean;
  /** Change this value to return a local table to its first page. */
  paginationReset?: () => unknown;
  /** `false` hides the paginator when the page paginates the rows itself. */
  pagination?: boolean;
  defaultCurrencyFields?: readonly string[];
  defaultCurrencyScope?: 'master' | 'tenant';
  payload?: (values: ConfigurableCrudRecord, editing: boolean) => ConfigurableCrudRecord;
  endpoint: string;
  /** Optional read projection; writes keep using endpoint. */
  listUrl?: string;
  /** Maps a non-standard API list envelope to the rows and total used by the CRUD loader. */
  listResponse?: (data: unknown) => {
    items: ConfigurableCrudRecord[];
    total?: number;
  };
  /** Optional query encoding for APIs with a single sort parameter. */
  sortQuery?: (field: string, direction: string) => Readonly<Record<string, string>>;
  /** Optional lifecycle endpoint when a resource reads from a projection but creates elsewhere. */
  createEndpoint?: string;
  /** String: base URL with UUID appended. Callback: complete URL, without automatic UUID suffix. */
  updateEndpoint?: string | ((row: ConfigurableCrudRecord) => string);
  /** Optional lifecycle endpoint for delete. The resolver supports mixed lifecycle rows. */
  deleteEndpoint?: string | ((row: ConfigurableCrudRecord) => string);
  /** Resource-specific concurrency precondition, e.g. the revision confirmed by the user. */
  deletePayload?: (row: ConfigurableCrudRecord) => ConfigurableCrudRecord;
  /** Optional lifecycle endpoint for bulk delete. */
  bulkDeleteEndpoint?: string;
  /** Preconditions captured from selected rows, such as optimistic revisions. */
  bulkDeletePayload?: (rows: ConfigurableCrudRecord[]) => ConfigurableCrudRecord;
  uuidField: string;
  pageTitle: string;
  pageDescription: string;
  createTitle: string;
  editTitle: string;
  dialogDescription: string;
  searchPlaceholder: string;
  emptyLabel: string;
  deleteTitle: string;
  deleteMessage: string;
  deleteSelectedTitle: string;
  deleteSelectedMessage: string;
  savedMessage: string;
  deletedMessage: string;
  deleteFailedMessage: string;
  fields: readonly ConfigurableCrudField[];
  columns: readonly ConfigurableCrudColumn[];
  initialValues: ConfigurableCrudRecord;
  /**
   * Fresh values for each create dialog (generated usernames, passwords, codes). Never used to
   * fill an edit dialog: a generated value would look persisted and be saved over the record.
   */
  initialValuesFactory?: () => ConfigurableCrudRecord;
  statusMode: ConfigurableCrudStatusMode;
  activeValue: string | number;
  inactiveValue: string | number;
  statusOptions?: readonly ConfigurableCrudOption[];
  activeStatusValues?: readonly (string | number)[];
  initialStatus?: '' | string | number;
  statusFilterOptions?: readonly ConfigurableCrudOption[];
  addressSections?: readonly ConfigurableCrudAddressSection[];
  addressCopyActions?: readonly ConfigurableCrudCopyAction[];
  listFilters?: readonly ConfigurableCrudListFilter[];
  rowActions?: readonly ConfigurableCrudRowAction[];
  relatedCollections?: readonly ConfigurableCrudRelatedCollection[];
  /**
   * Form field holding the record revision. When a related collection changes (including the end
   * of its background operation) the open edit dialog reloads the record and takes the new
   * revision only if no other form field changed on the server: the parent's own side effect
   * (for example a credential stored in the vault) must not leave the form on a stale revision,
   * while a change made by someone else still answers the save with a conflict.
   */
  editRevisionField?: string;
  /**
   * Derives dependent form values after a field changes. `current` already holds the new `value`
   * under `key`; return the complete next record.
   */
  fieldChange?: (
    key: string,
    value: unknown,
    current: ConfigurableCrudRecord,
  ) => ConfigurableCrudRecord;
  filterActions?: readonly ConfigurableCrudFilterAction[];
  filterActionMenu?: ConfigurableCrudFilterActionMenu;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  /** Field key whose value labels a record created through FK quick-create. Defaults to `name`. */
  quickCreateLabelField?: string;
  /** Optional per-record deletion rule for resources with protected lifecycle states. */
  canEditRow?: (row: ConfigurableCrudRecord) => boolean;
  canDeleteRow?: (row: ConfigurableCrudRecord) => boolean;
  /** Restricts selection for every bulk action; omitted preserves existing selection behavior. */
  canSelectRow?: (row: ConfigurableCrudRecord) => boolean;
  /**
   * Bulk delete of the selected rows (on by default). `'per-row'` deletes each selected row through
   * the single delete request (`deleteUrlFor` + `deletePayload`, so per-record revisions apply) when
   * the API has no `DELETE <resource>/bulk`; `false` needs a `crud-bulk-delete-exempt` reason.
   */
  bulkDelete?: ConfigurableCrudBulkDelete;
  /** Actions on the selected records besides delete (see ConfigurableCrudBulkAction). */
  bulkActions?: ConfigurableCrudBulkAction[];
  statusFilter?: boolean;
  tabLabels?: Partial<Record<NonNullable<ConfigurableCrudField['tab']>, string>>;
  /** Places Authentication directly after Record without changing the default tab sequence. */
  authenticationTabAfterRecord?: boolean;
  /**
   * Create sends the selected file field as multipart/form-data with upload progress instead of
   * JSON (for upload-only collections such as product images). Updates stay JSON.
   */
  createUpload?: {
    fileField: string;
    formField: string;
    /** Also send the other scalar payload values as form fields (for example a certificate and its password). */
    includeFields?: boolean;
    /** Without a selected file the record is created by the JSON create call (the file is optional). */
    optional?: boolean;
  };
  /** Fixed list query parameters sent with every list request (for example `scope=all`). */
  listQuery?:
    | Readonly<Record<string, string>>
    | (() => Readonly<Record<string, string>> | Promise<Readonly<Record<string, string>>>);
  /** Optional notice banner shown above the form tabs (for example missing prerequisite setup). */
  formNotice?: (context?: ConfigurableCrudFieldContext) => ConfigurableCrudFormNotice | null;
  /** Captured request scope inherited by embedded collections and canonical quick-create. */
  requestApi?: ApiService;
  /** Capture an explicit scope chosen in a one-shot form. */
  requestApiForSave?: (values: ConfigurableCrudRecord, api: ApiService) => ApiService;
  createMethod?: 'post' | 'put';
  /** Opt-in list toolbar actions "Export CSV" and "Print" of the filtered list. */
  listExport?: boolean;
  /** Allow `listExport` inside a collection dialog (default false so sibling dialogs stay export-free). */
  listExportInDialog?: boolean;
  /** Column ids or field names to omit from CSV/print list exports (for example sensitive PII). */
  listExportExcludeColumns?: readonly string[];
  /** Optional audit hook called before downloading CSV or opening the print dialog. */
  listExportAudit?: (context: {
    format: 'csv' | 'pdf';
    rows: number;
    capped: boolean;
    filters: Record<string, unknown>;
    api: ApiService;
  }) => Promise<void>;
  /** Uses the API list envelope total/limit/offset instead of slicing a local in-memory page. */
  serverSidePagination?: boolean;
  /** The server owns matching; never re-filter its page using projection fields. */
  serverSideFiltering?: boolean;
  /**
   * Aggregate endpoints without search can omit the search control and parameter. A read-only
   * table shows the search box only with an explicit `true`.
   */
  searchEnabled?: boolean;
  /** Query parameter of the list search (default `search`), for APIs that name it otherwise. */
  searchParam?: string;
  /** Send canonical column fields to APIs supporting global ordering. */
  serverSideSorting?: boolean;
  pageSizeOptions?: readonly number[];
  initialPageSize?: number;
  /**
   * @deprecated Async operation feedback lives in the shell Activity Center.
   * This flag is ignored and kept only for temporary call-site compatibility.
   */
  showAsyncOperationStatus?: boolean;
};

export type ConfigurableCrudSaveContext<T extends ConfigurableCrudRecord> = {
  mode: 'create' | 'update';
  saveAndNew: boolean;
  payload: ConfigurableCrudRecord;
  response: unknown;
  record: T | null;
};

export type ConfigurableCrudFilters = {
  search: string;
  status: '' | string | number;
  extra: Record<string, string | number | boolean | null>;
};

/** `true`/omitted: `DELETE <resource>/bulk`; `'per-row'`: one single delete per row; `false`: off. */
export type ConfigurableCrudBulkDelete = boolean | 'per-row';

export type ConfigurableCrudListParams = ConfigurableCrudFilters & {
  limit: number;
  offset: number;
  sortBy?: string;
  sortDirection?: string;
  pageIndex: number;
  pageSize: number;
};

export function clampPageIndex(pageIndex: number, total: number, pageSize: number): number {
  return Math.min(pageIndex, Math.max(0, Math.ceil(total / pageSize) - 1));
}

@Directive()
export abstract class ConfigurableCrudPageBase<T extends ConfigurableCrudRecord> {
  protected readonly operations = inject(AsyncOperationsService);
  protected trackOperation(response: unknown): boolean {
    return this.operations.observe(response, this.destroyRef, () => this.refreshList());
  }

  readonly api = inject(ApiService);
  private readonly quickCreateAuth = inject(AuthService);
  readonly snack = inject(SnackbarService);
  protected readonly dateTime = inject(DateTimeFormatService);
  protected readonly parameters = inject(SystemParameterService);
  protected readonly dialog = inject(MatDialog);
  /** This page's route, handed to quick-create pages so they keep its scope (master/tenant). */
  private readonly quickCreateRequestRoute = inject(ActivatedRoute, { optional: true });
  protected readonly transloco = inject(TranslocoService);
  protected readonly destroyRef = inject(DestroyRef);
  protected readonly phoneDialer = inject(PhoneDialer);
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly appI18n = inject(AppI18nService);
  protected readonly listLimit = 500;
  protected readonly config: ConfigurableCrudConfig;
  private readonly quickCreateSession = inject(CONFIGURABLE_CRUD_QUICK_CREATE, { optional: true });
  /** True when this page runs as the create form of an FK select in another CRUD. */
  readonly quickCreateMode = this.quickCreateSession !== null;
  private quickCreateSaving = false;
  private quickCreateResult: ConfigurableCrudQuickCreateResult | null = null;
  /** Options created through quick-create, merged into the field options until the next reload. */
  private readonly quickCreatedOptions = signal<Record<string, ConfigurableCrudOption[]>>({});

  readonly formDialog = viewChild<TemplateRef<unknown>>('crudFormDialog');
  protected dialogBinding: CrudDialogBinding | null = null;
  readonly isFormDialogOpen = signal(false);

  readonly search = signal('');
  readonly status = signal<'' | string | number>('');
  readonly listFilterValues = signal<Record<string, string | number | boolean | null>>({});
  readonly appliedFilters = signal<ConfigurableCrudFilters>({ search: '', status: '', extra: {} });
  readonly selectedUUIDs = signal(new Set<string>());
  readonly revealedPasswordFields = signal<ReadonlySet<string>>(new Set());
  readonly sortActive = signal('');
  readonly sortDirection = signal<SortDirection>('');
  readonly pageIndex = signal(0);
  readonly boardMode = signal(false);
  readonly boardGroups = computed(() => {
    const board = this.config.board;
    if (!board) return [];
    const groups = new Map<string, { key: string; label: string; rows: T[] }>();
    for (const row of this.visibleRows()) {
      const key = String(row[board.groupField] ?? '');
      if (!groups.has(key))
        groups.set(key, { key, label: String(row[board.groupLabelField] ?? ''), rows: [] });
      groups.get(key)!.rows.push(row);
    }
    return [...groups.values()];
  });
  boardTitle(row: T): string {
    const field = this.config.board?.titleField;
    return field ? String(row[field] ?? '') : '';
  }
  readonly pageSize = signal(5);
  readonly serverTotal = signal(0);
  readonly listExporting = signal(false);
  readonly saving = signal(false);
  readonly mutating = signal(false);
  /** Generic file-upload-progress state (app.md "File Upload Progress Baseline"). */
  readonly fileUploadActive = signal(false);
  readonly fileUploadProgress = signal<FileUploadProgress<unknown> | null>(null);
  readonly fileUploadViewModel = computed(() =>
    buildFileUploadViewModel(this.fileUploadProgress(), this.fileUploadActive()),
  );
  private fileUploadExecution: FileUploadExecution | null = null;
  /** Global table component of related collection tabs, loaded on the first edit. */
  readonly embeddedCollectionComponent = signal<Type<unknown> | null>(null);
  /** Own table components of related collections (`collection.component`), by collection key. */
  private readonly ownCollectionComponents = signal<Readonly<Record<string, Type<unknown>>>>({});
  private readonly embeddedInjectors = new Map<string, Injector>();
  private readonly embeddedReloads = new Map<string, () => void>();
  private readonly pageInjector = inject(Injector);
  readonly postalLookupLoadingKey = signal<string | null>(null);
  readonly ispAccountPage = computed(
    () =>
      this.config.endpoint.startsWith('isp/') &&
      !/^isp\/accounts([/?]|$)/.test(this.config.endpoint),
  );
  readonly editingRecord = signal<T | null>(null);
  readonly formValues = signal<ConfigurableCrudRecord>({});
  /**
   * Required Field Feedback Baseline (app.md): after a save attempt, invalid fields turn red,
   * show the reason under the field and the first one receives focus. Keys are field keys;
   * related collection drafts use `<collectionKey>::<fieldKey>`.
   */
  readonly submitAttempted = signal(false);
  private readonly rawFieldErrors = signal<ReadonlyMap<string, FieldError>>(new Map());
  private readonly listDraftErrors = signal<ReadonlyMap<string, FieldError>>(new Map());
  readonly fieldErrors = computed<ReadonlyMap<string, FieldError>>(() => {
    const errors = new Map([...this.rawFieldErrors(), ...this.listDraftErrors()]);
    if (!errors.size) return errors;
    const visible = new Map<string, FieldError>();
    for (const [key, error] of errors) {
      const field = key.includes(RELATED_FIELD_SEPARATOR)
        ? undefined
        : this.config.fields.find((item) => item.key === key);
      if (field && !this.isFieldVisible(field)) continue;
      if (field && error.kind === 'required' && !this.isFieldRequired(field)) continue;
      visible.set(key, error);
    }
    return visible;
  });
  readonly formTabGroup = viewChild<MatTabGroup>('crudFormTabs');
  readonly enabledCopyActions = signal(new Set<string>());
  readonly defaultCurrency = signal('BRL');
  readonly currencyReady = signal(false);
  private readonly selectedRemoteOptions = new Map<string, ConfigurableCrudOption>();
  /** Last value written by remoteLookup.fill per target, so later selections may replace it. */
  private readonly remoteFilledValues = new Map<string, string>();
  readonly remoteQueries = signal<Record<string, { search: string; offset: number }>>({});
  private readonly remoteBoundParameters = computed(() =>
    JSON.stringify(
      Object.fromEntries(
        this.config.fields
          .filter((field) => field.remoteLookup)
          .map((field) => [
            field.key,
            remoteLookupParameters(
              field.remoteLookup?.parameters,
              this.formValues(),
              field.remoteLookup?.parameterValue,
              field.remoteLookup?.optionalParameters,
            ),
          ]),
      ),
    ),
  );
  /**
   * Last successful page per field. The resource reloads every remote field when one query
   * changes; fields whose URL did not change reuse their page instead of calling the API again.
   */
  private readonly remoteLookupCache = new Map<
    string,
    { url: string; result: { items: ConfigurableCrudRecord[]; error: boolean; rawCount?: number } }
  >();
  readonly remoteLookups = resource({
    params: () => ({
      queries: this.remoteQueries(),
      boundParameters: this.remoteBoundParameters(),
      fields: this.config.fields.filter((f) => f.remoteLookup),
    }),
    defaultValue: {} as Record<
      string,
      { items: ConfigurableCrudRecord[]; error: boolean; rawCount?: number }
    >,
    loader: async ({ params }) =>
      Object.fromEntries(
        await Promise.all(
          params.fields.map(async (field) => {
            const bound: { ready: boolean; query: string } = JSON.parse(params.boundParameters)[
              field.key
            ];
            if (!bound.ready) return [field.key, { items: [], error: false }];
            const query = params.queries[field.key] ?? { search: '', offset: 0 };
            const url = this.remoteLookupUrl(field, 50, query.offset, query.search, bound.query);
            const cached = this.remoteLookupCache.get(field.key);
            if (cached?.url === url) return [field.key, cached.result];
            try {
              await field.remoteLookup?.prepare?.();
              const response = await this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>(
                url,
              );
              const result = {
                items: this.remoteLookupItems(field, response),
                rawCount: response.data.items.length,
                error: false,
              };
              this.remoteLookupCache.set(field.key, { url, result });
              return [field.key, result];
            } catch {
              return [field.key, { items: [], error: true }];
            }
          }),
        ),
      ),
  });
  /**
   * Material owns the live text while a date is incomplete. Keeping that draft outside
   * the form signal prevents Angular from writing an incomplete string back through
   * MatDatepickerInput, which would deserialize it as invalid and clear the input.
   */
  private readonly dateDrafts = new Map<string, string>();

  readonly itemsResource;

  readonly columns = computed(() => this.config.columns.filter((column) => !column.hiddenWhen?.()));
  private viewStorageKey = '';
  readonly viewPreferences = signal<CrudViewPreferences>(DEFAULT_CRUD_VIEW);
  readonly compactDensity = computed(() => this.viewPreferences().density === 'compact');
  readonly customizedView = computed(() => !isDefaultCrudView(this.viewPreferences()));
  /** Columns rendered in the table: the first (identity) column always stays visible. */
  readonly tableColumns = computed(() =>
    this.columns().filter((column) => this.isColumnVisible(column)),
  );
  /** Phones and narrow windows list records as cards instead of the table. */
  readonly mobileLayout = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 900px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  readonly cardTitleColumn = computed(() => this.tableColumns()[0] ?? null);
  /** Table view menu: column search appears for long column lists and resets on close. */
  readonly columnSearch = signal('');
  readonly columnSearchEnabled = computed(() => this.columns().length > COLUMN_SEARCH_MIN);
  readonly viewMenuColumns = computed(() => {
    const term = this.columnSearch().trim().toLocaleLowerCase();
    if (!term) return this.columns();
    return this.columns().filter((column) =>
      this.t(column.label).toLocaleLowerCase().includes(term),
    );
  });
  /**
   * Column choices staged while the table view menu is open. The menu trigger lives in the table
   * header, which mat-table re-creates when columns change (closing the menu), so the choices
   * apply to the table when the menu closes.
   */
  readonly columnDraft = signal<CrudViewPreferences | null>(null);
  readonly visibleColumnCount = computed(
    () => this.columns().filter((column) => this.isColumnChecked(column)).length,
  );
  readonly cardStatusColumn = computed(
    () =>
      this.tableColumns().find((column, index) => index > 0 && column.kind === 'status') ?? null,
  );
  /** Card body: every other visible column, keeping copy and show actions on each value. */
  readonly cardFieldColumns = computed(() =>
    this.tableColumns().filter(
      (column) => column !== this.cardTitleColumn() && column !== this.cardStatusColumn(),
    ),
  );
  /**
   * The trailing `actions` column is always shown on desktop: it holds the table view (`tune`)
   * button in its header, so tables without row actions keep the same header as editable ones.
   */
  readonly displayedColumns = computed(() => [
    ...(this.selectionEnabled() ? ['select'] : []),
    ...this.tableColumns().map((column) => column.id),
    'actions',
  ]);
  readonly listFailed = computed(() => !!this.itemsResource.error());
  readonly rows = computed(() => {
    if (this.config.rows) return this.normalizeRows([...this.config.rows()] as T[]);
    return this.itemsResource.hasValue()
      ? this.normalizeRows(this.itemsResource.value() as T[])
      : ([] as T[]);
  });
  readonly filteredRows = computed(() => {
    const raw = this.rows();
    if (this.serverSidePagination()) return raw;
    return this.filterRows(raw);
  });
  readonly sortedRows = computed(() =>
    this.config.serverSideSorting ? this.filteredRows() : this.sortRows(this.filteredRows()),
  );
  readonly visibleRows = computed(() => {
    if (this.serverSidePagination()) return this.sortedRows();
    const start = this.pageIndex() * this.pageSize();
    return this.sortedRows().slice(start, start + this.pageSize());
  });
  readonly paginatorLength = computed(() =>
    this.serverSidePagination() ? this.serverTotal() : this.sortedRows().length,
  );
  readonly pageSizeOptions = computed(() => this.config.pageSizeOptions ?? [5, 10, 25, 50]);
  readonly loading = computed(
    () =>
      (this.config.rowsLoading?.() ?? false) || this.itemsResource.isLoading() || this.mutating(),
  );
  readonly selectedCount = computed(() => this.selectedUUIDs().size);
  readonly allVisibleSelected = computed(() => {
    const visible = this.visibleRows().filter((row) => this.canSelectRow(row));
    if (!visible.length) return false;
    const selected = this.selectedUUIDs();
    return visible.every((row) => selected.has(this.recordUUID(row)));
  });
  readonly someVisibleSelected = computed(() => {
    const selected = this.selectedUUIDs();
    return this.visibleRows().some((row) => selected.has(this.recordUUID(row)));
  });
  readonly recordFields = computed(() =>
    this.config.fields.filter(
      (field) => this.isFieldVisible(field) && (!field.tab || field.tab === 'record'),
    ),
  );
  readonly publicFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'public'),
  );
  readonly addressFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'address'),
  );
  readonly addressSections = computed<ConfigurableCrudAddressSectionView[]>(() => {
    const fields = this.addressFields();
    const copyActions = this.addressCopyActions();
    const configuredSections = this.config.addressSections ?? [];

    if (!configuredSections.length) {
      return [{ key: 'address', label: '', fields, copyActions }];
    }

    return configuredSections
      .map((section) => ({
        ...section,
        fields: fields.filter((field) => field.addressSection === section.key),
        copyActions: copyActions.filter((action) => action.addressSection === section.key),
      }))
      .filter((section) => section.fields.length || section.copyActions.length);
  });
  readonly financialFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'financial'),
  );
  readonly networkFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'network'),
  );
  readonly routingFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'routing'),
  );
  readonly storageFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'storage'),
  );
  readonly monitoringFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'monitoring'),
  );
  readonly matchFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'match'),
  );
  readonly transformFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'transform'),
  );
  readonly authenticationFields = computed(() =>
    this.config.fields.filter(
      (field) => this.isFieldVisible(field) && field.tab === 'authentication',
    ),
  );
  readonly limitsFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'limits'),
  );
  readonly fiscalFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'fiscal'),
  );
  /** Tabs rendered by one shared template block (keeps the template small for every CRUD page). */
  readonly simpleTabs = computed(() => [
    {
      key: 'limits' as const,
      label: 'Limits',
      fields: this.limitsFields(),
      actions: this.config.formTabActions?.filter((action) => action.tab === 'limits') ?? [],
    },
    {
      key: 'fiscal' as const,
      label: 'Fiscal',
      fields: this.fiscalFields(),
      actions: this.config.formTabActions?.filter((action) => action.tab === 'fiscal') ?? [],
    },
  ]);
  readonly codecFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'codecs'),
  );
  readonly diagnosticsFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'diagnostics'),
  );
  readonly hoursFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'hours'),
  );
  readonly retentionFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'retention'),
  );
  readonly advancedFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'advanced'),
  );
  /** Brand tabs rendered with the generic field template, in this order. */
  readonly brandTabs = computed(() =>
    (
      [
        { key: 'brandApp', label: 'App' },
        { key: 'brandPos', label: 'access.tabPos' },
        { key: 'brandPulse', label: 'Pulse' },
        { key: 'brandPhoneweb', label: 'PhoneWeb' },
        { key: 'brandInfragis', label: 'InfraGIS' },
        { key: 'loginApp', label: 'access.loginApp' },
        { key: 'loginPulse', label: 'access.loginPulse' },
        { key: 'loginPos', label: 'access.loginPos' },
        { key: 'loginPhoneweb', label: 'access.loginPhoneweb' },
        { key: 'loginInfragis', label: 'access.loginInfragis' },
      ] as const
    ).map((tab) => ({
      ...tab,
      fields: this.config.fields.filter(
        (field) => this.isFieldVisible(field) && field.tab === tab.key,
      ),
    })),
  );
  readonly contactTabActions = computed(
    () => this.config.formTabActions?.filter((action) => action.tab === 'contacts') ?? [],
  );
  readonly contactFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'contacts'),
  );
  readonly notesFields = computed(() =>
    this.config.fields.filter((field) => this.isFieldVisible(field) && field.tab === 'notes'),
  );
  readonly listFilters = computed(() =>
    (this.config.listFilters ?? []).filter((filter) => !filter.hiddenWhen?.()),
  );
  readonly relatedCollections = computed(() =>
    (this.config.relatedCollections ?? []).filter((collection) => collection.visible?.() !== false),
  );
  readonly showRelatedCollections = computed(
    () => Boolean(this.editingRecord()) && this.relatedCollections().length > 0,
  );
  readonly dialogTitle = computed(() =>
    this.editingRecord() ? this.config.editTitle : this.config.createTitle,
  );
  /** Window details sent with "Report problem" from the form dialog (never form values). */
  readonly reportContext = computed(() => {
    const isForm = this.isFormDialogOpen();
    const record = this.editingRecord();
    return {
      resource: this.config.endpoint,
      mode: isForm ? (record ? ('edit' as const) : ('create' as const)) : undefined,
      recordUUID: record ? this.recordUUID(record) || undefined : undefined,
    };
  });
  readonly registryWorkspaceUUID = signal<string | null>(null);
  readonly registryWorkspaceInfo = resource({
    params: () => this.registryWorkspaceUUID() || undefined,
    defaultValue: null as ConfigurableCrudRecord | null,
    loader: async ({ params }): Promise<ConfigurableCrudRecord | null> => {
      const response = await this.api.get<{ data: { item: ConfigurableCrudRecord } }>(
        `registry/workspaces/${params}`,
      );
      return response.data.item;
    },
  });
  readonly registryWorkspacePage = computed(() =>
    ApiService.isRegistryWorkspaceEndpoint(this.config.endpoint),
  );
  readonly ispAccountUUID = signal<string | null>(null);
  readonly commerceAccountUUID = signal<string | null>(null);
  readonly commerceAccountInfo = resource({
    params: () => this.commerceAccountUUID() || undefined,
    defaultValue: null as ConfigurableCrudRecord | null,
    loader: async ({ params }): Promise<ConfigurableCrudRecord | null> => {
      const response = await this.api.get<{ data: { item: ConfigurableCrudRecord } }>(
        `sale/accounts/${params}`,
      );
      return response.data.item;
    },
  });
  /** Sales pages state their account; the reseller's Registry customer list stays unlabeled. */
  readonly commerceAccountPage = computed(
    () =>
      !this.ispAccountUUID() &&
      ApiService.isCommerceAccountEndpoint(this.config.endpoint) &&
      !/^\/?registry\//.test(this.config.endpoint),
  );
  /** HR pages work inside one HR account; without selection, the internal account. */
  readonly hrAccountUUID = signal<string | null>(null);
  readonly hrAccountInfo = resource({
    params: () => this.hrAccountUUID() || undefined,
    defaultValue: null as ConfigurableCrudRecord | null,
    loader: async ({ params }): Promise<ConfigurableCrudRecord | null> => {
      const response = await this.api.get<{ data: ConfigurableCrudRecord }>(
        `hr/accounts/${params}`,
      );
      return response.data;
    },
  });
  readonly hrAccountPage = computed(() => ApiService.isHrAccountEndpoint(this.config.endpoint));
  readonly canCreate = computed(
    () =>
      !this.config.readOnly &&
      this.config.canCreate !== false &&
      (!(this.config.defaultCurrencyScope || this.config.defaultCurrencyFields?.length) ||
        this.currencyReady()),
  );
  readonly canEdit = computed(() => !this.config.readOnly && this.config.canEdit !== false);
  readonly canDelete = computed(() => !this.config.readOnly && this.config.canDelete !== false);
  readonly bulkDeleteEnabled = computed(() => this.canDelete() && this.config.bulkDelete !== false);
  /** Bulk actions besides delete that the current user may run. */
  readonly bulkActions = computed(() =>
    (this.config.bulkActions ?? []).filter((action) => action.visible?.() ?? true),
  );
  /** Row selection is shown for bulk delete or any other bulk action. */
  readonly selectionEnabled = computed(
    () => this.bulkDeleteEnabled() || this.bulkActions().length > 0,
  );
  readonly statusFilterEnabled = computed(
    () => !this.config.readOnly && this.config.statusFilter !== false,
  );
  readonly hasRowActions = computed(
    () => this.canEdit() || this.canDelete() || Boolean(this.config.rowActions?.length),
  );

  protected constructor(config: ConfigurableCrudConfig) {
    this.api =
      config.requestApi ??
      ispAccountApi(config.endpoint) ??
      commerceAccountApi(config.endpoint) ??
      registryWorkspaceApi(config.endpoint);
    this.registryWorkspaceUUID.set(this.api.registryWorkspaceUUID);
    this.commerceAccountUUID.set(this.api.commerceAccountUUID);
    this.ispAccountUUID.set(this.api.ispAccountUUID);
    this.hrAccountUUID.set(this.api.hrAccountUUID);
    this.config = config;
    this.viewStorageKey = crudViewStorageKey(config.endpoint);
    this.viewPreferences.set(readCrudViewPreferences(this.viewStorageKey));
    this.destroyRef.onDestroy(() => this.secretTimers.forEach((timer) => clearTimeout(timer)));
    this.pageSize.set(config.initialPageSize ?? 5);
    let currencyInitialization: Promise<unknown>;
    if (config.defaultCurrencyScope) {
      this.defaultCurrency.set('');
      const scope = config.defaultCurrencyScope === 'master' ? 'system' : 'settings';
      currencyInitialization = this.api
        .get<any>(`${scope}/parameters/resolve/DEFAULT_CURRENCY`)
        .then((response) => {
          const currency = String(response?.data?.items?.[0]?.SprValue ?? '')
            .trim()
            .toUpperCase();
          if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Default currency is not configured.');
          this.defaultCurrency.set(currency);
          this.currencyReady.set(true);
        })
        .catch(() => this.snack.warning(this.t('Default currency is not configured.')));
    } else {
      currencyInitialization = this.parameters.resolveDefaultCurrency('BRL').then((currency) => {
        this.defaultCurrency.set(currency);
        this.currencyReady.set(true);
      });
    }
    this.formValues.set(this.emptyFormValues());
    const queryParamMap = this.quickCreateMode
      ? null
      : inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap;
    // `?search=` opens the list already searched (links from maps and other pages).
    const initialSearch = (queryParamMap?.get('search') ?? '').trim();
    const queryStatus = (queryParamMap?.get('status') ?? '').trim();
    const initialStatus = queryStatus || (config.initialStatus ?? '');
    const initialExtra: Record<string, string | number | boolean | null> = {};
    if (queryParamMap) {
      for (const filter of config.listFilters ?? []) {
        const paramKey = filter.paramKey ?? filter.key;
        const raw = (queryParamMap.get(paramKey) ?? queryParamMap.get(filter.key) ?? '').trim();
        if (raw) initialExtra[filter.key] = raw;
      }
    }
    if (initialSearch || initialStatus || Object.keys(initialExtra).length) {
      if (initialSearch) this.search.set(initialSearch);
      if (initialStatus) this.status.set(initialStatus);
      if (Object.keys(initialExtra).length) this.listFilterValues.set(initialExtra);
      this.appliedFilters.set({
        search: initialSearch,
        status: initialStatus,
        extra: initialExtra,
      });
    }
    this.itemsResource = resource({
      params: () =>
        this.quickCreateMode || this.config.rows ? undefined : this.listResourceParams(),
      defaultValue: [] as T[],
      loader: ({ params, abortSignal }) => this.fetchItems(params, abortSignal),
    });

    if (this.quickCreateMode) {
      afterNextRender(async () => {
        if (config.defaultCurrencyScope || config.defaultCurrencyFields?.length)
          await currencyInitialization;
        if (this.destroyRef.destroyed) return;
        if (this.canCreate()) this.startCreate();
        else this.quickCreateSession?.complete({ option: null });
      });
    }

    effect(() => {
      const lookups = this.remoteLookups.value();
      if (this.editingRecord()) return;
      for (const field of this.config.fields) {
        if (
          (!field.autoSelectSingle && !field.autoSelectWhen) ||
          !field.remoteLookup ||
          field.multiple
        ) {
          continue;
        }
        const query = this.remoteQueries()[field.key];
        const items = lookups[field.key]?.items ?? [];
        if (query?.search || query?.offset) continue;
        if (String(this.formValues()[field.key] ?? '')) continue;
        const match = field.autoSelectWhen
          ? items.find(field.autoSelectWhen)
          : items.length === 1
            ? items[0]
            : undefined;
        if (!match) continue;
        const value = String(match[field.remoteLookup.uuidField] ?? '');
        if (value) untracked(() => this.setFieldValue(field.key, value));
      }
    });

    effect(() => {
      const available = new Set(this.rows().map((row) => this.recordUUID(row)));
      const next = new Set([...this.selectedUUIDs()].filter((uuid) => available.has(uuid)));
      if (next.size !== this.selectedUUIDs().size) {
        this.selectedUUIDs.set(next);
      }
    });

    effect(() => {
      if (this.config.paginationReset) {
        this.config.paginationReset();
        this.pageIndex.set(0);
      }
    });

    effect(() => {
      const pageSize = this.pageSize();
      const length = this.paginatorLength();
      const lastPage = clampPageIndex(this.pageIndex(), length, pageSize);
      if (this.pageIndex() !== lastPage) this.pageIndex.set(lastPage);
    });
  }

  applySearchFilters(): void {
    this.pageIndex.set(0);
    this.appliedFilters.set({
      search: this.search().trim(),
      status: this.status(),
      extra: { ...this.listFilterValues() },
    });
  }

  clearSearchFilters(): void {
    this.search.set('');
    this.status.set('');
    this.listFilterValues.set({});
    this.applySearchFilters();
  }

  onSearchInput(value: string): void {
    this.search.set(value);
    if (!value.trim() && this.appliedFilters().search) {
      this.applySearchFilters();
    }
  }

  onStatusFilterChange(value: '' | string | number): void {
    this.status.set(value);
    this.applySearchFilters();
  }

  onListFilterChange(
    filter: ConfigurableCrudListFilter,
    value: string | number | boolean | null,
  ): void {
    this.setListFilterValue(filter, value);
    this.applySearchFilters();
  }

  /** Explicit parent destination; never relies on browser history. */
  backLink(): string | null {
    if (this.commerceAccountUUID() && this.commerceAccountPage())
      return resaleAccountsRoute('sale');
    if (this.ispAccountUUID() && !this.ispAccountPage()) return resaleAccountsRoute('isp');
    if (this.hrAccountUUID() && this.hrAccountPage()) return resaleAccountsRoute('hr');
    return this.registryWorkspaceUUID() && this.registryWorkspacePage()
      ? '/registry/workspaces'
      : null;
  }

  formNotice(): ConfigurableCrudFormNotice | null {
    return (
      this.config.formNotice?.({
        editing: Boolean(this.editingRecord()),
        values: this.formValues(),
      }) ?? null
    );
  }

  async runFormNoticeAction(notice: ConfigurableCrudFormNotice): Promise<void> {
    await notice.onAction?.(this);
  }

  refreshList(): void {
    this.itemsResource.reload();
  }

  setSort(sort: Sort): void {
    this.sortActive.set(sort.active);
    this.sortDirection.set(sort.direction);
    this.pageIndex.set(0);
  }

  listExportEnabled(): boolean {
    return (
      this.config.listExport === true &&
      !this.config.embedded &&
      (!this.config.collectionDialog || this.config.listExportInDialog === true) &&
      !this.config.formOnly
    );
  }

  /** Every row of the current filters (all pages of the endpoint, capped), null on failure. */
  private async listExportRows(): Promise<{ rows: T[]; capped: boolean } | null> {
    if (this.listExporting()) return null;
    this.listExporting.set(true);
    try {
      if (!this.serverSidePagination()) {
        // Client-side lists load at most `listLimit` rows: reaching it means the list is cut.
        const capped = this.rows().length >= this.listLimit;
        if (capped) {
          this.snack.warning('Export limited to {count} rows.', 8000, { count: this.listLimit });
        }
        return { rows: this.sortedRows(), capped };
      }
      const params = this.listResourceParams() as ConfigurableCrudListParams;
      const total = this.serverTotal();
      try {
        const result = await fetchAllListPages<T>(async (limit, offset) => {
          const items = await this.fetchItems({ ...params, limit, offset });
          return { items, total: this.serverTotal() };
        });
        if (result.capped) {
          this.snack.warning('Export limited to {count} rows.', 8000, {
            count: LIST_EXPORT_CAP,
          });
        }
        return result;
      } finally {
        // Fetching pages moves the table total; put the visible page's total back.
        this.serverTotal.set(total);
      }
    } catch {
      this.snack.error(this.t('Failed to load the list for export.'));
      return null;
    } finally {
      this.listExporting.set(false);
    }
  }

  private listExportAuditFilters(): Record<string, unknown> {
    const filters: Record<string, unknown> = {};
    const applied = this.appliedFilters();
    if (this.statusFilterEnabled() && applied.status && applied.status !== 'all') {
      filters['status'] = applied.status;
    }
    for (const [key, value] of Object.entries(applied.extra ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        filters[key] = value;
      }
    }
    return filters;
  }

  private listExportTable(rows: readonly T[]): { headers: string[]; rows: string[][] } {
    const excluded = new Set(this.config.listExportExcludeColumns ?? []);
    const columns = this.tableColumns().filter(
      (column) => !excluded.has(column.id) && (!column.field || !excluded.has(column.field)),
    );
    return {
      headers: columns.map((column) => this.t(column.label)),
      rows: rows.map((row) => columns.map((column) => this.columnText(row, column))),
    };
  }

  async exportCsv(): Promise<void> {
    const result = await this.listExportRows();
    if (!result) return;
    await this.config.listExportAudit?.({
      format: 'csv',
      rows: result.rows.length,
      capped: result.capped,
      filters: this.listExportAuditFilters(),
      api: this.api,
    });
    const table = this.listExportTable(result.rows);
    downloadCsv(csvFilename(this.t(this.config.pageTitle)), buildCsv(table.headers, table.rows));
  }

  async printList(): Promise<void> {
    const result = await this.listExportRows();
    if (!result) return;
    await this.config.listExportAudit?.({
      format: 'pdf',
      rows: result.rows.length,
      capped: result.capped,
      filters: this.listExportAuditFilters(),
      api: this.api,
    });
    const filters = this.appliedFilters();
    const search = filters.search?.trim();
    try {
      await printHtml(
        printListHtml({
          title: this.t(this.config.pageTitle),
          subtitle: search ? `${this.t('Search')}: ${search}` : undefined,
          table: this.listExportTable(result.rows),
          footer: `${this.t('Issued at')}: ${this.dateTime.formatDateTime(new Date())}`,
          lang: this.appI18n.language(),
        }),
      );
    } catch {
      this.snack.error(this.t('Failed to open the print dialog.'));
    }
  }

  setPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  serverSidePagination(): boolean {
    return this.config.serverSidePagination === true;
  }

  toggleVisibleRows(checked: boolean): void {
    const next = new Set(this.selectedUUIDs());
    for (const row of this.visibleRows()) {
      if (!this.canSelectRow(row)) continue;
      const uuid = this.recordUUID(row);
      if (checked) {
        next.add(uuid);
      } else {
        next.delete(uuid);
      }
    }
    this.selectedUUIDs.set(next);
  }

  canSelectRow(row: T): boolean {
    return this.config.canSelectRow?.(row) ?? true;
  }

  toggleRow(row: T, checked: boolean): void {
    if (checked && !this.canSelectRow(row)) return;
    const next = new Set(this.selectedUUIDs());
    const uuid = this.recordUUID(row);
    if (checked) {
      next.add(uuid);
    } else {
      next.delete(uuid);
    }
    this.selectedUUIDs.set(next);
  }

  isSelected(row: T): boolean {
    return this.selectedUUIDs().has(this.recordUUID(row));
  }

  startCreate(): void {
    if (!this.canCreate()) return;
    this.resetFieldErrors();
    this.dateDrafts.clear();
    this.revealedPasswordFields.set(new Set());
    this.editingRecord.set(null);
    this.formValues.set(this.emptyFormValues());
    this.enabledCopyActions.set(this.defaultCopyActionKeys());
    for (const action of this.addressCopyActions()) {
      if (this.isCopyActionEnabled(action)) this.copyAddressValues(action);
    }
    void this.autoSelectAllRemoteOptions();
    this.openDialog();
  }

  /**
   * Open the create dialog prefilled from an existing row (copy / duplicate).
   * Keeps editingRecord null so save issues a create.
   */
  protected startCreateWithValues(values: ConfigurableCrudRecord): void {
    if (!this.canCreate()) return;
    this.resetFieldErrors();
    this.dateDrafts.clear();
    this.revealedPasswordFields.set(new Set());
    this.editingRecord.set(null);
    this.formValues.set({ ...this.emptyFormValues(), ...values });
    this.enabledCopyActions.set(this.defaultCopyActionKeys());
    for (const action of this.addressCopyActions()) {
      if (this.isCopyActionEnabled(action)) this.copyAddressValues(action);
    }
    this.openDialog();
  }

  startEdit(row: T): void {
    this.resetFieldErrors();
    if (!this.canEditRow(row)) return;
    this.dateDrafts.clear();
    this.revealedPasswordFields.set(new Set());
    this.editingRecord.set(row);
    this.formValues.set(this.formValuesFromRecord(row));
    this.enabledCopyActions.set(this.inferredCopyActionKeys());
    this.copyEnabledAddressValues();
    this.prepareRelatedCollections();
    this.openDialog();
  }

  private continueAfterSave = false;

  async saveAndContinue(): Promise<void> {
    if (!this.config.saveAndContinue || this.saving()) return;
    this.continueAfterSave = true;
    try {
      // Keep subclass save hooks in the call chain, including their existing one-argument signature.
      await this.saveItem(false);
    } finally {
      this.continueAfterSave = false;
    }
  }

  async saveItem(saveAndNew = false): Promise<void> {
    if (this.saving()) return;
    const continueEditing = this.continueAfterSave;
    if (this.editingRecord() ? !this.canEdit() : !this.canCreate()) return;
    this.clearFieldErrors(null);
    if (!this.commitDateDrafts()) return;
    this.copyEnabledAddressValues();
    // Validate the flat form payload before augmentPayload reshapes nested
    // config/credentials objects; otherwise required fields look missing.
    const saveContextIsCurrent = this.captureSaveContext();
    const formPayload = this.buildPayload();
    if (!this.validatePayload(formPayload)) return;
    if (!(await this.confirmBeforeSave(formPayload)) || !saveContextIsCurrent()) return;

    this.saving.set(true);
    this.quickCreateSaving = this.quickCreateMode;
    try {
      const payload = this.augmentPayload(formPayload);
      const current = this.editingRecord();
      const requestApi = this.config.requestApiForSave?.(this.formValues(), this.api) ?? this.api;
      let response: unknown;
      if (current) {
        response = await requestApi.put(
          this.updateUrlFor(current),
          payload,
          this.handledSaveRequestOptions(),
        );
      } else if (this.config.createUpload) {
        response = await this.uploadCreate(formPayload, this.config.createUpload);
      } else {
        response = await requestApi[this.config.createMethod ?? 'post'](
          this.createEndpoint(),
          payload,
          this.handledSaveRequestOptions(),
        );
      }
      if (!saveContextIsCurrent()) return;
      const asynchronous = this.trackOperation(response);
      if (!asynchronous && this.showMetadataSaveSuccess())
        this.snack.success(this.t(this.config.savedMessage));
      if (current && !asynchronous) this.reflectSavedRecord(current, payload);
      this.itemsResource.reload();
      if (continueEditing && !current) {
        const created = quickCreateResponseRecord(response);
        const uuid = created?.[this.config.uuidField];
        if (typeof uuid !== 'string' || !uuid) {
          throw new Error(CREATED_RECORD_IDENTIFIER_MISSING);
        }
        // Retain the persisted identity before the GET, so a failed refresh cannot create a duplicate.
        const record = { ...created } as T;
        for (const field of this.config.fields) {
          (record as ConfigurableCrudRecord)[field.source ?? field.key] =
            payload[field.payloadKey ?? field.key];
        }
        this.editingRecord.set(record);
        if (this.quickCreateMode) {
          this.quickCreateResult = {
            option: await this.quickCreateOption(response, payload),
            response,
            payload,
          };
        }
        this.prepareRelatedCollections();
        const loaded = await this.api.get<unknown>(`${this.config.endpoint}/${uuid}`);
        const canonical = quickCreateResponseRecord(loaded) as T | null;
        if (canonical) {
          this.editingRecord.set(canonical);
          this.formValues.set(this.formValuesFromRecord(canonical));
        }
      } else if (saveAndNew && !this.keepDialogOpenAfterSave()) {
        this.resetFormAfterSave();
      } else if (!this.keepDialogOpenAfterSave()) {
        this.closeDialog();
      }
      await this.afterSave({
        mode: current ? 'update' : 'create',
        saveAndNew,
        payload,
        response,
        record: current,
      });
      if (this.quickCreateMode && (!current || this.quickCreateResult)) {
        this.quickCreateResult = {
          option: await this.quickCreateOption(response, payload),
          response,
          payload,
        };
        if (!continueEditing && !this.keepDialogOpenAfterSave())
          this.quickCreateSession?.complete(this.quickCreateResult);
      }
    } catch (error) {
      if (!saveContextIsCurrent()) return;
      this.showSaveError(error);
      this.markServerRejectedFields(error);
    } finally {
      this.saving.set(false);
      this.quickCreateSaving = false;
      // A failure after the form dialog closed must still release the invisible host.
      if (this.quickCreateMode && this.dialogBinding?.ref.getState() !== MatDialogState.OPEN) {
        this.quickCreateSession?.complete(this.quickCreateResult ?? { option: null });
      }
    }
  }

  /**
   * Maps the record created in quick-create mode to the requesting FK option. Uses the create
   * response when it carries the record; otherwise finds the new record through the list endpoint.
   * Override only to enrich `description`/`searchText`; value must stay the resource UUID.
   */
  protected async quickCreateOption(
    response: unknown,
    payload: ConfigurableCrudRecord,
  ): Promise<ConfigurableCrudOption | null> {
    const labelField =
      this.config.fields.find(
        (field) => field.key === (this.config.quickCreateLabelField ?? 'name'),
      ) ??
      this.config.fields.find((field) => field.required && (!field.type || field.type === 'text'));
    const labelSource = labelField?.source ?? labelField?.key ?? '';
    const payloadLabel = labelField
      ? optionText(payload[labelField.payloadKey ?? labelField.key])
      : null;
    const toOption = (record: ConfigurableCrudRecord): ConfigurableCrudOption | null => {
      const uuid = optionText(record[this.config.uuidField]) ?? optionText(record['uuid']);
      if (!uuid) return null;
      const label = optionText(record[labelSource]) ?? payloadLabel ?? uuid;
      return { value: uuid, label, searchText: `${label} ${uuid}` };
    };

    const created = quickCreateResponseRecord(response);
    const createdUUID = created
      ? (optionText(created[this.config.uuidField]) ?? optionText(created['uuid']))
      : null;
    // Most create responses carry only the identifier. Read the persisted record so the option
    // shows the value the database stored (trigger casing/trim), not what was typed.
    if (created && createdUUID && labelSource && !optionText(created[labelSource])) {
      try {
        const loaded = await this.api.get<unknown>(`${this.config.endpoint}/${createdUUID}`);
        const canonical = quickCreateResponseRecord(loaded);
        const option = canonical ? toOption({ ...created, ...canonical }) : null;
        if (option) return option;
      } catch {
        // Fall back to the response and the typed label below.
      }
    }
    const direct = created ? toOption(created) : null;
    if (direct) return direct;
    if (!payloadLabel) return null;

    try {
      const params = new URLSearchParams({ search: payloadLabel, limit: '25', offset: '0' });
      const list = await this.api.get<unknown>(`${this.config.endpoint}?${params}`);
      const candidates = extractCrudItems(list)
        .map(toOption)
        .filter((option): option is ConfigurableCrudOption => option !== null);
      const exact = candidates.filter(
        (option) => option.label.toLowerCase() === payloadLabel.toLowerCase(),
      );
      return exact.length === 1 ? exact[0] : null;
    } catch {
      return null;
    }
  }

  async deleteItem(row: T): Promise<void> {
    if (!this.canDeleteRow(row)) return;
    const confirmed = await this.confirm(this.config.deleteTitle, this.config.deleteMessage);
    if (!confirmed) return;

    await this.deleteConfirmedRow(row);
  }

  protected async deleteConfirmedRow(row: T): Promise<void> {
    this.mutating.set(true);
    try {
      const response = await this.deleteRowRequest(row);
      if (!this.trackOperation(response)) this.snack.success(this.t(this.config.deletedMessage));
      this.itemsResource.reload();
      this.afterDelete(row);
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || this.config.deleteFailedMessage));
    } finally {
      this.mutating.set(false);
    }
  }

  /**
   * Options of a related collection form field. `values` is the child form being edited, so
   * dependent options (for example an IVR destination per route type) follow the child draft.
   */
  relatedCollectionFieldOptions(
    field: ConfigurableCrudField,
    _collection: ConfigurableCrudRelatedCollection,
    _values: ConfigurableCrudRecord,
  ): readonly ConfigurableCrudOption[] {
    return this.lookupOptions(field.key);
  }

  /**
   * Derives dependent child form values after a related field changes (same contract as
   * `config.fieldChange`); return the complete next child record.
   */
  protected relatedCollectionFieldChange(
    _collection: ConfigurableCrudRelatedCollection,
    _key: string,
    _value: unknown,
    current: ConfigurableCrudRecord,
  ): ConfigurableCrudRecord {
    return current;
  }

  relatedCollectionColumnValue(
    row: ConfigurableCrudRecord,
    column: ConfigurableCrudRelatedCollectionColumn,
  ): string {
    if (column.value) return column.value(row, (key) => this.t(key));
    if (column.kind === 'related' && column.lookupKey) {
      const value = String(row[column.field ?? column.id] ?? '');
      const option = this.lookupOptions(column.lookupKey).find(
        (candidate) => String(candidate.value) === value,
      );
      return option?.label ?? String(row[column.field ?? column.id] ?? '-');
    }
    if (column.kind === 'status') {
      return this.isTruthyValue(row[column.field ?? column.id])
        ? this.t('Active')
        : this.t('Inactive');
    }
    return this.displayValue(row[column.field ?? column.id]);
  }

  /** Hook after a related row is created (for example to offer applying it elsewhere). */
  protected afterRelatedCollectionRowAdded(
    _collection: ConfigurableCrudRelatedCollection,
    _parentUUID: string,
    _created: ConfigurableCrudRecord | null,
  ): void | Promise<void> {}

  /** Reloads the global table of one related collection of the record being edited. */
  protected reloadRelatedCollection(collection: ConfigurableCrudRelatedCollection): void {
    this.embeddedReloads.get(collection.key)?.();
  }

  /** Injector of a related collection tab: carries the embedded host for the record being edited. */
  relatedCollectionInjector(collection: ConfigurableCrudRelatedCollection): Injector | undefined {
    const row = this.editingRecord();
    if (!row) return undefined;
    const parentUUID = this.recordUUID(row);
    const cacheKey = `${collection.key}:${parentUUID}`;
    let injector = this.embeddedInjectors.get(cacheKey);
    if (!injector) {
      injector = Injector.create({
        parent: this.pageInjector,
        providers: [
          {
            provide: CONFIGURABLE_CRUD_EMBEDDED,
            useValue: this.embeddedCollectionHost(collection, parentUUID),
          },
          // The child table is never the create form of an FK select of this page.
          { provide: CONFIGURABLE_CRUD_QUICK_CREATE, useValue: null },
        ],
      });
      this.embeddedInjectors.set(cacheKey, injector);
    }
    return injector;
  }

  /** Table component of a related collection tab (its own one, or the embedded global table). */
  relatedCollectionComponent(collection: ConfigurableCrudRelatedCollection): Type<unknown> | null {
    return collection.component
      ? (this.ownCollectionComponents()[collection.key] ?? null)
      : this.embeddedCollectionComponent();
  }

  private prepareRelatedCollections(): void {
    this.embeddedInjectors.clear();
    for (const collection of this.relatedCollections()) {
      if (!collection.component || this.ownCollectionComponents()[collection.key]) continue;
      void collection.component().then((component) =>
        this.ownCollectionComponents.update((current) => ({
          ...current,
          [collection.key]: component,
        })),
      );
    }
    if (!this.relatedCollections().length || this.embeddedCollectionComponent()) return;
    void import('./configurable-crud-embedded-collection').then(
      ({ ConfigurableCrudEmbeddedCollection }) =>
        this.embeddedCollectionComponent.set(ConfigurableCrudEmbeddedCollection),
    );
  }

  private embeddedCollectionHost(
    collection: ConfigurableCrudRelatedCollection,
    parentUUID: string,
  ): ConfigurableCrudEmbeddedHost {
    return {
      config: { ...this.embeddedCollectionConfig(collection, parentUUID), requestApi: this.api },
      options: (field, values) => this.relatedCollectionFieldOptions(field, collection, values),
      label: (key, value) => this.lookupLabel(key, value),
      loading: (field) => !field.remoteLookup && this.fieldLoading(field),
      deleteUrl: (row) => collection.deleteEndpoint(parentUUID, row),
      rowAdded: async (created) => {
        this.refreshList();
        void this.refreshEditingRevision(parentUUID);
        await this.afterRelatedCollectionRowAdded(collection, parentUUID, created);
      },
      changed: () => {
        this.refreshList();
        void this.refreshEditingRevision(parentUUID);
      },
      lifetime: this.destroyRef,
      attach: (reload) => {
        this.embeddedReloads.set(collection.key, reload);
        return () => {
          if (this.embeddedReloads.get(collection.key) === reload)
            this.embeddedReloads.delete(collection.key);
        };
      },
    };
  }

  private embeddedCollectionConfig(
    collection: ConfigurableCrudRelatedCollection,
    parentUUID: string,
  ): ConfigurableCrudConfig {
    // Built lazily from the template (relatedCollectionInjector), outside any injection context:
    // run the page's own config factory in the page injector so it may call inject().
    if (collection.config) {
      const factory = collection.config;
      return runInInjectionContext(this.pageInjector, () => factory(parentUUID));
    }
    const [path, query = ''] = collection.endpoint(parentUUID).split('?', 2);
    const updateEndpoint = collection.updateEndpoint?.(parentUUID);
    return {
      endpoint: path,
      listQuery: Object.fromEntries(new URLSearchParams(query)),
      updateEndpoint,
      uuidField: collection.uuidField,
      pageTitle: collection.label,
      // Not rendered: the parent tab label names the collection.
      pageDescription: collection.dialogDescription ?? collection.label,
      createTitle: collection.createTitle ?? collection.addLabel ?? 'New',
      editTitle: collection.editTitle ?? 'Edit',
      createLabel: collection.addLabel,
      createTooltip: collection.addTooltip,
      dialogDescription: collection.dialogDescription ?? '',
      searchPlaceholder: 'Search',
      emptyLabel: collection.emptyLabel,
      deleteTitle: 'Delete',
      deleteMessage: 'Delete this record?',
      deleteSelectedTitle: 'Delete selected',
      deleteSelectedMessage: 'Delete {count} records?',
      savedMessage: collection.savedMessage ?? 'Record saved successfully.',
      deletedMessage: collection.deletedMessage ?? 'Record deleted successfully.',
      deleteFailedMessage: 'Failed to delete record.',
      canEdit: Boolean(updateEndpoint),
      bulkDelete: collection.bulkDelete ?? false,
      bulkDeleteEndpoint: collection.bulkDeleteEndpoint?.(parentUUID),
      bulkDeletePayload: collection.bulkDeletePayload,
      serverSidePagination: collection.serverSidePagination,
      listFilters: collection.listFilters,
      statusFilter: collection.columns.some((column) => column.kind === 'status'),
      statusMode: 'number',
      activeValue: 1,
      inactiveValue: 0,
      activeStatusValues: [1, 'true'],
      initialValues: collection.initialValues,
      fields: collection.fields,
      columns: collection.columns.map((column) => {
        if (column.kind === 'status') {
          return {
            id: column.id,
            label: column.label,
            field: column.field,
            kind: 'status' as const,
          };
        }
        const kind = column.kind === 'identity' || column.kind === 'number' ? column.kind : 'text';
        return {
          id: column.id,
          label: column.label,
          field: column.field,
          kind,
          uuidField:
            column.uuidField ?? (column.kind === 'identity' ? collection.uuidField : undefined),
          value: (row: ConfigurableCrudRecord) => this.relatedCollectionColumnValue(row, column),
        };
      }),
      rowActions: (collection.rowActions ?? []).map((action) => ({
        key: action.key,
        label: action.label,
        icon: action.icon,
        tooltip: action.label,
        visible: action.visible,
        request: action.request,
      })),
      payload: (values) =>
        collection.payload ? collection.payload(values) : relatedPayload(values, collection.fields),
      fieldChange: (key, value, current) =>
        this.relatedCollectionFieldChange(collection, key, value, current),
    };
  }

  /** Row action bound to a column (`column.rowAction`), when visible for the row. */
  columnRowAction(row: T, column: ConfigurableCrudColumn): ConfigurableCrudRowAction | null {
    if (!column.rowAction) return null;
    return this.rowActions(row).find((action) => action.key === column.rowAction) ?? null;
  }

  collectionActions(): readonly ConfigurableCrudRowAction[] {
    const row = this.editingRecord();
    return row ? this.rowActions(row).filter((action) => Boolean(action.collection)) : [];
  }

  rowActions(_row: T): readonly ConfigurableCrudRowAction[] {
    return (this.config.rowActions ?? []).filter((action) => action.visible?.(_row) !== false);
  }

  inlineRowActions(row: T): readonly ConfigurableCrudRowAction[] {
    return this.rowActions(row).filter((action) => Boolean(action.inline));
  }

  menuRowActions(row: T): readonly ConfigurableCrudRowAction[] {
    return this.rowActions(row).filter((action) => !action.inline);
  }

  filterActions(): readonly ConfigurableCrudFilterAction[] {
    return this.config.filterActions ?? [];
  }

  filterActionMenu(): ConfigurableCrudFilterActionMenu | null {
    return this.config.filterActionMenu ?? null;
  }

  /**
   * Read-only counters beside the filter actions (for example extensions online/offline), in the
   * status chip palette. Pages that keep live counters override it.
   */
  listSummary(): readonly ConfigurableCrudListSummaryItem[] {
    return [];
  }

  /** Translated tooltip of a `status` chip (for example since when); empty shows none. */
  statusChipTooltip(_row: T, _column: ConfigurableCrudColumn): string {
    return '';
  }

  isFilterActionMenuDisabled(menu: ConfigurableCrudFilterActionMenu): boolean {
    return (
      !menu.actions.length || menu.actions.every((action) => this.isFilterActionDisabled(action))
    );
  }

  isFilterActionDisabled(_action: ConfigurableCrudFilterAction): boolean {
    return false;
  }

  filterActionBadge(action: ConfigurableCrudFilterAction): number | null {
    const count = action.badge?.() ?? 0;
    return count > 0 ? count : null;
  }

  /**
   * Translation key shown under a disabled contextual filter action (for example "select a
   * PABX first"). Pages that disable actions override it; `null` keeps only the tooltip line.
   */
  filterActionDisabledReason(_action: ConfigurableCrudFilterAction): string | null {
    return null;
  }

  canEditRow(row: T): boolean {
    return this.canEdit() && (this.config.canEditRow?.(row) ?? true);
  }

  canDeleteRow(row: T): boolean {
    return this.canDelete() && (this.config.canDeleteRow?.(row) ?? true);
  }

  /** Translation key explaining why a listed row action is disabled, or `null`. */
  rowActionDisabledReason(action: ConfigurableCrudRowAction, row: T): string | null {
    return action.disabledReason?.(row) ?? null;
  }

  /**
   * Second line of a row action in the `more_vert` menu: the disabled reason, else the tooltip
   * unless it only repeats the label (the menu already shows the label as the item text).
   */
  rowActionDescription(action: ConfigurableCrudRowAction, row: T): string | null {
    const reason = this.rowActionDisabledReason(action, row);
    if (reason) return reason;
    return action.tooltip && action.tooltip !== action.label ? action.tooltip : null;
  }

  /**
   * Record name shown in the row actions menu heading: the first visible column that is not a
   * status chip (pages such as Agents lead with the status column).
   */
  rowMenuHint(row: T): string {
    const column = this.tableColumns().find((item) => item.kind !== 'status');
    return column ? this.columnText(row, column) : '';
  }

  private readonly actionRouter = inject(Router);

  async runRowAction(action: ConfigurableCrudRowAction, row: T): Promise<void> {
    if (action.visible?.(row) === false) return;
    if (this.rowActionDisabledReason(action, row)) return;
    if (action.navigate) {
      await this.actionRouter.navigate(action.navigate(row));
      return;
    }
    if (action.run) {
      await action.run(row);
      return;
    }
    if (action.request) {
      await this.runRowActionRequest(action.request, row);
      return;
    }
    const factory = action.collection ?? action.form;
    if (!factory) {
      await this.handleRowAction(action, row);
      return;
    }
    const { ConfigurableCrudCollectionDialog } =
      await import('./configurable-crud-collection-dialog');
    const formOnly = Boolean(action.form);
    if (!formOnly) {
      const collectionConfig = factory(row);
      const binding = openCrudTemplateDialog(
        this.dialog,
        ConfigurableCrudCollectionDialog,
        ['crud-form-dialog', 'crud-collection-dialog'],
        {
          data: {
            ...collectionConfig,
            requestApi: collectionConfig.requestApi ?? this.api,
            collectionDialog: true,
            formOnly: false,
          },
        },
      );
      await firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
      this.refreshList();
      for (const reload of this.embeddedReloads.values()) reload();
      return;
    }
    await this.openFormOnlyDialog(factory(row));
  }

  /**
   * One-shot form dialog (create call only) over the list. A page may pass its own dialog
   * component, a subclass of `ConfigurableCrudCollectionDialog` that reads the API answer in
   * `afterSave` (for example to show a per-record result).
   */
  protected async openFormOnlyDialog(
    config: ConfigurableCrudConfig,
    component?: ComponentType<unknown>,
  ): Promise<void> {
    const dialogComponent =
      component ??
      (await import('./configurable-crud-collection-dialog')).ConfigurableCrudCollectionDialog;
    const ref = this.dialog.open(dialogComponent, {
      data: {
        ...config,
        requestApi: config.requestApi ?? this.api,
        collectionDialog: true,
        formOnly: true,
      },
      width: '0',
      maxWidth: '0',
      height: '0',
      maxHeight: '0',
      autoFocus: false,
      restoreFocus: true,
      panelClass: 'quick-create-host-dialog',
      disableClose: true,
    });
    await firstValueFrom(ref.afterClosed());
    this.refreshList();
  }

  closeCollectionDialog(): void {}

  handleRowAction(_action: ConfigurableCrudRowAction, _row: T): void | Promise<void> {}

  handleFilterAction(_action: ConfigurableCrudFilterAction): void | Promise<void> {}

  /** Reset Save/New in the existing dialog, after any follow-up upload succeeds. */
  protected resetFormAfterSave(): void {
    this.resetFieldErrors();
    this.editingRecord.set(null);
    this.formValues.set(this.emptyFormValues());
    this.dateDrafts.clear();
    this.fileUploadProgress.set(null);
  }

  protected afterSave(_context: ConfigurableCrudSaveContext<T>): void | Promise<void> {}

  /**
   * Request options of the create/update call. Pages whose dialog owns an idempotency key (one per
   * dialog, kept across a retry of unchanged values) return it here; by default `ApiService`
   * derives the key from the request intent.
   */
  protected saveRequestOptions(): MutationOptions | undefined {
    return undefined;
  }

  /** Save calls show their failure here, once, instead of also in the API interceptor. */
  private handledSaveRequestOptions(): MutationOptions & { handledErrors: true } {
    const { silent: _silent, ...options } = this.saveRequestOptions() ?? {};
    return { ...options, handledErrors: true };
  }

  /**
   * The one toast of a failed save. An expired session (401) is still shown by the interceptor;
   * server and network failures offer "Report problem" like every other failed call.
   */
  private showSaveError(error: unknown): void {
    if (isHttpError(error) && error.status === 401) return;
    const message = this.t(this.errorMessage(error));
    const failedUrl = isHttpError(error) ? error.url : null;
    if (offersProblemReport(error, failedUrl)) {
      this.snack.errorWithAction(message, 'Report problem', () => this.reportSaveProblem(), 8000);
    } else {
      this.snack.error(message);
    }
  }

  private reportSaveProblem(): void {
    this.pageInjector.get(ApiErrorToastService).reportProblem();
  }

  /**
   * Override and return true when `afterSave` still needs the dialog open, e.g. to run a
   * managed file upload and show its progress (app.md "File Upload Progress Baseline"). The
   * subclass is then responsible for calling `closeDialog()` itself once the upload settles.
   */
  /** Follow-up uploads may own the final success notification. */
  protected showMetadataSaveSuccess(): boolean {
    return true;
  }

  protected keepDialogOpenAfterSave(): boolean {
    return false;
  }

  /**
   * Runs a `postFormWithProgress`-style upload while updating `fileUploadActive`/
   * `fileUploadProgress` for the shared dialog progress UI. Resolves with the last known
   * progress; rejects with `UploadCancelledError` on `cancelFileUpload()`.
   */
  protected async runManagedFileUpload<U = unknown>(
    source: Observable<FileUploadProgress<U>>,
    fileSize: number | null,
  ): Promise<FileUploadProgress<U>> {
    this.fileUploadActive.set(true);
    let last: FileUploadProgress<U> = createInitialFileUploadProgress<U>(fileSize);
    const execution = runFileUploadExecution<U>({
      fileSize,
      source,
      setProgress: (progress) => {
        last = progress;
        this.fileUploadProgress.set(progress as FileUploadProgress<unknown>);
      },
      currentProgress: () => last,
      errorMessage: (error) => this.errorMessage(error),
    });
    this.fileUploadExecution = execution;
    try {
      await execution.done;
    } finally {
      this.fileUploadExecution = null;
      this.fileUploadActive.set(false);
    }
    return last;
  }

  private async runRowActionRequest(
    request: ConfigurableCrudRowActionRequest,
    row: T,
  ): Promise<void> {
    if (request.confirm) {
      const confirmed = await this.confirmAction(
        request.confirm.title,
        request.confirm.message,
        request.confirm.confirmLabel,
      );
      if (!confirmed) return;
    }
    this.mutating.set(true);
    try {
      const endpoint = request.endpoint(row);
      const body = request.body?.(row) ?? {};
      if (request.method === 'put') await this.api.put(endpoint, body);
      else if (request.method === 'delete') await this.api.delete(endpoint);
      else await this.api.post(endpoint, body);
      // A row action may replace a loaded secret (e.g. a regenerated password): never show the old one.
      for (const column of this.config.columns) {
        if (column.secretLoader) this.resetSecret(row, column.id);
      }
      this.snack.success(this.t(request.successMessage));
      this.itemsResource.reload();
      this.afterRowActionRequest(row);
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    } finally {
      this.mutating.set(false);
    }
  }

  private async uploadCreate(
    formPayload: ConfigurableCrudRecord,
    upload: NonNullable<ConfigurableCrudConfig['createUpload']>,
  ): Promise<unknown> {
    const file = formPayload[upload.fileField];
    if (!(file instanceof File) && upload.optional) {
      const { [upload.fileField]: _file, ...rest } = formPayload;
      return this.api.post(this.createEndpoint(), this.augmentPayload(rest), {
        handledErrors: true,
      });
    }
    if (!(file instanceof File)) throw new Error(this.t('Select a file to upload.'));
    const body = new FormData();
    if (upload.includeFields) {
      for (const [key, value] of Object.entries(formPayload)) {
        if (key === upload.fileField || value === null || value === undefined || value === '')
          continue;
        if (typeof value === 'object') continue;
        body.append(key, String(value));
      }
    }
    body.append(upload.formField, file);
    const progress = await this.runManagedFileUpload(
      this.api.postFormWithProgress(this.createEndpoint(), body, { handledErrors: true }),
      file.size,
    );
    return progress.response;
  }

  cancelFileUpload(): void {
    this.fileUploadExecution?.cancel();
  }

  async runBulkAction(action: ConfigurableCrudBulkAction): Promise<void> {
    const ids = [...this.selectedUUIDs()];
    if (!ids.length) return;
    if (action.max && ids.length > action.max) {
      this.snack.warning(
        this.t('Select at most {count} records').replace('{count}', String(action.max)),
      );
      return;
    }
    const selected = new Set(ids);
    const rows = this.rows().filter((row) => selected.has(String(row[this.config.uuidField])));
    let done: boolean | void;
    if (action.request) {
      const body = action.request.body?.(ids, rows) ?? {};
      if (action.request.method === 'post') await this.api.post(action.request.endpoint(ids, rows), body);
      else if (action.request.method === 'put') await this.api.put(action.request.endpoint(ids, rows), body);
      else await this.api.delete(action.request.endpoint(ids, rows), body);
      done = true;
    } else done = await action.run(ids, rows);
    if (done === true) this.selectedUUIDs.set(new Set());
  }

  async deleteSelectedItems(): Promise<void> {
    if (!this.bulkDeleteEnabled()) return;
    // Bulk delete follows the per-row rule (canDeleteRow, often decided by the server).
    const known = new Map(this.rows().map((row) => [String(row[this.config.uuidField]), row]));
    const ids = [...this.selectedUUIDs()].filter((id) => {
      const row = known.get(id);
      return !row || this.canDeleteRow(row);
    });
    if (!ids.length) {
      if (this.selectedUUIDs().size) this.snack.warning(this.t(this.config.deleteFailedMessage));
      return;
    }
    const preconditions = this.config.bulkDeletePayload?.(
      this.rows().filter((row) => ids.includes(String(row[this.config.uuidField]))),
    );

    const message = this.config.deleteSelectedMessage.replace('{count}', String(ids.length));
    const confirmed = await this.confirm(this.config.deleteSelectedTitle, message);
    if (!confirmed) return;

    if (this.config.bulkDelete === 'per-row') {
      await this.deleteSelectedRowByRow(ids.map((id) => known.get(id)).filter((row) => !!row));
      return;
    }

    this.mutating.set(true);
    try {
      const response = await this.api.delete<{ data?: { failed?: ConfigurableCrudRecord[] } }>(
        this.bulkDeleteEndpoint(),
        {
          ids,
          ...preconditions,
        },
      );
      const displayedUUIDs = new Map(ids.map((id) => [id.replaceAll('-', '').toLowerCase(), id]));
      this.selectedUUIDs.set(
        new Set(
          (response?.data?.failed ?? [])
            .map((item) => String(item['uuid'] ?? item[this.config.uuidField] ?? ''))
            .map((id) => displayedUUIDs.get(id.replaceAll('-', '').toLowerCase()) ?? id)
            .filter(Boolean),
        ),
      );
      if (!this.trackOperation(response)) this.snack.success(this.t(this.config.deletedMessage));
      if (response?.data?.failed?.length)
        this.snack.warning(this.t(this.config.deleteFailedMessage));
      this.itemsResource.reload();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || this.config.deleteFailedMessage));
    } finally {
      this.mutating.set(false);
    }
  }

  /**
   * `bulkDelete: 'per-row'`: deletes the confirmed rows one after another through the single delete
   * request (and `afterDelete` of each deleted row). Rows that fail stay selected; the first API
   * message is shown.
   */
  private async deleteSelectedRowByRow(rows: T[]): Promise<void> {
    this.mutating.set(true);
    const failed = new Set<string>();
    let firstError = '';
    let tracked = false;
    try {
      for (const row of rows) {
        try {
          const response = await this.deleteRowRequest(row);
          if (this.trackOperation(response)) tracked = true;
          this.afterDelete(row);
        } catch (error) {
          failed.add(String(row[this.config.uuidField]));
          firstError ||= this.errorMessage(error);
        }
      }
      this.selectedUUIDs.set(failed);
      if (failed.size === rows.length) {
        this.snack.error(this.t(firstError || this.config.deleteFailedMessage));
      } else if (failed.size) {
        this.snack.warning(this.t(firstError || this.config.deleteFailedMessage));
      } else if (!tracked) {
        this.snack.success(this.t(this.config.deletedMessage));
      }
      this.itemsResource.reload();
    } finally {
      this.mutating.set(false);
    }
  }

  /** The DELETE request of one row (single delete and `bulkDelete: 'per-row'`). */
  protected deleteRowRequest(row: T): Promise<unknown> {
    return this.api.delete(this.deleteUrlFor(row), this.config.deletePayload?.(row));
  }

  closeDialog(): void {
    this.isFormDialogOpen.set(false);
    this.resetFieldErrors();
    this.dateDrafts.clear();
    this.revealedPasswordFields.set(new Set());
    this.dialogBinding?.ref.close();
    if (this.quickCreateMode && !this.quickCreateSaving) {
      this.quickCreateSession?.complete(this.quickCreateResult ?? { option: null });
    }
  }

  fieldValue(key: string): string | number | boolean | null {
    const value = this.formValues()[key];
    if (value === undefined) return '';
    return value as string | number | boolean | null;
  }

  fieldValueString(key: string): string {
    const value = this.formValues()[key];
    const field = this.config.fields.find((candidate) => candidate.key === key);
    if (field?.type === 'date') return this.formatDateForInput(value);
    return value === null || value === undefined ? '' : String(value);
  }

  htmlInputType(field: ConfigurableCrudField): 'color' | 'email' | 'number' | 'password' | 'text' | 'time' {
    if (field.type === 'time') return 'time';
    if (field.type === 'color') return 'color';
    if (field.type === 'number') return 'number';
    if (field.type === 'email') return 'email';
    if (field.type === 'password') {
      return this.revealedPasswordFields().has(field.key) ? 'text' : 'password';
    }
    return 'text';
  }

  /**
   * `data-report-mask` value for a form control: passwords stay hidden in the report print even
   * while revealed, and so do fields named like credentials (UUID references are not secrets).
   */
  /** Whether the select of a remote-lookup field searches on the server. */
  remoteSearchOn(field: ConfigurableCrudField): boolean {
    return !!field.remoteLookup && field.remoteLookup.searchEnabled !== false;
  }

  /** Earliest selectable date of a date field (today when `minToday`). */
  fieldMinDate(field: ConfigurableCrudField): Date | null {
    if (!field.minToday) return null;
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  /** Latest selectable date for bounded date forms. */
  fieldMaxDate(field: ConfigurableCrudField): Date | null {
    if (field.maxTodayDays === undefined) return null;
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() + field.maxTodayDays);
    return date;
  }

  reportMask(field: { key: string; type?: string; reportMask?: boolean }): '' | null {
    return crudReportMask(field);
  }

  isPasswordVisible(key: string): boolean {
    return this.revealedPasswordFields().has(key);
  }

  togglePasswordVisibility(key: string): void {
    this.revealedPasswordFields.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  generatePasswordField(key: string): void {
    const field = this.config.fields.find((item) => item.key === key);
    this.setFieldValue(key, generateCrudPassword(field?.generatedPasswordLength ?? 10));
  }

  fieldContext(): ConfigurableCrudFieldContext {
    return {
      editing: this.editingRecord() !== null,
      values: this.formValues(),
    };
  }

  isSuffixButtonDisabled(button: ConfigurableCrudFieldSuffixButton): boolean {
    return button.disabledWhen ? button.disabledWhen(this.fieldContext()) : false;
  }

  runSuffixButton(button: ConfigurableCrudFieldSuffixButton): void {
    void button.onClick(this.fieldContext(), this);
  }

  /** Value binding for MatDatepickerInput must always be a Date or null, never typed text. */
  fieldDateValue(key: string): Date | null {
    const normalized = this.normalizeDateForPayload(this.formValues()[key]);
    if (!normalized) return null;

    const [year, month, day] = normalized.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  onDateInput(key: string, event: { value: Date | null; targetElement: HTMLElement }): void {
    const rawValue =
      event.targetElement instanceof HTMLInputElement ? event.targetElement.value.trim() : '';

    // A non-empty null value is an incomplete or invalid draft. Do not write it through
    // the datepicker value accessor, otherwise Material clears the user's typed text.
    if (event.value === null && rawValue) {
      this.dateDrafts.set(key, rawValue);
      return;
    }

    this.dateDrafts.delete(key);
    this.setFieldValue(key, event.value);
  }

  currencyForField(field: ConfigurableCrudField): string {
    const fromRecord = field.currencyKey ? this.formValues()[field.currencyKey] : null;
    const candidate = fromRecord ?? field.currencyCode ?? this.defaultCurrency();
    const currency = String(candidate ?? '')
      .trim()
      .toUpperCase();
    return /^[A-Z]{3}$/.test(currency) ? currency : this.defaultCurrency();
  }

  currencyLabelSuffix(field: ConfigurableCrudField): string {
    return field.type === 'currency' ? ` (${this.currencyForField(field)})` : '';
  }

  listFieldConfig(field: ConfigurableCrudField): ListFieldConfig {
    return {
      label: this.translatedFieldLabel(field) + (this.isFieldRequired(field) ? '*' : ''),
      help: this.fieldHelp(field),
      placeholder: field.listPlaceholder ?? 'form.list.placeholder',
      itemKind: field.listItem ?? 'text',
      value: this.fieldValueArray(field.key),
      disabled: this.isFieldDisabled(field),
      invalid: this.hasFieldError(field),
      errorMessage: this.fieldErrorText(field),
    };
  }

  setListDraftError(field: ConfigurableCrudField, message: string | null): void {
    this.listDraftErrors.update((current) => {
      const next = new Map(current);
      if (message) next.set(field.key, customFieldError(message));
      else next.delete(field.key);
      return next;
    });
    if (!message) this.refreshFieldError(field.key);
  }

  fieldValueArray(key: string): readonly unknown[] {
    const value = this.formValues()[key];
    return Array.isArray(value) ? value : [];
  }

  fieldFileName(key: string): string {
    const value = this.formValues()[key];
    return value instanceof File ? value.name : '';
  }

  onFileInput(key: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setFieldValue(key, input.files?.[0] ?? null);
  }

  private scalarText(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
  }

  private fillFromRemoteSelection(field: ConfigurableCrudField, value: unknown): void {
    const lookup = field.remoteLookup!;
    const item = (this.remoteLookups.value()[field.key]?.items ?? []).find(
      (row: ConfigurableCrudRecord) => String(row[lookup.uuidField] ?? '') === String(value ?? ''),
    );
    if (!item) return;
    for (const [target, source] of Object.entries(lookup.fill ?? {})) {
      const next = item[source];
      if (next === null || next === undefined || next === '') continue;
      const current = String(this.formValues()[target] ?? '');
      const createDefault =
        lookup.fillReplacesCreateDefault &&
        !this.editingRecord() &&
        current === this.scalarText(this.config.initialValues?.[target]);
      if (current && !createDefault && current !== this.remoteFilledValues.get(target)) continue;
      this.remoteFilledValues.set(target, String(next));
      this.formValues.update((values) => ({ ...values, [target]: next }));
    }
  }

  setFieldValue(key: string, value: unknown): void {
    const previous = this.formValues()[key];
    const remoteField = this.config.fields.find((field) => field.key === key && field.remoteLookup);
    if (remoteField) {
      const option = this.fieldOptions(remoteField).find((item) => item.value === value);
      if (option) this.selectedRemoteOptions.set(key, option);
      else this.selectedRemoteOptions.delete(key);
    }
    try {
      this.formValues.update((current) => {
        const next = { ...current, [key]: value };
        return this.config.fieldChange?.(key, value, next) ?? next;
      });
    } catch (error) {
      this.snack.error(
        this.t(error instanceof Error ? error.message : 'Enter a valid JSON object.'),
      );
      return;
    }
    if (previous !== this.formValues()[key]) {
      for (const field of this.config.fields) {
        if (Object.values(field.remoteLookup?.parameters ?? {}).includes(key)) {
          this.formValues.update((current) => ({
            ...current,
            [field.key]: field.multiple ? [] : '',
          }));
          this.selectedRemoteOptions.delete(field.key);
          // A child created for the previous parent is not an option in the new scope.
          this.quickCreatedOptions.update((options) => ({ ...options, [field.key]: [] }));
          this.remoteLookupCache.delete(field.key);
          this.remoteQueries.update((queries) => ({
            ...queries,
            [field.key]: { search: '', offset: 0 },
          }));
        }
      }
    }
    if (remoteField?.remoteLookup?.fill && previous !== value)
      this.fillFromRemoteSelection(remoteField, value);
    this.onFieldValueChanged(key, value);
    this.syncCopyActionsForSource(key);
    this.clearCopyActionsForTarget(key);
    this.refreshFieldError(key);
  }

  async searchPostalCode(field: ConfigurableCrudField, event?: Event): Promise<void> {
    event?.preventDefault();
    if (!field.postalLookup || this.postalLookupLoadingKey()) return;
    if (field.postalLookup.enabledWhen && !field.postalLookup.enabledWhen(this.formValues())) {
      this.snack.warning(this.t('registry.postalBrazilOnly'));
      return;
    }

    const normalizedZip = this.fieldValueString(field.key).replace(/\D/g, '');
    if (!normalizedZip) {
      this.snack.warning('Inform a postal code to search.');
      return;
    }
    if (normalizedZip.length !== 8) {
      this.snack.warning('Invalid postal code. Provide 8 digits.');
      return;
    }

    this.postalLookupLoadingKey.set(field.key);
    this.setFieldValue(field.key, normalizedZip);

    try {
      const response = await this.api.get<{ data?: { item?: ConfigurableCrudRecord } }>(
        `postal-codes/${normalizedZip}`,
      );
      const item = response?.data?.item ?? {};
      const lookup = field.postalLookup;
      const next: ConfigurableCrudRecord = { [field.key]: normalizedZip };

      this.assignPostalLookupValue(next, lookup.streetKey, item['street']);
      this.assignPostalLookupValue(next, lookup.districtKey, item['district']);
      this.assignPostalLookupValue(next, lookup.complementKey, item['complement']);
      this.assignPostalLookupValue(next, lookup.cityKey, item['city']);
      this.assignPostalLookupValue(next, lookup.stateKey, item['state']);
      this.assignPostalLookupValue(next, lookup.countryKey, item['country']);
      this.assignPostalLookupValue(next, lookup.municipalityCodeKey, item['ibgeCode']);

      this.formValues.update((current) => ({ ...current, ...next }));
      for (const key of Object.keys(next)) {
        this.syncCopyActionsForSource(key);
      }
      if (lookup.numberKey) {
        queueMicrotask(() => this.focusField(lookup.numberKey as string));
      }
    } catch (error) {
      this.snack.error(this.errorMessage(error) || 'Failed to search postal code.');
    } finally {
      this.postalLookupLoadingKey.set(null);
    }
  }

  /**
   * Fills form fields from a data lookup (CNPJ, CEP) the way the postal code search does: one
   * update, copy actions (e.g. billing = main address) kept in sync. Used by field suffix buttons.
   */
  applyLookupValues(values: ConfigurableCrudRecord): void {
    this.formValues.update((current) => ({ ...current, ...values }));
    for (const key of Object.keys(values)) {
      this.syncCopyActionsForSource(key);
    }
  }

  /** Confirmation dialog for field suffix buttons (translated title, message and button). */
  askConfirmation(title: string, message: string, confirmLabel = 'Confirm'): Promise<boolean> {
    return this.confirmAction(title, message, confirmLabel);
  }

  /** Dialog for field suffix buttons (e.g. the purpose of a CPF lookup). */
  openLookupDialog<T, R = unknown>(
    component: ComponentType<T>,
    config: MatDialogConfig,
  ): MatDialogRef<T, R> {
    return this.dialog.open<T, unknown, R>(component, config);
  }

  /** Translation for field suffix buttons (the page translator). */
  translate(key: string, params?: Record<string, string | number>): string {
    return this.t(key, params);
  }

  isPostalLookupLoading(field: ConfigurableCrudField): boolean {
    return this.postalLookupLoadingKey() === field.key;
  }

  fieldClass(field: ConfigurableCrudField): string {
    const breakBefore =
      field.breakBefore ||
      field.breakBeforeWhen?.({
        editing: Boolean(this.editingRecord()),
        values: this.formValues(),
      });
    const span = crudFieldSpan(this.resolvedFieldType(field), field.span, field.wideField);
    return [`span-${span}`, breakBefore ? 'break-before' : ''].filter(Boolean).join(' ');
  }

  /** Visible rows of a text area: the layout baseline fixes four (`crud-field-layout.ts`). */
  fieldRows(_field: ConfigurableCrudField): number {
    return TEXTAREA_ROWS;
  }

  fieldLabel(field: ConfigurableCrudField): string {
    return (
      field.labelWhen?.({
        editing: Boolean(this.editingRecord()),
        values: this.formValues(),
      }) ?? field.label
    );
  }

  translatedFieldLabel(field: ConfigurableCrudField): string {
    const label = this.fieldLabel(field);
    return field.translateLabel === false ? label : this.t(label);
  }

  /** Supplemental guidance follows the values of its own form (child tables have their own). */
  fieldHelp(field: ConfigurableCrudField): string {
    return resolveCrudFieldHelp(
      field,
      { editing: Boolean(this.editingRecord()), values: this.formValues() },
      (text, params) => this.t(text, params),
    );
  }

  translatedOptionLabel(field: ConfigurableCrudField, option: ConfigurableCrudOption): string {
    return field.translateOptions === false ? option.label : this.t(option.label);
  }

  tabLabel(tab: NonNullable<ConfigurableCrudField['tab']>, fallback: string): string {
    return this.config.tabLabels?.[tab] ?? fallback;
  }

  protected assignPostalLookupValue(
    target: ConfigurableCrudRecord,
    key: string | undefined,
    value: unknown,
  ): void {
    if (!key || value === null || value === undefined) return;
    target[key] = value;
  }

  protected focusField(key: string): void {
    focusFirstInvalidField(() => this.formRoots(), [key], 0);
  }

  // ---- Required Field Feedback Baseline (app.md) ----

  hasFieldError(field: { key: string }, collection?: ConfigurableCrudRelatedCollection): boolean {
    return this.fieldErrors().has(this.fieldErrorKey(field, collection));
  }

  /** Translated reason shown under the field, or '' when the field is valid. */
  fieldErrorText(field: { key: string }, collection?: ConfigurableCrudRelatedCollection): string {
    const error = this.fieldErrors().get(this.fieldErrorKey(field, collection));
    return error ? this.t(error.message, error.params) : '';
  }

  /** `labelClass` of a form tab: identifies it for focus and marks it while it holds errors. */
  tabLabelClass(tab: string): string {
    const marker = `crud-tab-${tab}`;
    return this.tabHasErrors(marker) ? `${marker} crud-tab-invalid` : marker;
  }

  tabCollections(tab: string): readonly ConfigurableCrudRelatedCollection[] {
    return this.relatedCollections().filter((collection) => collection.tab === tab);
  }

  relatedTabLabelClass(collection: ConfigurableCrudRelatedCollection): string {
    return this.tabLabelClass(`related-${collection.key}`);
  }

  private tabHasErrors(marker: string): boolean {
    for (const key of this.fieldErrors().keys()) {
      if (this.errorTabMarker(key) === marker) return true;
    }
    return false;
  }

  private errorTabMarker(key: string): string {
    const [collectionKey] = key.split(RELATED_FIELD_SEPARATOR, 1);
    if (key.includes(RELATED_FIELD_SEPARATOR)) return `crud-tab-related-${collectionKey}`;
    const field = this.config.fields.find((item) => item.key === key);
    return `crud-tab-${field?.tab ?? 'record'}`;
  }

  protected fieldErrorKey(
    field: { key: string },
    collection?: ConfigurableCrudRelatedCollection | string | null,
  ): string {
    const scope = typeof collection === 'string' ? collection : collection?.key;
    return scope ? `${scope}${RELATED_FIELD_SEPARATOR}${field.key}` : field.key;
  }

  /** First of `keys` whose field is visible, to point a rule about a group of fields at one. */
  protected firstVisibleField(keys: readonly string[]): string {
    return (
      keys.find((key) => {
        const field = this.config.fields.find((item) => item.key === key);
        return !!field && this.isFieldVisible(field);
      }) ?? keys[0]
    );
  }

  /**
   * Page-specific validation: marks `key` invalid with `message`, shows it as a toast and
   * focuses the field. Returns false so overrides can `return this.rejectField(...)`.
   */
  protected rejectField(
    key: string,
    message: string,
    params?: Record<string, string | number>,
  ): false {
    this.reportFieldErrors(new Map([[key, customFieldError(message, params)]]), null, {
      key: message,
      params: params ?? {},
    });
    return false;
  }

  /**
   * Marks `errors` (replacing the previous errors of the same scope: the main form when
   * `scope` is null, otherwise one related collection), shows one toast and focuses the first
   * invalid field in visual order, switching tab or expanding a compact address section.
   */
  protected reportFieldErrors(
    errors: ReadonlyMap<string, FieldError>,
    scope: string | null = null,
    toast?: { key: string; params: Record<string, string | number> },
  ): void {
    if (!errors.size) return;
    this.submitAttempted.set(true);
    const next = new Map(
      [...this.rawFieldErrors()].filter(([key]) => this.errorScope(key) !== scope),
    );
    for (const [key, error] of errors) next.set(key, error);
    this.rawFieldErrors.set(next);

    const ordered = this.orderedErrorKeys([...errors.keys()]);
    const message = toast ?? this.errorToast(ordered, errors);
    this.snack.warning(message.key, 5000, message.params);
    this.revealField(ordered[0], ordered);
  }

  protected clearFieldErrors(scope: string | null): void {
    const current = this.rawFieldErrors();
    if (![...current.keys()].some((key) => this.errorScope(key) === scope)) return;
    this.rawFieldErrors.set(
      new Map([...current].filter(([key]) => this.errorScope(key) !== scope)),
    );
  }

  protected resetFieldErrors(): void {
    this.submitAttempted.set(false);
    this.listDraftErrors.set(new Map());
    if (this.rawFieldErrors().size) this.rawFieldErrors.set(new Map());
  }

  private errorScope(key: string): string | null {
    return key.includes(RELATED_FIELD_SEPARATOR) ? key.split(RELATED_FIELD_SEPARATOR, 1)[0] : null;
  }

  private errorToast(
    ordered: readonly string[],
    errors: ReadonlyMap<string, FieldError>,
  ): { key: string; params: Record<string, string | number> } {
    const required = ordered.filter((key) => errors.get(key)?.kind === 'required');
    if (required.length)
      return missingFieldsToast(required.map((key) => this.errorFieldLabel(key)));
    const first = errors.get(ordered[0])!;
    return {
      key: 'form.validation.invalidField',
      params: {
        field: this.errorFieldLabel(ordered[0]),
        reason: this.t(first.message, first.params),
      },
    };
  }

  private errorField(key: string): ConfigurableCrudField | undefined {
    const scope = this.errorScope(key);
    if (!scope) return this.config.fields.find((field) => field.key === key);
    const fieldKey = key.slice(scope.length + RELATED_FIELD_SEPARATOR.length);
    return this.relatedCollections()
      .find((collection) => collection.key === scope)
      ?.fields.find((field) => field.key === fieldKey);
  }

  private errorFieldLabel(key: string): string {
    const field = this.errorField(key);
    return field ? this.translatedFieldLabel(field) : key;
  }

  /** Visual order: rendered tab order first, then declaration order inside the tab. */
  private orderedErrorKeys(keys: readonly string[]): string[] {
    const tabs = this.formTabGroup()?._tabs?.toArray() ?? [];
    const tabIndex = (key: string) => {
      const marker = this.errorTabMarker(key);
      const index = tabs.findIndex((tab) => labelClassList(tab.labelClass).includes(marker));
      return index < 0 ? Number.MAX_SAFE_INTEGER : index;
    };
    const declarationIndex = (key: string) => {
      const scope = this.errorScope(key);
      const fields = scope
        ? (this.relatedCollections().find((collection) => collection.key === scope)?.fields ?? [])
        : this.config.fields;
      const field = this.errorField(key);
      return field ? fields.indexOf(field) : Number.MAX_SAFE_INTEGER;
    };
    return [...keys].sort(
      (left, right) =>
        tabIndex(left) - tabIndex(right) || declarationIndex(left) - declarationIndex(right),
    );
  }

  private revealField(key: string | undefined, ordered: readonly string[] = []): void {
    if (!key) return;
    const field = this.errorField(key);
    if (field?.tab === 'address' && !this.errorScope(key)) {
      const section = this.addressSections().find((item) =>
        item.fields.some((candidate) => candidate.key === key),
      );
      if (section && this.isAddressSectionCompact(section)) this.editAddressSection(section);
    }
    const marker = this.errorTabMarker(key);
    const group = this.formTabGroup();
    const index = group?._tabs
      ?.toArray()
      .findIndex((tab) => labelClassList(tab.labelClass).includes(marker));
    if (group && index !== undefined && index >= 0 && group.selectedIndex !== index) {
      group.selectedIndex = index;
    }
    const fieldKey = (candidate: string) => {
      const scope = this.errorScope(candidate);
      return scope ? candidate.slice(scope.length + RELATED_FIELD_SEPARATOR.length) : candidate;
    };
    const keys = [key, ...ordered.filter((candidate) => candidate !== key)].map(fieldKey);
    focusFirstInvalidField(() => this.formRoots(), keys);
  }

  private formRoots(): ParentNode[] {
    const dialogId = this.dialogBinding?.ref.id;
    const dialog = dialogId ? document.getElementById(dialogId) : null;
    return [dialog, this.host.nativeElement].filter((root): root is HTMLElement => !!root);
  }

  /** After a save attempt, editing a field clears its error or re-flags a still-empty one. */
  private refreshFieldError(key: string): void {
    const current = this.rawFieldErrors();
    if (!current.has(key) && !this.submitAttempted()) return;
    const next = new Map(current);
    next.delete(key);
    const field = this.config.fields.find((item) => item.key === key);
    if (
      this.submitAttempted() &&
      field &&
      this.isFieldVisible(field) &&
      this.isFieldRequired(field) &&
      isBlankFieldValue(this.formValues()[key])
    ) {
      next.set(key, fieldError('required'));
    }
    if (next.size !== current.size || next.get(key) !== current.get(key)) {
      this.rawFieldErrors.set(next);
    }
  }

  /**
   * A 400 whose body lists `fields` (API `VALIDATION_FAILED` contract) marks those fields;
   * the API message itself was already shown as a toast.
   */
  protected markServerRejectedFields(error: unknown): void {
    const names = apiErrorFields(error);
    if (!names.length) return;
    const errors = new Map<string, FieldError>();
    for (const name of names) {
      const leaf = name.split('.').pop() ?? name;
      const field =
        this.config.fields.find((item) => (item.payloadKey ?? item.key) === name) ??
        this.config.fields.find((item) => item.key === name) ??
        this.config.fields.find((item) => (item.payloadKey ?? item.key) === leaf);
      if (field && this.isFieldVisible(field)) {
        errors.set(field.key, customFieldError('form.validation.serverRejected'));
      }
    }
    if (!errors.size) return;
    this.submitAttempted.set(true);
    this.rawFieldErrors.set(errors);
    const ordered = this.orderedErrorKeys([...errors.keys()]);
    this.revealField(ordered[0], ordered);
  }

  /** Labels seen on remote pages, so multi-selections keep readable chips across pages. */
  private readonly remoteOptionLabels = new Map<string, string>();

  private remoteLookupUrl(
    field: ConfigurableCrudField,
    limit: number,
    offset: number,
    search: string,
    boundQuery: string,
  ): string {
    const lookup = field.remoteLookup!;
    const separator = lookup.endpoint.includes('?') ? '&' : '?';
    return `${lookup.endpoint}${separator}limit=${limit}&offset=${offset}${lookup.searchEnabled === false ? '' : `&${lookup.searchParam ?? 'search'}=${encodeURIComponent(search)}`}${boundQuery ? `&${boundQuery}` : ''}`;
  }

  private remoteLookupItems(
    field: ConfigurableCrudField,
    response: { data: { items: ConfigurableCrudRecord[] } },
  ): ConfigurableCrudRecord[] {
    const exclude = new Set(field.remoteLookup?.exclude ?? []);
    const uuidField = field.remoteLookup!.uuidField;
    const accept = field.remoteLookup?.accept;
    const items = response.data.items.map((item) => field.remoteLookup?.mapItem?.(item) ?? item);
    return exclude.size || accept
      ? items.filter(
          (item) => !exclude.has(String(item[uuidField] ?? '')) && (accept?.(item) ?? true),
        )
      : items;
  }

  /** Create only: fills `autoSelectAll` relations unless the operator already chose values. */
  private async autoSelectAllRemoteOptions(): Promise<void> {
    for (const field of this.config.fields) {
      if (!field.autoSelectAll || !field.multiple || !field.remoteLookup) continue;
      const bound = remoteLookupParameters(
        field.remoteLookup.parameters,
        this.formValues(),
        field.remoteLookup.parameterValue,
        field.remoteLookup.optionalParameters,
      );
      if (!bound.ready) continue;
      let items: ConfigurableCrudRecord[];
      try {
        const response = await this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>(
          this.remoteLookupUrl(field, 200, 0, '', bound.query),
        );
        items = this.remoteLookupItems(field, response);
      } catch {
        continue;
      }
      if (this.destroyRef.destroyed) return;
      if (this.editingRecord() || this.fieldValueArray(field.key).length) continue;
      const { uuidField, labelField } = field.remoteLookup;
      const values = items.map((item) => String(item[uuidField] ?? '')).filter(Boolean);
      for (const item of items) {
        const value = String(item[uuidField] ?? '');
        if (value)
          this.remoteOptionLabels.set(`${field.key}:${value}`, String(item[labelField] ?? value));
      }
      if (values.length) this.setFieldValue(field.key, values);
    }
  }

  resolvedFieldType(field: ConfigurableCrudField): ConfigurableCrudFieldType | undefined {
    return (
      field.typeWhen?.({ values: this.formValues(), editing: Boolean(this.editingRecord()) }) ??
      field.type
    );
  }

  fieldOptions(field: ConfigurableCrudField): readonly ConfigurableCrudOption[] {
    if (field.remoteLookup) {
      const lookup = field.remoteLookup;
      const result = this.remoteLookups.value()[field.key];
      const options: ConfigurableCrudOption[] = (result?.items ?? []).map(
        (r: ConfigurableCrudRecord) => {
          const value = String(r[lookup.uuidField]);
          const label = String(r[lookup.labelField] ?? r[lookup.uuidField]);
          this.remoteOptionLabels.set(`${field.key}:${value}`, label);
          const description =
            lookup.description?.(r, (key) => this.t(key)) ??
            (lookup.descriptionField ? String(r[lookup.descriptionField] ?? '').trim() : '');
          return description ? { value, label, description } : { value, label };
        },
      );
      // Keep selected values that are not on the current remote page; an empty selection
      // (single '' or multiple []) never produces a blank option.
      const selectedValues = field.multiple
        ? this.fieldValueArray(field.key).map(String)
        : [String(this.fieldValue(field.key) ?? '')];
      for (const selected of selectedValues.filter(Boolean).reverse()) {
        if (options.some((o) => o.value === selected)) continue;
        options.unshift({
          value: selected,
          label: String(
            (this.selectedRemoteOptions.get(field.key)?.value === selected
              ? this.selectedRemoteOptions.get(field.key)?.label
              : undefined) ??
              this.remoteOptionLabels.get(`${field.key}:${selected}`) ??
              (field.multiple
                ? undefined
                : lookup.selectedLabel && this.editingRecord()
                  ? lookup.selectedLabel(this.editingRecord()!)
                  : this.editingRecord()?.[lookup.selectedLabelField ?? lookup.labelField]) ??
              selected,
          ),
        });
      }
      return this.withQuickCreatedOptions(field, options);
    }

    return this.withQuickCreatedOptions(
      field,
      field.optionsWhen?.({ values: this.formValues(), editing: Boolean(this.editingRecord()) }) ??
        field.options ??
        this.lookupOptions(field.key),
    );
  }

  translatedSelectOptions(
    field: ConfigurableCrudField,
    options: readonly ConfigurableCrudOption[],
  ): readonly ConfigurableCrudOption[] {
    return options.map((option) => ({
      ...option,
      label: this.translatedOptionLabel(field, option),
    }));
  }

  statusFilterOptions(): readonly ConfigurableCrudOption[] {
    if (this.config.statusFilterOptions?.length) {
      return this.config.statusFilterOptions.map((option) => ({
        ...option,
        label: this.t(option.label),
      }));
    }
    return [
      { value: '', label: this.t('All') },
      ...this.statusOptions().map((option) => ({ ...option, label: this.t(option.label) })),
    ];
  }

  readonly filterRemoteQueries = signal<Record<string, { search: string; offset: number }>>({});
  /** Same per-filter reuse as `remoteLookupCache` for list filters. */
  private readonly filterRemoteLookupCache = new Map<
    string,
    { url: string; result: { items: ConfigurableCrudRecord[]; total: number; error: boolean } }
  >();
  readonly filterRemoteLookups = resource({
    params: () => ({
      queries: this.filterRemoteQueries(),
      filters: this.config.listFilters?.filter((f) => f.remoteLookup) ?? [],
    }),
    defaultValue: {} as Record<
      string,
      { items: ConfigurableCrudRecord[]; total: number; error: boolean }
    >,
    loader: async ({ params }) =>
      Object.fromEntries(
        await Promise.all(
          params.filters.map(async (f) => {
            const q = params.queries[f.key] ?? { search: '', offset: 0 };
            const lookup = f.remoteLookup!;
            const query = new URLSearchParams({
              limit: '50',
              offset: String(q.offset),
              [lookup.searchParam ?? 'search']: q.search,
            });
            const url = `${lookup.endpoint}${lookup.endpoint.includes('?') ? '&' : '?'}${query}`;
            const cached = this.filterRemoteLookupCache.get(f.key);
            if (cached?.url === url) return [f.key, cached.result];
            try {
              const response = await this.api.get<{
                data: { items: ConfigurableCrudRecord[]; total: number };
              }>(url);
              const result = { ...response.data, error: false };
              this.filterRemoteLookupCache.set(f.key, { url, result });
              return [f.key, result];
            } catch {
              return [f.key, { items: [], total: 0, error: true }];
            }
          }),
        ),
      ),
  });
  filterRemoteSearch(filter: ConfigurableCrudListFilter, search: string) {
    this.filterRemoteQueries.update((q) => ({ ...q, [filter.key]: { search, offset: 0 } }));
  }
  filterRemotePage(filter: ConfigurableCrudListFilter, direction: number) {
    const old = this.filterRemoteQueries()[filter.key] ?? { search: '', offset: 0 };
    this.filterRemoteQueries.update((q) => ({
      ...q,
      [filter.key]: { ...old, offset: Math.max(0, old.offset + direction * 50) },
    }));
  }
  filterRemoteNext(filter: ConfigurableCrudListFilter) {
    return (
      (this.filterRemoteQueries()[filter.key]?.offset ?? 0) + 50 <
      (this.filterRemoteLookups.value()[filter.key]?.total ?? 0)
    );
  }
  filterRemotePrevious(filter: ConfigurableCrudListFilter) {
    return (this.filterRemoteQueries()[filter.key]?.offset ?? 0) > 0;
  }
  filterRemoteError(filter: ConfigurableCrudListFilter) {
    return this.filterRemoteLookups.value()[filter.key]?.error ?? false;
  }
  listFilterOptions(filter: ConfigurableCrudListFilter): readonly ConfigurableCrudOption[] {
    if (filter.remoteLookup)
      return (this.filterRemoteLookups.value()[filter.key]?.items ?? []).map(
        (row: ConfigurableCrudRecord) => ({
          value: String(row[filter.remoteLookup!.uuidField]),
          label: String(row[filter.remoteLookup!.labelField] ?? ''),
        }),
      );
    if (filter.type === 'search-select') {
      return filter.options ?? this.lookupOptions(filter.key);
    }
    return [
      { value: '', label: filter.emptyValueLabel ?? 'All' },
      ...(filter.options ?? this.lookupOptions(filter.key)),
    ];
  }

  translatedListFilterOptions(
    filter: ConfigurableCrudListFilter,
  ): readonly ConfigurableCrudOption[] {
    return this.listFilterOptions(filter).map((option) => ({
      ...option,
      label: filter.translateOptions || option.value === '' ? this.t(option.label) : option.label,
    }));
  }

  listFilterValue(filter: ConfigurableCrudListFilter): string | number | boolean | null {
    return this.listFilterValues()[filter.key] ?? '';
  }

  setListFilterValue(filter: ConfigurableCrudListFilter, value: string | number | boolean | null) {
    this.listFilterValues.update((current) => ({ ...current, [filter.key]: value }));
  }

  /** Text filters apply like Search: on Enter/Apply, or at once when cleared. */
  onListFilterInput(filter: ConfigurableCrudListFilter, value: string): void {
    this.setListFilterValue(filter, value);
    if (!value.trim() && this.appliedFilters().extra[filter.key]) this.applySearchFilters();
  }

  /** Value binding for MatDatepickerInput in list filters must always be a Date or null. */
  listFilterDateValue(filter: ConfigurableCrudListFilter): Date | null {
    const normalized = this.normalizeDateForPayload(this.listFilterValues()[filter.key]);
    if (!normalized) return null;
    const [year, month, day] = normalized.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  onListFilterDateInput(
    filter: ConfigurableCrudListFilter,
    event: { value: Date | null; targetElement: HTMLElement },
  ): void {
    const rawValue =
      event.targetElement instanceof HTMLInputElement ? event.targetElement.value.trim() : '';
    if (event.value === null && rawValue) return;
    const normalized = event.value ? (this.normalizeDateForPayload(event.value) ?? '') : '';
    this.setListFilterValue(filter, normalized);
    this.applySearchFilters();
  }

  listFilterLoading(filter: ConfigurableCrudListFilter): boolean {
    return filter.remoteLookup
      ? this.filterRemoteLookups.isLoading()
      : (filter.loading?.() ?? false);
  }

  remoteSearchChanged(field: ConfigurableCrudField, search: string): void {
    if (!field.remoteLookup) return;
    this.remoteQueries.update((q) => ({ ...q, [field.key]: { search, offset: 0 } }));
  }
  remotePageChanged(field: ConfigurableCrudField, direction: number): void {
    const old = this.remoteQueries()[field.key] ?? { search: '', offset: 0 };
    this.remoteQueries.update((q) => ({
      ...q,
      [field.key]: { ...old, offset: Math.max(0, old.offset + direction * 50) },
    }));
  }
  remoteHasNext(field: ConfigurableCrudField): boolean {
    const page = this.remoteLookups.value()[field.key];
    return (page?.rawCount ?? page?.items.length ?? 0) === 50;
  }
  remoteHasPrevious(field: ConfigurableCrudField): boolean {
    return (this.remoteQueries()[field.key]?.offset ?? 0) > 0;
  }
  remoteError(field: ConfigurableCrudField): boolean {
    return this.remoteLookups.value()[field.key]?.error ?? false;
  }

  fieldLoading(field: ConfigurableCrudField): boolean {
    return field.remoteLookup ? this.remoteLookups.isLoading() : (field.loading?.() ?? false);
  }

  /** Explicit field config wins; otherwise the canonical registry entry for the FK `source`. */
  protected resolveQuickCreate(
    field: ConfigurableCrudField,
  ): ConfigurableCrudQuickCreateConfig | null {
    if (field.quickCreate === false) return null;
    if (field.quickCreate) return field.quickCreate;
    if (field.type !== 'search-select') return null;
    return quickCreateRegistryEntry(field.source);
  }

  canQuickCreate(field: ConfigurableCrudField): boolean {
    const quickCreate = this.resolveQuickCreate(field);
    if (!quickCreate || this.isFieldDisabled(field)) return false;
    if (
      quickCreate.permission &&
      !hasEffectivePermission(
        this.quickCreateAuth.user()?.permissions ?? [],
        quickCreate.permission,
      )
    ) {
      return false;
    }
    const context: ConfigurableCrudQuickCreateContext = {
      editing: Boolean(this.editingRecord()),
      values: this.formValues(),
    };
    return typeof quickCreate.enabled === 'function'
      ? quickCreate.enabled(context)
      : quickCreate.enabled !== false;
  }

  quickCreateLabel(field: ConfigurableCrudField): string {
    return this.resolveQuickCreate(field)?.label ?? 'Create new';
  }

  async quickCreateField(field: ConfigurableCrudField): Promise<void> {
    const quickCreate = this.resolveQuickCreate(field);
    if (!quickCreate || !this.canQuickCreate(field)) return;
    const { openQuickCreate } = await import('./configurable-crud-quick-create-host');
    const initialValues =
      typeof quickCreate.initialValues === 'function'
        ? quickCreate.initialValues({
            editing: Boolean(this.editingRecord()),
            values: this.formValues(),
          })
        : quickCreate.initialValues;
    const result = await openQuickCreate(this.dialog, {
      ...quickCreate,
      initialValues,
      requestApi: this.api,
      route: this.quickCreateRequestRoute,
    });
    const option = result?.option;
    if (!result || !option) return;

    this.quickCreatedOptions.update((current) => ({
      ...current,
      [field.key]: [
        option,
        ...(current[field.key] ?? []).filter((item) => String(item.value) !== String(option.value)),
      ],
    }));
    if (field.remoteLookup) this.selectedRemoteOptions.set(field.key, option);
    await this.afterQuickCreate(field, option, result);
    if (field.multiple) {
      const selected = this.formValues()[field.key];
      const values = Array.isArray(selected) ? selected : [];
      this.setFieldValue(field.key, [
        ...values.filter((value) => value !== option.value),
        option.value,
      ]);
    } else {
      this.setFieldValue(field.key, option.value);
    }
  }

  /**
   * Makes a known record selectable (with its label) in a remote lookup before the lookup pages
   * reach it, for example a create opened from another page with the related record preset.
   */
  protected presetRemoteOption(fieldKey: string, option: ConfigurableCrudOption): void {
    this.quickCreatedOptions.update((current) => ({
      ...current,
      [fieldKey]: [
        option,
        ...(current[fieldKey] ?? []).filter((item) => String(item.value) !== String(option.value)),
      ],
    }));
    this.selectedRemoteOptions.set(fieldKey, option);
  }

  /** Keeps options created through quick-create visible until the page reloads its lookups. */
  private withQuickCreatedOptions(
    field: ConfigurableCrudField,
    options: readonly ConfigurableCrudOption[],
  ): readonly ConfigurableCrudOption[] {
    const created = this.quickCreatedOptions()[field.key];
    if (!created?.length) return options;
    const known = new Set(options.map((option) => String(option.value)));
    const missing = created.filter((option) => !known.has(String(option.value)));
    return missing.length ? [...missing, ...options] : options;
  }

  protected afterQuickCreate(
    _field: ConfigurableCrudField,
    _option: ConfigurableCrudOption,
    _result: ConfigurableCrudQuickCreateResult,
  ): void | Promise<void> {}

  addressCopyActions(): readonly ConfigurableCrudCopyAction[] {
    return this.config.addressCopyActions ?? [];
  }

  isCopyActionEnabled(action: ConfigurableCrudCopyAction): boolean {
    return this.enabledCopyActions().has(action.key);
  }

  isFieldDisabled(field: ConfigurableCrudField): boolean {
    if (
      field.disabledWhen?.({
        editing: Boolean(this.editingRecord()),
        values: this.formValues(),
      })
    ) {
      return true;
    }
    return this.addressCopyActions().some(
      (action) =>
        this.isCopyActionEnabled(action) &&
        action.fields.some((fieldName) => `${action.toPrefix}${fieldName}` === field.key),
    );
  }

  isFieldVisible(field: ConfigurableCrudField): boolean {
    if (field.hidden) return false;
    return !field.hiddenWhen?.({
      editing: Boolean(this.editingRecord()),
      values: this.formValues(),
    });
  }

  isFieldRequired(field: ConfigurableCrudField): boolean {
    if (field.requiredWhen) {
      return field.requiredWhen({
        editing: Boolean(this.editingRecord()),
        values: this.formValues(),
      });
    }
    return Boolean(field.required);
  }

  /** Optional single FK selects offer an empty choice so a picked record can be removed. */
  isFieldClearable(field: ConfigurableCrudField): boolean {
    return (
      field.type === 'search-select' &&
      !field.multiple &&
      !this.isFieldRequired(field) &&
      !this.isFieldDisabled(field)
    );
  }

  isAddressSectionCompact(section: ConfigurableCrudAddressSectionView): boolean {
    return section.copyActions.some((action) => this.isCopyActionEnabled(action));
  }

  addressSectionSummary(section: ConfigurableCrudAddressSectionView): string {
    const enabledAction = section.copyActions.find((action) => this.isCopyActionEnabled(action));
    if (enabledAction) return enabledAction.summaryLabel ?? 'Same as main address';

    const values = this.formValues();
    const summaryParts = section.fields
      .filter((field) => !field.postalLookup && field.type !== 'search-select')
      .map((field) => String(values[field.key] ?? '').trim())
      .filter(Boolean);
    return summaryParts.slice(0, 4).join(', ') || '-';
  }

  editAddressSection(section: ConfigurableCrudAddressSectionView): void {
    const next = new Set(this.enabledCopyActions());
    for (const action of section.copyActions) {
      next.delete(action.key);
    }
    this.enabledCopyActions.set(next);
  }

  toggleCopyAction(action: ConfigurableCrudCopyAction, checked: boolean): void {
    const next = new Set(this.enabledCopyActions());
    if (checked) {
      next.add(action.key);
      this.copyAddressValues(action);
    } else {
      next.delete(action.key);
    }
    this.enabledCopyActions.set(next);
  }

  statusOptions(): readonly ConfigurableCrudOption[] {
    return (
      this.config.statusOptions ?? [
        { value: this.config.activeValue, label: 'Active' },
        { value: this.config.inactiveValue, label: 'Inactive' },
      ]
    );
  }

  statusLabel(value: unknown): string {
    const option = this.statusOptions().find(
      (candidate) => String(candidate.value ?? '') === String(value ?? ''),
    );
    return option?.label ?? (this.isActiveStatus(value) ? 'Active' : 'Inactive');
  }

  statusLabelForColumn(row: T, column: ConfigurableCrudColumn): string {
    // A computed label (translation key) wins, for example a readable sync state.
    if (column.value) return this.columnComputedValue(row, column) ?? '-';
    const value = row[column.field ?? column.id];
    const options = column.options ?? this.statusOptions();
    const option = options.find(
      (candidate) => String(candidate.value ?? '') === String(value ?? ''),
    );
    if (option) return option.label;
    // Free-form job/health states (custom chip palette) show their own value.
    if (column.chipClass)
      return value === null || value === undefined || value === '' ? '-' : String(value);
    return this.statusLabel(value);
  }

  statusChipClass(row: T, column: ConfigurableCrudColumn): string {
    const value = row[column.field ?? column.id];
    const customClass = column.chipClass?.(value, row);
    if (customClass) return customClass;
    return this.isActiveStatus(value) ? 'chip-success' : 'chip-skipped';
  }

  imageUrl(row: T, column: ConfigurableCrudColumn): string | null {
    const value = row[column.field ?? column.id];
    return typeof value === 'string' && value.trim() ? value : null;
  }

  hasCustomStatusChipClass(column: ConfigurableCrudColumn): boolean {
    return typeof column.chipClass === 'function';
  }

  isActiveStatus(value: unknown): boolean {
    const activeValues = this.config.activeStatusValues ?? [this.config.activeValue];
    return activeValues.some((activeValue) => String(value ?? '') === String(activeValue));
  }

  booleanLabel(value: unknown): string {
    return this.isTruthyValue(value) ? 'Yes' : 'No';
  }

  isTruthyValue(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    return ['1', 'true', 'yes', 'y', 'active', 'enabled', 'default'].includes(normalized);
  }

  recordUUID(row: T): string {
    return String(row[this.config.uuidField] ?? '');
  }

  private columnOptionLabel(row: T, column: ConfigurableCrudColumn): string | undefined {
    const value = row[column.field ?? column.id];
    const option = column.options?.find((item) => String(item.value ?? '') === String(value ?? ''));
    return option ? this.t(option.label) : undefined;
  }

  columnMain(row: T, column: ConfigurableCrudColumn): string {
    const computed = this.columnComputedValue(row, column);
    if (computed !== undefined) return computed;
    const label = this.columnOptionLabel(row, column);
    if (label !== undefined) return label;
    if (column.lookupKey && column.uuidField) {
      const lookup = this.lookupLabel(column.lookupKey, row[column.uuidField]);
      if (lookup) return lookup;
    }
    const field = column.field ?? column.id;
    const value = this.displayValue(row[field]);
    return column.translateValue && value !== '-' ? this.transloco.translate(value) : value;
  }

  columnUUID(row: T, column: ConfigurableCrudColumn): string {
    const detail = column.detail?.(row, (key) => this.transloco.translate(key))?.trim();
    if (detail) return detail;
    if (column.uuidField) return this.displayValue(row[column.uuidField]);
    return column.kind === 'identity' ? this.recordUUID(row) : '';
  }

  columnText(row: T, column: ConfigurableCrudColumn): string {
    const computed = this.columnComputedValue(row, column);
    if (computed !== undefined) return computed;
    const label = this.columnOptionLabel(row, column);
    if (label !== undefined) return label;
    const field = column.field ?? column.id;
    if (column.lookupKey) {
      return this.lookupLabel(column.lookupKey, row[field]) || this.displayValue(row[field]);
    }
    if (column.kind === 'boolean') return this.booleanLabel(row[field]);
    if (column.kind === 'date-only')
      return formatDateOnly(row[field], this.dateTime.locale()) || column.emptyValue || '-';
    if (column.kind === 'date')
      return this.dateTime.formatDate(this.dateValue(row[field])) || column.emptyValue || '-';
    if (column.kind === 'datetime' || this.isDateTimeColumn(column, row[field])) {
      return this.dateTime.formatDateTime(this.dateValue(row[field])) || column.emptyValue || '-';
    }
    if (column.kind === 'currency') return this.formatCurrencyColumn(row, column, row[field]);
    if (column.kind === 'number') return this.formatNumberColumn(column, row[field]);
    if (column.translateValue) {
      const value = this.displayValue(row[field]);
      return value === '-' ? value : this.transloco.translate(value);
    }
    return this.displayValue(row[field]);
  }

  private columnComputedValue(row: T, column: ConfigurableCrudColumn): string | undefined {
    if (!column.value) return undefined;
    return (
      column
        .value(row, (key) => this.transloco.translate(key), this.appliedFilters().extra)
        ?.trim() || '-'
    );
  }

  /** True when the secondary line holds a record UUID (not a readable `detail`). */
  columnHasUUIDLine(row: T, column: ConfigurableCrudColumn): boolean {
    const detail = column.detail?.(row, (key) => this.transloco.translate(key))?.trim();
    return !detail && isRecordUUID(this.columnUUID(row, column));
  }

  /** Secondary line text: readable detail as is, UUIDs shortened to their first characters. */
  columnUUIDLabel(row: T, column: ConfigurableCrudColumn): string {
    const value = this.columnUUID(row, column);
    return this.columnHasUUIDLine(row, column) ? shortRecordUUID(value) : value;
  }

  copyColumnUUID(row: T, column: ConfigurableCrudColumn): Promise<void> {
    return this.copyText(this.columnUUID(row, column));
  }

  isColumnLocked(column: ConfigurableCrudColumn): boolean {
    return this.columns()[0]?.id === column.id;
  }

  isColumnVisible(column: ConfigurableCrudColumn): boolean {
    return (
      this.isColumnLocked(column) ||
      isCrudColumnVisible(this.viewPreferences(), column.id, column.optional === true)
    );
  }

  setColumnVisible(column: ConfigurableCrudColumn, visible: boolean): void {
    if (this.isColumnLocked(column)) return;
    this.saveViewPreferences(
      setCrudColumnVisible(this.viewPreferences(), column.id, column.optional === true, visible),
    );
  }

  /** Column state shown in the table view menu, including staged (not yet applied) choices. */
  isColumnChecked(column: ConfigurableCrudColumn): boolean {
    return (
      this.isColumnLocked(column) ||
      isCrudColumnVisible(
        this.columnDraft() ?? this.viewPreferences(),
        column.id,
        column.optional === true,
      )
    );
  }

  toggleColumnDraft(column: ConfigurableCrudColumn): void {
    if (this.isColumnLocked(column)) return;
    this.columnDraft.set(
      setCrudColumnVisible(
        this.columnDraft() ?? this.viewPreferences(),
        column.id,
        column.optional === true,
        !this.isColumnChecked(column),
      ),
    );
  }

  /** Table view menu closed: apply staged column choices and clear the column search. */
  applyColumnDraft(): void {
    this.columnSearch.set('');
    const draft = this.columnDraft();
    if (!draft) return;
    this.columnDraft.set(null);
    this.saveViewPreferences({
      ...this.viewPreferences(),
      hidden: draft.hidden,
      shown: draft.shown,
    });
  }

  setDensity(density: CrudDensity): void {
    this.saveViewPreferences({ ...this.viewPreferences(), density });
  }

  resetView(): void {
    this.columnDraft.set(null);
    this.saveViewPreferences(DEFAULT_CRUD_VIEW);
  }

  private saveViewPreferences(preferences: CrudViewPreferences): void {
    this.viewPreferences.set(preferences);
    writeCrudViewPreferences(this.viewStorageKey, preferences);
  }

  private readonly revealedSecrets = signal<ReadonlySet<string>>(new Set());
  private readonly secretTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Values fetched by `secretLoader`, kept only while revealed. */
  private readonly loadedSecrets = signal<ReadonlyMap<string, string>>(new Map());
  readonly loadingSecrets = signal<ReadonlySet<string>>(new Set());

  private secretKey(row: T, column: ConfigurableCrudColumn): string {
    return `${this.recordUUID(row)}:${column.id}`;
  }

  hasSecretValue(row: T, column: ConfigurableCrudColumn): boolean {
    if (column.secretLoader) return column.secretAvailable?.(row) ?? true;
    return this.columnCopyValue(row, column) !== '';
  }

  isSecretRevealed(row: T, column: ConfigurableCrudColumn): boolean {
    return this.revealedSecrets().has(this.secretKey(row, column));
  }

  isSecretLoading(row: T, column: ConfigurableCrudColumn): boolean {
    return this.loadingSecrets().has(this.secretKey(row, column));
  }

  secretText(row: T, column: ConfigurableCrudColumn): string {
    if (!column.secretLoader) return this.columnText(row, column);
    return this.loadedSecrets().get(this.secretKey(row, column)) ?? '';
  }

  /** Loads a `secretLoader` value; null (with an error toast) when it cannot be read. */
  private async loadSecret(row: T, column: ConfigurableCrudColumn): Promise<string | null> {
    const key = this.secretKey(row, column);
    const cached = this.loadedSecrets().get(key);
    if (cached !== undefined) return cached;
    this.loadingSecrets.update((current) => new Set(current).add(key));
    try {
      return await column.secretLoader!(row);
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
      return null;
    } finally {
      this.loadingSecrets.update((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  private forgetSecret(key: string): void {
    if (!this.loadedSecrets().has(key)) return;
    this.loadedSecrets.update((current) => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  }

  async toggleSecret(row: T, column: ConfigurableCrudColumn): Promise<void> {
    const key = this.secretKey(row, column);
    clearTimeout(this.secretTimers.get(key));
    this.secretTimers.delete(key);
    const reveal = !this.revealedSecrets().has(key);
    if (reveal && column.secretLoader) {
      const value = await this.loadSecret(row, column);
      if (value === null) return;
      this.loadedSecrets.update((current) => new Map(current).set(key, value));
    }
    this.setSecretRevealed(key, reveal);
    if (!reveal) return;
    this.secretTimers.set(
      key,
      setTimeout(() => {
        this.secretTimers.delete(key);
        this.setSecretRevealed(key, false);
      }, SECRET_REVEAL_MS),
    );
  }

  private setSecretRevealed(key: string, revealed: boolean): void {
    if (!revealed) this.forgetSecret(key);
    this.revealedSecrets.update((current) => {
      const next = new Set(current);
      if (revealed) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  columnWidthClass(column: ConfigurableCrudColumn): string {
    return `crud-cell-w-${column.width ?? 'lg'}`;
  }

  canDialColumn(row: T, column: ConfigurableCrudColumn): boolean {
    return this.phoneDialer.canDial(row[(column.field ?? column.id) as keyof T]);
  }

  dialColumn(row: T, column: ConfigurableCrudColumn): void {
    this.phoneDialer.dial(row[(column.field ?? column.id) as keyof T]);
  }

  canCopyColumn(row: T, column: ConfigurableCrudColumn): boolean {
    if (column.secretLoader) return column.copyable === true && this.hasSecretValue(row, column);
    return column.copyable === true && this.columnCopyValue(row, column) !== '';
  }

  async copyColumnValue(row: T, column: ConfigurableCrudColumn): Promise<void> {
    if (!column.secretLoader) return this.copyText(this.columnCopyValue(row, column));
    // Copy without revealing: the loaded value is not kept unless the secret is shown.
    const value = await this.loadSecret(row, column);
    if (value !== null) await this.copyText(value);
  }

  /** Drops a loaded `secretLoader` value (for example after the secret was regenerated). */
  protected resetSecret(row: T, columnId: string): void {
    const key = `${this.recordUUID(row)}:${columnId}`;
    clearTimeout(this.secretTimers.get(key));
    this.secretTimers.delete(key);
    this.setSecretRevealed(key, false);
  }

  protected async copyText(value: string): Promise<void> {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      this.snack.success(this.t('Data copied.'));
    } catch {
      this.snack.error(this.t('Failed to copy data.'));
    }
  }

  protected lookupOptions(_key: string): readonly ConfigurableCrudOption[] {
    return [];
  }

  protected lookupLabel(key: string, value: unknown): string {
    const option = this.lookupOptions(key).find(
      (item) => String(item.value ?? '') === String(value ?? ''),
    );
    return option?.label ?? '';
  }

  protected augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return this.config.payload?.(payload, Boolean(this.editingRecord())) ?? payload;
  }

  protected onFieldValueChanged(_key: string, _value: unknown): void {}

  /**
   * Last chance to show an impact preview/confirmation for the validated flat form payload;
   * returning false keeps the dialog open without saving.
   */
  /** Pages with context-sensitive writes can fence preview and response handling. */
  protected captureSaveContext(): () => boolean {
    return () => !this.destroyRef.destroyed;
  }

  protected confirmBeforeSave(_payload: ConfigurableCrudRecord): Promise<boolean> {
    return Promise.resolve(true);
  }

  /** Full URL of the delete request of one row. */
  protected deleteUrlFor(row: T): string {
    if (typeof this.config.deleteEndpoint === 'function') {
      return this.config.deleteEndpoint(row);
    }
    return `${this.deleteEndpointFor(row)}/${this.recordUUID(row)}`;
  }

  /** Hook after a row was deleted. */
  protected afterDelete(_row: T): void {}

  /** Hook after a declarative row action request succeeded. */
  protected afterRowActionRequest(_row: T): void {}

  protected deleteEndpointFor(row: T): string {
    const endpoint = this.config.deleteEndpoint;
    return typeof endpoint === 'function' ? endpoint(row) : (endpoint ?? this.config.endpoint);
  }

  protected listEndpoint(): string {
    return this.config.listUrl ?? this.config.endpoint;
  }

  protected createEndpoint(): string {
    return this.config.createEndpoint ?? this.config.endpoint;
  }

  protected updateEndpoint(): string {
    return typeof this.config.updateEndpoint === 'string'
      ? this.config.updateEndpoint
      : this.config.endpoint;
  }

  protected updateEndpointFor(row: T): string {
    const endpoint = this.config.updateEndpoint;
    return typeof endpoint === 'function' ? endpoint(row) : this.updateEndpoint();
  }

  /** Full URL of the update request of one row. */
  protected updateUrlFor(row: T): string {
    return crudUpdateUrl(
      this.config.updateEndpoint,
      row,
      () => this.updateEndpointFor(row),
      () => this.recordUUID(row),
    );
  }

  protected bulkDeleteEndpoint(): string {
    return this.config.bulkDeleteEndpoint ?? `${this.config.endpoint}/bulk`;
  }

  protected patchFormValues(values: ConfigurableCrudRecord): void {
    this.formValues.update((current) => ({ ...current, ...values }));
    for (const key of Object.keys(values)) {
      this.syncCopyActionsForSource(key);
    }
  }

  private defaultCopyActionKeys(): Set<string> {
    return new Set(
      this.addressCopyActions()
        .filter((action) => action.defaultEnabled)
        .map((action) => action.key),
    );
  }

  private inferredCopyActionKeys(): Set<string> {
    const next = new Set<string>();
    for (const action of this.addressCopyActions()) {
      if (this.copyActionTargetIsEmpty(action) || this.copyActionTargetMatchesSource(action)) {
        next.add(action.key);
      }
    }
    return next;
  }

  private copyAddressValues(action: ConfigurableCrudCopyAction): void {
    const current = this.formValues();
    const next: ConfigurableCrudRecord = {};
    for (const field of action.fields) {
      next[`${action.toPrefix}${field}`] = current[`${action.fromPrefix}${field}`] ?? '';
    }
    this.formValues.update((values) => ({ ...values, ...next }));
  }

  private copyEnabledAddressValues(): void {
    for (const action of this.addressCopyActions()) {
      if (this.isCopyActionEnabled(action)) this.copyAddressValues(action);
    }
  }

  private copyActionTargetIsEmpty(action: ConfigurableCrudCopyAction): boolean {
    const current = this.formValues();
    return action.fields.every(
      (field) => !String(current[`${action.toPrefix}${field}`] ?? '').trim(),
    );
  }

  private copyActionTargetMatchesSource(action: ConfigurableCrudCopyAction): boolean {
    const current = this.formValues();
    return action.fields.every((field) => {
      const source = String(current[`${action.fromPrefix}${field}`] ?? '').trim();
      const target = String(current[`${action.toPrefix}${field}`] ?? '').trim();
      return source === target;
    });
  }

  private syncCopyActionsForSource(changedKey: string): void {
    for (const action of this.addressCopyActions()) {
      if (!this.isCopyActionEnabled(action)) continue;
      const shouldCopy = action.fields.some(
        (field) => `${action.fromPrefix}${field}` === changedKey,
      );
      if (shouldCopy) this.copyAddressValues(action);
    }
  }

  private clearCopyActionsForTarget(changedKey: string): void {
    const selected = this.enabledCopyActions();
    if (!selected.size) return;

    const next = new Set(selected);
    for (const action of this.addressCopyActions()) {
      if (!next.has(action.key)) continue;
      const isTarget = action.fields.some((field) => `${action.toPrefix}${field}` === changedKey);
      if (isTarget) next.delete(action.key);
    }
    if (next.size !== selected.size) this.enabledCopyActions.set(next);
  }

  private listRequestGeneration = 0;

  protected async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<T[]> {
    if (this.config.formOnly) return [];
    const generation = ++this.listRequestGeneration;
    const context = this.parameters.contextKey();
    const assertCurrent = () => {
      if (
        abortSignal?.aborted ||
        this.destroyRef.destroyed ||
        generation !== this.listRequestGeneration ||
        context !== this.parameters.contextKey()
      ) {
        throw new DOMException('List request no longer current', 'AbortError');
      }
    };
    assertCurrent();
    const params = new URLSearchParams();
    const limit = this.serverSidePagination()
      ? (filters as ConfigurableCrudListParams).limit
      : this.listLimit;
    const offset = this.serverSidePagination() ? (filters as ConfigurableCrudListParams).offset : 0;
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    const ordering = filters as ConfigurableCrudListParams;
    if (this.config.serverSideSorting && ordering.sortBy && ordering.sortDirection) {
      const sort = this.config.sortQuery?.(ordering.sortBy, ordering.sortDirection) ?? {
        sortBy: ordering.sortBy,
        sortDirection: ordering.sortDirection,
      };
      for (const [key, value] of Object.entries(sort)) params.set(key, value);
    }
    if (this.config.searchEnabled !== false && filters.search)
      params.set(this.config.searchParam ?? 'search', filters.search);
    if (this.statusFilterEnabled() && filters.status !== '')
      params.set('status', String(filters.status));
    for (const filter of this.listFilters()) {
      const value = filters.extra[filter.key];
      if (filter.match || value === null || value === undefined || value === '') continue;
      params.set(filter.paramKey ?? filter.key, String(value));
    }
    for (const [key, value] of Object.entries(
      typeof this.config.listQuery === 'function'
        ? await this.config.listQuery()
        : (this.config.listQuery ?? {}),
    ))
      params.set(key, value);

    assertCurrent();
    const response = await this.api.get(`${this.listEndpoint()}?${params.toString()}`);
    assertCurrent();
    const data = (response as { data?: unknown })?.data;
    const mapped = this.config.listResponse?.(data);
    if (mapped && Array.isArray(mapped.items)) {
      if (this.serverSidePagination()) {
        const total = Number(mapped.total ?? 0);
        this.serverTotal.set(Number.isFinite(total) ? total : 0);
      }
      return mapped.items as T[];
    }
    if (data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)) {
      if (this.serverSidePagination()) {
        const total = Number((data as { total?: unknown }).total ?? 0);
        this.serverTotal.set(Number.isFinite(total) ? total : 0);
      }
      return (data as { items: T[] }).items;
    }
    if (this.serverSidePagination()) this.serverTotal.set(0);
    return [];
  }

  private listResourceParams(): ConfigurableCrudFilters | ConfigurableCrudListParams {
    const filters = this.appliedFilters();
    if (!this.serverSidePagination()) return filters;
    const pageSize = this.pageSize();
    const pageIndex = this.pageIndex();
    return {
      ...filters,
      pageSize,
      pageIndex,
      limit: pageSize,
      offset: pageIndex * pageSize,
      ...(this.config.serverSideSorting
        ? {
            sortBy: this.columns().find((column) => column.id === this.sortActive())?.field,
            sortDirection: this.sortDirection(),
          }
        : {}),
    };
  }

  private normalizeRows(rows: T[] | undefined): T[] {
    return Array.isArray(rows) ? rows : [];
  }

  private filterRows(rows: T[]): T[] {
    if (this.config.serverSideFiltering) return rows;
    const filters = this.appliedFilters();
    const searchTerm = filters.search?.trim().toLowerCase();
    const statusFilter = filters.status;
    const extraFilters = filters.extra ?? {};
    const columns = this.columns();

    return rows.filter((row) => {
      if (
        this.statusFilterEnabled() &&
        statusFilter !== '' &&
        statusFilter !== null &&
        statusFilter !== undefined
      ) {
        if (!this.matchesStatusFilter(row, statusFilter)) return false;
      }

      for (const filter of this.listFilters()) {
        const filterVal = extraFilters[filter.key];
        if (filterVal !== null && filterVal !== undefined && filterVal !== '') {
          if (!this.matchesListFilter(row, filter, filterVal)) return false;
        }
      }

      if (searchTerm) {
        if (!this.matchesSearchFilter(row, searchTerm, columns)) return false;
      }

      return true;
    });
  }

  private matchesStatusFilter(row: T, statusFilter: string | number): boolean {
    const statusCol =
      this.columns().find((c) => c.kind === 'status') ??
      this.columns().find((c) => c.id === 'status');
    const statusField =
      statusCol?.field ??
      this.config.fields.find((f) => f.type === 'status' || f.key === 'status')?.source ??
      'status';
    const rowStatus = row[statusField] ?? row['status'];

    if (String(statusFilter) === 'active') {
      return this.isActiveStatus(rowStatus);
    }
    return String(rowStatus ?? '') === String(statusFilter);
  }

  private matchesListFilter(
    row: T,
    filter: ConfigurableCrudListFilter,
    filterVal: unknown,
  ): boolean {
    const target = String(filterVal ?? '').trim();
    if (!target) return true;
    if (filter.match) return filter.match(row, filterVal as string | number | boolean);

    const matchesValue = (actual: unknown): boolean => {
      if (actual === null || actual === undefined) return false;
      const str = String(actual).trim();
      if (!str) return false;
      if (str === target || str.toLowerCase() === target.toLowerCase()) return true;
      const cleanStr = str.replace(/-/g, '').toLowerCase();
      const cleanTarget = target.replace(/-/g, '').toLowerCase();
      return cleanStr === cleanTarget;
    };

    const filterKeys = [filter.key, filter.paramKey].filter((k): k is string => Boolean(k));

    for (const key of filterKeys) {
      if (matchesValue(row[key])) return true;
    }

    const mappedField = this.config.fields.find(
      (f) => filterKeys.includes(f.key) || (f.payloadKey && filterKeys.includes(f.payloadKey)),
    );
    if (mappedField?.source && matchesValue(row[mappedField.source])) return true;

    const matchedCol = this.columns().find(
      (c) =>
        (c.uuidField && filterKeys.includes(c.uuidField)) ||
        (c.field && filterKeys.includes(c.field)) ||
        (c.id && filterKeys.includes(c.id)) ||
        (c.lookupKey && filterKeys.includes(c.lookupKey)) ||
        (mappedField?.source && c.uuidField === mappedField.source),
    );
    if (matchedCol?.uuidField && matchesValue(row[matchedCol.uuidField])) return true;
    if (matchedCol?.field && matchesValue(row[matchedCol.field])) return true;

    return false;
  }

  private matchesSearchFilter(
    row: T,
    term: string,
    columns: readonly ConfigurableCrudColumn[],
  ): boolean {
    for (const column of columns) {
      const copyVal = this.columnCopyValue(row, column).toLowerCase();
      if (copyVal && copyVal.includes(term)) return true;

      const text = this.columnText(row, column).toLowerCase();
      if (text && text.includes(term)) return true;

      const detail = column.detail?.(row, (key) => this.transloco.translate(key))?.toLowerCase();
      if (detail && detail.includes(term)) return true;

      const field = column.field ?? column.id;
      if (column.lookupKey) {
        const lookup = this.lookupLabel(column.lookupKey, row[field])?.toLowerCase();
        if (lookup && lookup.includes(term)) return true;
      }

      const raw = row[field];
      if (typeof raw === 'string' && raw.toLowerCase().includes(term)) return true;
      if (typeof raw === 'number' && String(raw).includes(term)) return true;
    }

    for (const field of this.config.fields) {
      const val = row[field.source ?? field.key];
      if (typeof val === 'string' && val.toLowerCase().includes(term)) return true;
      if (typeof val === 'number' && String(val).includes(term)) return true;
    }

    return false;
  }

  private sortRows(rows: T[]): T[] {
    const active = this.sortActive();
    const direction = this.sortDirection();
    if (!active || !direction) return rows;

    const column = this.columns().find((item) => item.id === active);
    return [...rows].sort((left, right) => {
      const leftValue = this.sortValue(left, column);
      const rightValue = this.sortValue(right, column);
      const result = leftValue.localeCompare(rightValue, undefined, { numeric: true });
      return direction === 'asc' ? result : -result;
    });
  }

  private sortValue(row: T, column?: ConfigurableCrudColumn): string {
    if (!column) return '';
    const label = this.columnOptionLabel(row, column);
    if (label !== undefined) return label.toLowerCase();
    if (column.kind === 'related') return this.columnMain(row, column).toLowerCase();
    const field = column.field ?? column.id;
    if (column.kind === 'boolean') return this.isTruthyValue(row[field]) ? '1' : '0';
    if (column.kind === 'currency' || column.kind === 'number') {
      const numeric = Number(row[field]);
      return Number.isFinite(numeric) ? String(numeric).padStart(16, '0') : '';
    }
    if (
      column.kind === 'date' ||
      column.kind === 'date-only' ||
      column.kind === 'datetime' ||
      this.isDateTimeColumn(column, row[field])
    ) {
      return String(this.dateTime.toEpoch(this.dateValue(row[field]))).padStart(16, '0');
    }
    return this.displayValue(row[field]).toLowerCase();
  }

  private columnCopyValue(row: T, column: ConfigurableCrudColumn): string {
    const value =
      column.kind === 'identity' || column.kind === 'related'
        ? this.columnMain(row, column)
        : this.columnText(row, column);
    return value === '-' ? '' : value.trim();
  }

  private dateValue(value: unknown): Date | string | number | null | undefined {
    if (
      value === null ||
      value === undefined ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      value instanceof Date
    ) {
      return value;
    }
    return String(value);
  }

  private isDateTimeColumn(column: ConfigurableCrudColumn, value: unknown): boolean {
    if (value === null || value === undefined || value === '') return false;
    const name = `${column.id} ${column.field ?? ''}`.toLowerCase();
    const looksLikeDateField =
      name.includes('date') ||
      name.endsWith(' at') ||
      name.endsWith('at') ||
      name.includes('createdat') ||
      name.includes('updatedat');
    if (!looksLikeDateField || typeof value !== 'string') return false;
    return !Number.isNaN(new Date(value).getTime());
  }

  private displayValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return '-';
    return String(value);
  }

  private formatCurrencyColumn(row: T, column: ConfigurableCrudColumn, value: unknown): string {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '-';
    const candidate = column.currencyField ? row[column.currencyField] : column.currencyCode;
    const currency = String(candidate ?? column.currencyCode ?? this.defaultCurrency())
      .trim()
      .toUpperCase();
    const currencyCode = /^[A-Z]{3}$/.test(currency) ? currency : this.defaultCurrency();
    try {
      return new Intl.NumberFormat(this.appI18n.language(), {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: column.minimumFractionDigits ?? 2,
        maximumFractionDigits: column.maximumFractionDigits ?? 2,
      }).format(amount);
    } catch {
      return `${currencyCode} ${amount.toFixed(column.maximumFractionDigits ?? 2)}`;
    }
  }

  private formatNumberColumn(column: ConfigurableCrudColumn, value: unknown): string {
    if (value === null || value === undefined || value === '') return '-';
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '-';
    try {
      return new Intl.NumberFormat(this.appI18n.language(), {
        minimumFractionDigits: column.minimumFractionDigits ?? 0,
        maximumFractionDigits: column.maximumFractionDigits ?? 6,
      }).format(amount);
    } catch {
      return String(amount);
    }
  }

  private openDialog(): void {
    const dialog = this.formDialog();
    if (!dialog) return;

    this.isFormDialogOpen.set(true);
    this.dialogBinding = openCrudTemplateDialog(this.dialog, dialog, 'crud-form-dialog', {
      onEscape: () => this.closeDialog(),
    });
    bindDialogClosed(
      this.dialogBinding.ref,
      () => {
        this.isFormDialogOpen.set(false);
        this.dialogBinding?.stop();
        this.dialogBinding = null;
      },
      this.destroyRef,
    );
  }

  private resolveInitialValues(): ConfigurableCrudRecord {
    return this.config.initialValuesFactory
      ? this.config.initialValuesFactory()
      : this.config.initialValues;
  }

  private emptyFormValues(): ConfigurableCrudRecord {
    const values = { ...this.resolveInitialValues(), ...this.quickCreateSession?.initialValues };
    for (const key of this.config.defaultCurrencyFields ?? []) values[key] = this.defaultCurrency();
    for (const field of this.config.fields) {
      if (field.type === 'list') values[field.key] = parseListValue(values[field.key]);
    }
    return values;
  }

  protected formValuesFromRecord(row: T): ConfigurableCrudRecord {
    // Static defaults only: create-time generated values never fill an existing record.
    const initial = this.config.initialValues;
    const next: ConfigurableCrudRecord = {};
    for (const field of this.config.fields) {
      let value = row[field.source ?? field.key] ?? initial[field.key] ?? '';
      if (this.config.defaultCurrencyFields?.includes(field.key) && !String(value).trim()) {
        value = this.defaultCurrency();
      }
      const formatted =
        field.type === 'list'
          ? parseListValue(value)
          : field.format === 'json'
            ? this.formatJsonValue(value)
            : value;
      next[field.key] = field.fromRecord ? field.fromRecord(formatted, row) : formatted;
    }
    return next;
  }

  /**
   * Takes the current revision of the record open for edit after a related change (see
   * `editRevisionField`). Never retries a save and never overwrites a field the server changed:
   * when any other form field differs, the stale revision stays and the save reports the conflict.
   */
  protected async refreshEditingRevision(parentUUID: string): Promise<void> {
    const key = this.config.editRevisionField;
    const field = key ? this.config.fields.find((item) => item.key === key) : undefined;
    const open = this.editingRecord();
    if (!key || !field || !open || this.recordUUID(open) !== parentUUID) return;
    let fresh: ConfigurableCrudRecord | null;
    try {
      fresh = quickCreateResponseRecord(
        await this.api.get<unknown>(`${this.config.endpoint}/${parentUUID}`, { silent: true }),
      );
    } catch {
      return;
    }
    // Overlapping reloads: compare with the record open now, and never step back to an older one.
    const current = this.editingRecord();
    if (!fresh || !current || this.recordUUID(current) !== parentUUID) return;
    const source = field.source ?? field.key;
    if (!newerRevision(current[source], fresh[source])) return;
    const changedElsewhere = this.config.fields.some((item) => {
      if (item.key === key) return false;
      const name = item.source ?? item.key;
      return Object.hasOwn(fresh, name) && !sameRecordValue(current[name], fresh[name]);
    });
    if (changedElsewhere) return;
    this.editingRecord.set({ ...current, ...fresh } as T);
    this.formValues.update((values) => ({ ...values, [key]: fresh[source] }));
  }

  protected reflectSavedRecord(current: T, payload: ConfigurableCrudRecord): void {
    const uuid = this.recordUUID(current);
    const values: ConfigurableCrudRecord = {};
    for (const field of this.config.fields) {
      const payloadKey = field.payloadKey ?? field.key;
      const source = field.source ?? field.key;
      // Form-only controls (for example a separate time input) may be consumed by
      // payload augmentation. They must not erase the persisted source value.
      if (Object.hasOwn(payload, payloadKey)) values[source] = payload[payloadKey] ?? null;
    }
    this.itemsResource.update((rows) =>
      rows.map((row) => (this.recordUUID(row) === uuid ? ({ ...row, ...values } as T) : row)),
    );
  }

  private buildPayload(): ConfigurableCrudRecord {
    const values = this.formValues();
    const payload: ConfigurableCrudRecord = {};
    for (const field of this.config.fields) {
      const key = field.payloadKey ?? field.key;
      let value = values[field.key];
      if (field.type === 'list') value = listPayload(value, field.listItem);
      else if (field.format === 'json') value = this.parseJsonValue(value);
      if (field.type === 'date') {
        const normalizedDate = this.normalizeDateForPayload(value);
        if (normalizedDate !== undefined) value = normalizedDate;
      }
      if (field.type === 'currency') {
        const normalizedCurrency = this.normalizeCurrencyForPayload(
          value,
          this.currencyForField(field),
        );
        if (normalizedCurrency !== undefined) value = normalizedCurrency;
      }
      if (typeof value === 'string' && field.type !== 'password' && field.type !== 'secret-content')
        value = value.trim();
      if (value === '') value = null;
      payload[key] = value;
    }
    return payload;
  }

  private normalizeCurrencyForPayload(value: unknown, currency: string): number | undefined {
    if (value === null || value === undefined || value === '') return undefined;
    return parseCurrencyAmount(value, this.currencyLocale(currency)) ?? undefined;
  }

  private currencyLocale(currency: string): string {
    return (
      ({ BRL: 'pt-BR', EUR: 'de-DE', GBP: 'en-GB', USD: 'en-US' } as Record<string, string>)[
        currency
      ] ?? this.dateTime.locale()
    );
  }

  private formatJsonValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return '';
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return trimmed;
      }
    }
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }

  private parseJsonValue(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }

  /**
   * Collects every invalid visible field (malformed JSON, invalid date, missing required value)
   * and reports them together. Overrides add page rules with `rejectField(...)`.
   */
  protected validatePayload(payload: ConfigurableCrudRecord): boolean {
    const errors = new Map<string, FieldError>();
    for (const field of this.config.fields) {
      if (!this.isFieldVisible(field)) continue;
      if (field.type === 'list') {
        const draftError = this.listDraftErrors().get(field.key);
        if (draftError) {
          errors.set(field.key, draftError);
          continue;
        }
        if (
          parseListValue(payload[field.payloadKey ?? field.key]).some(
            (item) => !validListItem(item, field.listItem),
          )
        ) {
          errors.set(
            field.key,
            customFieldError('form.list.invalid.' + (field.listItem ?? 'text')),
          );
          continue;
        }
      }
      if (field.format === 'json') {
        const raw = this.formValues()[field.key];
        if (typeof raw === 'string' && raw.trim()) {
          try {
            JSON.parse(raw);
          } catch {
            errors.set(field.key, fieldError('invalidJson'));
            continue;
          }
        }
      }
      const value = payload[field.payloadKey ?? field.key];
      if (field.type === 'date' && value !== null && value !== '' && value !== undefined) {
        const normalizedDate = this.normalizeDateForPayload(value);
        if (normalizedDate === undefined) {
          errors.set(field.key, fieldError('invalidDate'));
          continue;
        }
        if (field.maxTodayDays !== undefined && normalizedDate) {
          const maxDate = this.fieldMaxDate(field);
          const maxDateOnly = maxDate
            ? [
                maxDate.getFullYear(),
                String(maxDate.getMonth() + 1).padStart(2, '0'),
                String(maxDate.getDate()).padStart(2, '0'),
              ].join('-')
            : '';
          if (maxDateOnly && normalizedDate > maxDateOnly) {
            errors.set(
              field.key,
              customFieldError('form.validation.maxDate', { days: field.maxTodayDays }),
            );
            continue;
          }
        }
      }
      if (this.isFieldRequired(field) && isBlankFieldValue(value)) {
        errors.set(field.key, fieldError('required'));
        continue;
      }
      if (field.positive && !isBlankFieldValue(value) && !(Number(value) > 0)) {
        errors.set(field.key, fieldError('positive'));
      }
      if (
        typeof value === 'string' &&
        field.minLength !== undefined &&
        value.trim().length < field.minLength
      ) {
        errors.set(
          field.key,
          customFieldError('form.validation.minLength', { count: field.minLength }),
        );
      } else if (
        typeof value === 'string' &&
        field.maxLength !== undefined &&
        value.length > field.maxLength
      ) {
        errors.set(
          field.key,
          customFieldError('form.validation.maxLength', { count: field.maxLength }),
        );
      }
    }
    if (!errors.size) return true;
    this.reportFieldErrors(errors);
    return false;
  }

  /**
   * A partial date must not replace the current form value while the user is typing,
   * because MatDatepickerInput only accepts Date values. Before saving, validate and
   * commit any remaining locale-formatted drafts into the canonical date-only value.
   */
  private commitDateDrafts(): boolean {
    if (this.dateDrafts.size === 0) return true;

    const committed: ConfigurableCrudRecord = {};
    const invalid = new Map<string, FieldError>();
    for (const [key, draft] of this.dateDrafts) {
      const normalized = this.normalizeDateForPayload(draft);
      if (!normalized) invalid.set(key, fieldError('invalidDate'));
      else committed[key] = normalized;
    }
    if (invalid.size) {
      this.reportFieldErrors(invalid);
      return false;
    }

    this.formValues.update((values) => ({ ...values, ...committed }));
    this.dateDrafts.clear();
    return true;
  }

  private normalizeDateForPayload(value: unknown): string | null | undefined {
    if (value === null || value === undefined || value === '') return null;
    return toDateOnly(value, this.appI18n.language()) ?? undefined;
  }

  private formatDateForInput(value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return '';
      return formatDateInput(value, this.appI18n.language());
    }
    if (typeof value !== 'string') return String(value);

    const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
    if (!iso) return value;
    const normalized = toDateOnly(value, this.appI18n.language());
    if (!normalized) return value;
    return formatDateInput(new Date(`${normalized}T00:00:00`), this.appI18n.language());
  }

  protected async confirmAction(
    title: string,
    message: string,
    confirmLabel = 'Confirm',
  ): Promise<boolean> {
    const ref = this.dialog.open(SlowConfirmDialogComponent, {
      width: '420px',
      panelClass: 'slow-confirm-dialog',
      disableClose: true,
      data: {
        title: this.t(title),
        message: this.t(message),
        confirmLabel: this.t(confirmLabel),
      },
    });
    return Boolean(await firstValueFrom(ref.afterClosed()));
  }

  private async confirm(title: string, message: string): Promise<boolean> {
    return this.confirmAction(title, message, 'Delete');
  }

  protected errorMessage(error: unknown): string {
    const message = apiErrorMessage(error);
    if (
      error instanceof Error &&
      error.name === 'Error' &&
      message.key !== OPERATION_FAILED_MESSAGE &&
      !this.hasActiveTranslationKey(message.key)
    ) {
      return OPERATION_FAILED_MESSAGE;
    }
    if (!message.params) return message.key;
    return this.t(
      message.key,
      Object.fromEntries(
        Object.entries(message.params).map(([key, value]) => [
          key,
          value.startsWith('i18n:') ? this.t(value.slice(5)) : value,
        ]),
      ),
    );
  }

  protected t(key: string, params?: Record<string, string | number>): string {
    return this.transloco.translate(key, params);
  }

  private hasActiveTranslationKey(key: string): boolean {
    const translations = this.transloco.getTranslation(this.transloco.getActiveLang()) as unknown;
    if (!translations || typeof translations !== 'object') return false;
    const record = translations as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(record, key)) return true;
    return (
      key.split('.').reduce<unknown>((value, segment) => {
        if (!value || typeof value !== 'object') return undefined;
        return (value as Record<string, unknown>)[segment];
      }, record) !== undefined
    );
  }
}

const RELATED_FIELD_SEPARATOR = '::';

/** Default child payload: every related field under its payload key. */
export function relatedPayload(
  values: ConfigurableCrudRecord,
  fields: readonly ConfigurableCrudField[],
): ConfigurableCrudRecord {
  const payload: ConfigurableCrudRecord = {};
  for (const field of fields) {
    const key = field.payloadKey ?? field.key;
    payload[key] = values[key] ?? values[field.key] ?? null;
  }
  return payload;
}

function labelClassList(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : value.split(/\s+/)).filter(Boolean);
}

function extractCrudItems(response: unknown): ConfigurableCrudRecord[] {
  const data = (response as { data?: unknown })?.data;
  if (data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)) {
    return (data as { items: ConfigurableCrudRecord[] }).items;
  }
  return [];
}

function optionText(value: unknown): string | null {
  if (value === null || value === undefined || typeof value === 'object') return null;
  const normalized = String(value).trim();
  return normalized || null;
}

/** Equality of two record values as the API returns them (numbers may arrive as strings). */
function sameRecordValue(left: unknown, right: unknown): boolean {
  const text = (value: unknown) =>
    value === null || value === undefined
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  return text(left) === text(right);
}

/** A numeric revision only moves forward; an opaque one counts as newer when it differs. */
function newerRevision(current: unknown, fresh: unknown): boolean {
  if (fresh === null || fresh === undefined || sameRecordValue(current, fresh)) return false;
  const [from, to] = [Number(current), Number(fresh)];
  return Number.isFinite(from) && Number.isFinite(to) && String(current ?? '').trim() !== ''
    ? to > from
    : true;
}

/** Create responses carry the record under different envelopes; return the first object found. */
function quickCreateResponseRecord(response: unknown): ConfigurableCrudRecord | null {
  const value = response as { data?: unknown; item?: unknown; record?: unknown } | null | undefined;
  const data = value?.data as
    { item?: unknown; record?: unknown; data?: unknown; items?: unknown } | undefined;
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  const candidates = [data?.item, data?.record, data?.data, items[0], value?.data, value?.item];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      return candidate as ConfigurableCrudRecord;
    }
  }
  return null;
}
