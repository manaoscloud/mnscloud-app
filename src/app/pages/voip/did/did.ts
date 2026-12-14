import { Component, inject, signal } from '@angular/core';
import { injectPlatformScope } from '../../../core/scope/route-scope';

import { ApiService } from '../../../services/api.service';
import {
  ConfigurableCrudConfig,
  ConfigurableCrudColumn,
  ConfigurableCrudField,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
  CONFIGURABLE_CRUD_IMPORTS,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { FieldError, fieldError } from '../../../shared/forms/field-validation';
import { DID_NUMBER_INPUT_ERRORS, parseDidNumberInput } from './did-number-input';
import { VoipDidItem, VoipDidService } from './did.service';

function isSystemScope() {
  // The route declares the scope (data.scope 'master' on /system); call in an injection context.
  return injectPlatformScope();
}

function didCustomerField(help: string): ConfigurableCrudField {
  return {
    key: 'customerUUID',
    source: 'RegCustomerRcuUUID',
    label: 'Customer',
    type: 'search-select',
    help,
    remoteLookup: {
      endpoint: 'registry/customers?status=1',
      uuidField: 'CustomerUUID',
      labelField: 'Name',
      selectedLabelField: 'CustomerName',
    },
    quickCreate: false,
    quickCreateExemptReason: 'Customers are created in Registry › Customers.',
  };
}

function claimDidAction(): ConfigurableCrudRowAction {
  return {
    key: 'claim',
    label: 'Contract DID',
    icon: 'add_shopping_cart',
    form: (row) =>
      defineCrud({
        endpoint: `voip/did/numbers/${row['VddUUID']}/claim`,
        uuidField: 'VddUUID',
        pageTitle: 'Contract DID',
        pageDescription: 'voipDid.claimDescription',
        savedMessage: 'DID contracted successfully.',
        initialValues: { customerUUID: null },
        fields: [didCustomerField('voipDid.claimCustomerHelp')],
        payload: (values) => ({ customerUUID: values['customerUUID'] || null }),
        columns: [],
      }),
  };
}

function setCustomerAction(): ConfigurableCrudRowAction {
  return {
    key: 'setCustomer',
    label: 'voipDid.setCustomer',
    icon: 'person',
    form: (row) =>
      defineCrud({
        endpoint: `voip/did/numbers/${row['VddUUID']}/customer`,
        uuidField: 'VddUUID',
        pageTitle: 'voipDid.setCustomer',
        pageDescription: 'voipDid.setCustomerDescription',
        savedMessage: 'voipDid.customerUpdated',
        initialValues: { customerUUID: row['RegCustomerRcuUUID'] || null },
        fields: [didCustomerField('voipDid.claimCustomerHelp')],
        payload: (values) => ({ customerUUID: values['customerUUID'] || null }),
        columns: [],
      }),
  };
}

function didConfig(system: boolean): ConfigurableCrudConfig {
  return {
    endpoint: system ? 'system/voip/did/numbers' : 'voip/did/numbers',
    uuidField: 'VddUUID',
    pageTitle: 'DID numbers',
    pageDescription: system
      ? 'Manage global DID stock and DID operator assignment.'
      : 'Manage DID numbers contracted by this tenant.',
    createTitle: 'New DID number',
    editTitle: 'Edit DID number',
    dialogDescription: 'Maintain DID number identity and DID operator assignment.',
    searchPlaceholder: 'Search',
    emptyLabel: 'No DID numbers found.',
    deleteTitle: 'Delete DID number',
    deleteMessage: 'Are you sure you want to delete this DID number?',
    deleteSelectedTitle: 'Delete selected DID numbers',
    deleteSelectedMessage: 'Delete {count} selected DID numbers?',
    savedMessage: 'DID number saved successfully.',
    deletedMessage: 'DID number deleted successfully.',
    deleteFailedMessage: 'Failed to delete DID number.',
    statusMode: 'number',
    activeValue: 1,
    inactiveValue: 0,
    canCreate: system,
    canEdit: system,
    canDelete: system,
    bulkDelete: system,
    rowActions: system
      ? []
      : [
          claimDidAction(),
          setCustomerAction(),
          { key: 'release', label: 'Release DID', icon: 'link_off' },
        ],
    listFilters: system
      ? []
      : [
          {
            key: 'didView',
            label: 'View',
            type: 'select',
            span: 1,
            translateOptions: true,
            options: [
              { value: 'contracted', label: 'Contracted DIDs' },
              { value: 'available', label: 'Available DIDs' },
            ],
          },
        ],
    initialValues: {
      status: 1,
      number: '',
      operatorUUID: '',
    },
    columns: [
      { id: 'number', label: 'Number', kind: 'identity', field: 'VddNumber', uuidField: 'VddUUID' },
      ...(system
        ? [
            {
              id: 'operator',
              label: 'DID operator',
              kind: 'related',
              uuidField: 'VoipDidOperatorVdoUUID',
              lookupKey: 'operatorUUID',
            } satisfies ConfigurableCrudColumn,
            { id: 'customer', label: 'Customer', field: 'CustomerName' },
            { id: 'available', label: 'Available', field: 'IsAvailable' },
          ]
        : [{ id: 'customer', label: 'Customer', field: 'CustomerName' } satisfies ConfigurableCrudColumn]),
      {
        id: 'status',
        label: 'Status',
        kind: 'status',
        field: 'VddStatus',
        className: 'status-col',
      },
    ],
    fields: [
      {
        key: 'status',
        source: 'VddStatus',
        payloadKey: 'status',
        label: 'Status',
        type: 'status',
        span: 1,
      },
      {
        key: 'operatorUUID',
        source: 'VoipDidOperatorVdoUUID',
        payloadKey: 'operatorUUID',
        label: 'DID operator',
        type: 'search-select',
        required: true,
        span: 1,
      },
      {
        key: 'number',
        source: 'VddNumber',
        payloadKey: 'number',
        label: 'Number',
        labelWhen: ({ editing }) => (editing || !system ? 'Number' : 'Number or range'),
        help: system
          ? 'One DID number, or a range of up to 100 numbers as start-end (same number of digits). Example: 559230423000-559230423049.'
          : undefined,
        required: true,
        placeholder: '5511999999999',
        span: 1,
      },
    ],
  };
}

@Component({
  selector: 'app-voip-did',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class VoipDidPage extends ConfigurableCrudPageBase<VoipDidItem> {
  private readonly rawApi = inject(ApiService);
  private readonly didApi = inject(VoipDidService);
  private readonly system = isSystemScope();

  readonly operatorOptions = signal<ConfigurableCrudOption[]>([]);
  readonly lookupLoading = signal(false);

  constructor() {
    super(didConfig(isSystemScope()));
    if (!this.system) {
      this.listFilterValues.set({ didView: 'contracted' });
      this.appliedFilters.set({
        search: '',
        status: '',
        extra: { didView: 'contracted' },
      });
    }
    if (this.system) void this.loadOperators();
  }

  override fieldLoading(field: { key: string }): boolean {
    return field.key === 'operatorUUID' ? this.lookupLoading() : false;
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    if (key === 'operatorUUID') return this.operatorOptions();
    return [];
  }

  override rowActions(row: VoipDidItem): readonly ConfigurableCrudRowAction[] {
    if (this.system) return [];
    if (Number(row.IsAvailable ?? 0) === 1) {
      return [claimDidAction()];
    }
    return row.VoipDidAssignmentVdaUUID || row.RegCustomerRcuUUID || row.UserUsrUUID
      ? [setCustomerAction(), { key: 'release', label: 'Release DID', icon: 'link_off' }]
      : [];
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: VoipDidItem) {
    if (action.key !== 'release') return;
    const confirmed = await this.confirmAction(
      'Release DID',
      `Release "${row.VddNumber}" from this tenant? Billing for this DID will be cancelled when the release succeeds.`,
      'Release',
    );
    if (!confirmed) return;
    await this.didApi.release(row.VddUUID);
    this.snack.success('DID released successfully.');
    this.refreshList();
  }

  protected override async fetchItems(filters: {
    search: string;
    status: '' | string | number;
    extra: Record<string, string | number | boolean | null>;
  }): Promise<VoipDidItem[]> {
    if (this.system || filters.extra['didView'] !== 'available') {
      return super.fetchItems(filters);
    }

    const response = await this.didApi.available({
      search: filters.search,
      status: filters.status === '' ? undefined : Number(filters.status),
      limit: this.listLimit,
      offset: 0,
    });
    return extractItems(response) as VoipDidItem[];
  }

  /** While creating global stock, the label shows the size of a detected range. */
  override translatedFieldLabel(field: ConfigurableCrudField): string {
    if (field.key === 'number' && this.system && !this.editingRecord()) {
      const input = parseDidNumberInput(this.formValues()['number']);
      if (input.kind === 'range')
        return this.t('Number range ({{total}} DIDs)', { total: input.total });
    }
    return super.translatedFieldLabel(field);
  }

  override async saveItem(saveAndNew = false): Promise<void> {
    if (this.saving()) return;
    const input = parseDidNumberInput(this.formValues()['number']);
    if (input.kind === 'invalid') {
      this.clearFieldErrors(null);
      this.rejectField('number', DID_NUMBER_INPUT_ERRORS[input.reason]);
      return;
    }
    if (input.kind === 'range' && (this.editingRecord() || !this.system)) {
      this.clearFieldErrors(null);
      this.rejectField('number', 'A DID range can only be used when creating DIDs.');
      return;
    }
    if (input.kind !== 'range') {
      await super.saveItem(saveAndNew);
      return;
    }

    const values = this.formValues();
    const operatorUUID = String(values['operatorUUID'] ?? '').trim();
    const status = Number(values['status'] ?? 1);
    this.clearFieldErrors(null);
    if (!operatorUUID) {
      const missing = new Map<string, FieldError>();
      missing.set('operatorUUID', fieldError('required'));
      this.reportFieldErrors(missing);
      return;
    }

    this.saving.set(true);
    try {
      const response = await this.didApi.bulkCreate(
        {
          rangeStart: input.start,
          rangeEnd: input.end,
          operatorUUID,
          status,
        },
        true,
      );
      const skipped = response?.data?.skippedExisting ?? [];
      const failed = response?.data?.failed ?? [];
      this.refreshList();

      if (skipped.length || failed.length) {
        this.snack.warning(
          response?.message ??
            `Number range completed with ${skipped.length} skipped and ${failed.length} failed.`,
        );
        return;
      }

      this.snack.success('DID number range created successfully.');
      if (saveAndNew) {
        this.formValues.set({ ...this.config.initialValues, operatorUUID, status });
      } else {
        this.closeDialog();
      }
    } catch (error) {
      this.snack.error(this.didErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      status: Number(payload['status']),
      number: String(payload['number'] ?? '').replace(/\D+/g, ''),
    };
  }

  override columnText(row: VoipDidItem, column: ConfigurableCrudColumn): string {
    if ((column.field ?? column.id) === 'IsAvailable') {
      return Number(row.IsAvailable ?? 0) === 1 ? 'Yes' : 'No';
    }
    if (!this.system && column.id === 'customer') {
      const name = String(row.CustomerName ?? '').trim();
      return name || this.t('voipDid.ownUse');
    }
    return super.columnText(row, column);
  }

  private async loadOperators(): Promise<void> {
    this.lookupLoading.set(true);
    try {
      this.operatorOptions.set(
        await fetchPaged(this.rawApi, 'voip/did/operators?status=1', (row) =>
          option(row.VdoUUID, row.VdoName, [row.VdoNick, row.SupplierName]),
        ),
      );
    } finally {
      this.lookupLoading.set(false);
    }
  }

  private didErrorMessage(error: unknown): string {
    if (error && typeof error === 'object') {
      const maybe = error as { error?: { error?: string; message?: string }; message?: string };
      return maybe.error?.error ?? maybe.error?.message ?? maybe.message ?? 'Failed to save DID.';
    }
    return 'Failed to save DID.';
  }
}

async function fetchPaged(
  api: ApiService,
  endpoint: string,
  mapItem: (row: any) => ConfigurableCrudOption | null,
): Promise<ConfigurableCrudOption[]> {
  const options: ConfigurableCrudOption[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const separator = endpoint.includes('?') ? '&' : '?';
    const response = await api.get<any>(`${endpoint}${separator}limit=500&offset=${offset}`);
    const rows = extractItems(response);
    options.push(...(rows.map(mapItem).filter(Boolean) as ConfigurableCrudOption[]));
    if (rows.length < 500) break;
  }
  return options.sort((left, right) => left.label.localeCompare(right.label));
}

function extractItems(response: any): any[] {
  if (Array.isArray(response?.data?.items)) return response.data.items;
  return [];
}

function option(
  value: unknown,
  label: unknown,
  descriptionParts: unknown[] = [],
): ConfigurableCrudOption | null {
  const normalizedValue = String(value ?? '').trim();
  const normalizedLabel = String(label ?? '').trim();
  if (!normalizedValue || !normalizedLabel) return null;
  const description = descriptionParts
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .join(' - ');
  return {
    value: normalizedValue,
    label: normalizedLabel,
    description,
    searchText: `${normalizedLabel} ${description} ${normalizedValue}`,
  };
}
