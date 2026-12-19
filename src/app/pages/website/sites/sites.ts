import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { plainText } from '../shared/website-inbox';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudFilters,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { WEBSITE_LOCALE_OPTIONS, isWebsiteLocale } from '../website-content';
import { WEBSITE_SITES_ENDPOINT, WebsiteService } from '../website.service';

export const WEBSITE_SITE_STATUS_OPTIONS: ConfigurableCrudOption[] = [
  { value: 'draft', label: 'website.status.draft' },
  { value: 'published', label: 'website.status.published' },
  { value: 'suspended', label: 'website.status.suspended' },
];

export const WEBSITE_SEGMENT_OPTIONS: ConfigurableCrudOption[] = [
  { value: 'generic', label: 'website.segment.generic' },
  { value: 'gasstation', label: 'website.segment.gasstation' },
  { value: 'restaurant', label: 'website.segment.restaurant' },
  { value: 'health', label: 'website.segment.health' },
  { value: 'retail', label: 'website.segment.retail' },
  { value: 'services', label: 'website.segment.services' },
  { value: 'beauty', label: 'website.segment.beauty' },
  { value: 'education', label: 'website.segment.education' },
  { value: 'automotive', label: 'website.segment.automotive' },
];

/** Managed DNS publication of the automatic domain; `external` when the platform does not publish. */
export const WEBSITE_DNS_STATE_OPTIONS: ConfigurableCrudOption[] = [
  { value: 'external', label: 'External' },
  { value: 'pending', label: 'Pending' },
  { value: 'queued', label: 'Queued' },
  { value: 'published', label: 'Published' },
  { value: 'failed', label: 'Failed' },
  { value: 'blocked', label: 'Needs review' },
  { value: 'conflict', label: 'Conflict' },
  { value: 'deleted', label: 'Removed' },
];

function statusChip(value: unknown): string {
  const status = plainText(value);
  if (status === 'published') return 'chip-success';
  if (status === 'suspended' || status === 'failed' || status === 'conflict') return 'chip-failed';
  if (status === 'pending' || status === 'queued') return 'chip-queued';
  if (status === 'blocked') return 'chip-running';
  return 'chip-skipped';
}

type SiteDns = { status?: unknown; error?: unknown; canRetry?: unknown } | null | undefined;

/** List row with the nested `dns` object flattened for the shared columns. */
export function websiteSiteRow(item: ConfigurableCrudRecord): ConfigurableCrudRecord {
  const dns = item['dns'] as SiteDns;
  return {
    ...item,
    dnsState: plainText(dns?.status) || 'external',
    dnsError: dns?.error ? String(dns.error) : '',
    dnsCanRetry: dns?.canRetry === true,
    publishedVersion: Number(item['publishedVersion'] ?? 0) || null,
  };
}

/** Name, languages and optional custom domain; the API sends only the revision on update. */
export function websiteSitePayload(
  values: ConfigurableCrudRecord,
  editing: boolean,
): ConfigurableCrudRecord {
  const defaultLocale = plainText(values['defaultLocale']);
  const selected = Array.isArray(values['locales']) ? values['locales'].map(String) : [];
  const locales = [...new Set([defaultLocale, ...selected])].filter(isWebsiteLocale);
  return {
    name: plainText(values['name']).trim(),
    defaultLocale,
    locales,
    segment: plainText(values['segment']) || 'generic',
    themeDomainUUID: plainText(values['themeDomainUUID']) || null,
    ...(!editing && plainText(values['customerUUID'])
      ? { customerUUID: plainText(values['customerUUID']) }
      : {}),
    ...(!editing && plainText(values['notes']) ? { notes: plainText(values['notes']) } : {}),
    ...(editing ? { revision: Number(values['revision']) } : {}),
    ...(!editing && plainText(values['autoLabel'])
      ? { autoLabel: plainText(values['autoLabel']).trim().toLowerCase() }
      : {}),
  };
}

export function websiteSitesConfig(resale = false): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: WEBSITE_SITES_ENDPOINT,
    uuidField: 'siteUUID',
    pageTitle: 'website.sites',
    pageDescription: 'website.sitesDescription',
    createTitle: 'website.newSite',
    editTitle: 'website.editSite',
    dialogDescription: 'website.siteDialogDescription',
    searchPlaceholder: 'website.searchSites',
    emptyLabel: 'website.noSites',
    deleteTitle: 'website.deleteSite',
    deleteMessage: 'website.deleteSiteMessage',
    savedMessage: 'website.siteSaved',
    deletedMessage: 'website.siteDeleted',
    deleteFailedMessage: 'website.siteDeleteFailed',
    // The list API has no status filter: load the tenant sites (up to 500) and filter them here.
    bulkDelete: 'per-row',
    canCreate: !resale,
    canEdit: !resale,
    listQuery: resale ? { kind: 'customer' } : undefined,
    deletePayload: (row) => ({ revision: Number(row['revision']) }),
    statusMode: 'string',
    activeValue: 'published',
    inactiveValue: 'draft',
    statusOptions: WEBSITE_SITE_STATUS_OPTIONS,
    statusFilter: true,
    initialValues: {
      name: '',
      defaultLocale: 'pt-BR',
      locales: ['pt-BR'],
      segment: 'generic',
      themeDomainUUID: '',
      customerUUID: '',
      notes: '',
      autoLabel: '',
      revision: 1,
    },
    payload: websiteSitePayload,
    fields: [
      { key: 'revision', source: 'revision', label: 'Revision', type: 'number', hidden: true },
      {
        key: 'name',
        source: 'name',
        label: 'Name',
        required: true,
        help: 'website.nameHelp',
      },
      {
        key: 'autoLabel',
        source: 'autoLabel',
        label: 'website.addressLabel',
        hiddenWhen: ({ editing }) => editing,
        help: 'website.addressLabelHelp',
      },
      {
        key: 'defaultLocale',
        source: 'defaultLocale',
        label: 'website.defaultLocale',
        type: 'select',
        options: WEBSITE_LOCALE_OPTIONS,
        translateOptions: true,
        required: true,
        span: 1,
        help: 'website.defaultLocaleHelp',
      },
      {
        key: 'locales',
        source: 'locales',
        label: 'website.locales',
        type: 'multi-select',
        options: WEBSITE_LOCALE_OPTIONS,
        translateOptions: true,
        required: true,
        span: 1,
        help: 'website.localesHelp',
      },
      {
        key: 'segment',
        source: 'segment',
        label: 'website.segment',
        type: 'select',
        options: WEBSITE_SEGMENT_OPTIONS,
        translateOptions: true,
        required: true,
        span: 1,
        help: 'website.segmentHelp',
      },
      {
        key: 'themeDomainUUID',
        source: 'themeDomainUUID',
        label: 'website.customDomain',
        type: 'search-select',
        remoteLookup: {
          endpoint: 'settings/themes',
          uuidField: 'ThemeUUID',
          labelField: 'Domain',
          selectedLabelField: 'themeDomain',
        },
        quickCreate: quickCreateFor('ThemeDomainTdoUUID'),
        help: 'website.customDomainHelp',
      },
      {
        key: 'customerUUID',
        source: 'customerUUID',
        label: 'website.customer',
        type: 'search-select',
        hiddenWhen: ({ editing }) => editing,
        remoteLookup: {
          endpoint: 'registry/customers?status=1',
          uuidField: 'CustomerUUID',
          labelField: 'Name',
          selectedLabelField: 'CustomerName',
        },
        quickCreate: quickCreateFor('RegCustomerRcuUUID'),
        help: 'website.customerHelp',
      },
      {
        key: 'notes',
        source: 'notes',
        label: 'website.notes',
        type: 'textarea',
        hiddenWhen: ({ editing }) => editing,
      },
    ],
    columns: [
      { id: 'name', field: 'name', label: 'Name', kind: 'identity', uuidField: 'siteUUID' },
      {
        id: 'kind',
        field: 'kind',
        label: 'website.kind',
        kind: 'status',
        options: [
          { value: 'internal', label: 'website.kind.internal' },
          { value: 'customer', label: 'website.kind.customer' },
        ],
      },
      {
        id: 'customer',
        field: 'customerName',
        label: 'website.customer',
        kind: 'related',
        uuidField: 'customerUUID',
      },
      {
        id: 'portal',
        field: 'portalEnabled',
        label: 'website.portal',
        kind: 'boolean',
      },
      {
        id: 'autoDomain',
        field: 'autoDomain',
        label: 'website.autoDomain',
        kind: 'text',
        copyable: true,
        width: 'xl',
      },
      {
        id: 'customDomain',
        field: 'themeDomain',
        label: 'website.customDomain',
        kind: 'related',
        uuidField: 'themeDomainUUID',
      },
      {
        id: 'defaultLocale',
        field: 'defaultLocale',
        label: 'website.defaultLocale',
        kind: 'text',
        width: 'sm',
        value: (row, translate) => {
          const option = WEBSITE_LOCALE_OPTIONS.find((o) => o.value === row['defaultLocale']);
          return option ? translate(option.label) : plainText(row['defaultLocale']);
        },
      },
      {
        id: 'segment',
        field: 'segment',
        label: 'website.segment',
        kind: 'text',
        width: 'sm',
        value: (row, translate) => {
          const option = WEBSITE_SEGMENT_OPTIONS.find(
            (o) => o.value === (row['segment'] || 'generic'),
          );
          return option ? translate(option.label) : plainText(row['segment']);
        },
      },
      {
        id: 'publishedVersion',
        field: 'publishedVersion',
        label: 'website.publishedVersion',
        kind: 'number',
        width: 'sm',
      },
      {
        id: 'publishedAt',
        field: 'publishedAt',
        label: 'website.publishedAt',
        kind: 'datetime',
        optional: true,
      },
      {
        id: 'dnsState',
        field: 'dnsState',
        label: 'DNS',
        kind: 'status',
        options: WEBSITE_DNS_STATE_OPTIONS,
        chipClass: statusChip,
      },
      {
        id: 'dnsError',
        field: 'dnsError',
        label: 'website.dnsError',
        kind: 'text',
        optional: true,
      },
      {
        id: 'status',
        field: 'status',
        label: 'Status',
        kind: 'status',
        options: WEBSITE_SITE_STATUS_OPTIONS,
        className: 'status-col',
        chipClass: statusChip,
      },
    ],
  });
}

const EDIT_CONTENT_ACTION: ConfigurableCrudRowAction = {
  key: 'editContent',
  label: 'website.editContent',
  icon: 'edit_note',
  tooltip: 'website.editContentTooltip',
};
const PUBLISH_ACTION: ConfigurableCrudRowAction = {
  key: 'publish',
  label: 'website.publish',
  icon: 'publish',
  tooltip: 'website.publishTooltip',
};
const UNPUBLISH_ACTION: ConfigurableCrudRowAction = {
  key: 'unpublish',
  label: 'website.unpublish',
  icon: 'unpublished',
  tooltip: 'website.unpublishTooltip',
};
const RETRY_DNS_ACTION: ConfigurableCrudRowAction = {
  key: 'retryDns',
  label: 'website.retryDns',
  icon: 'refresh',
  tooltip: 'website.retryDnsTooltip',
};

function addressLabelAction(row: ConfigurableCrudRecord): ConfigurableCrudRowAction {
  const uuid = String(row['siteUUID'] ?? '');
  const revision = Number(row['revision'] ?? 0);
  return {
    key: 'addressLabel',
    label: 'website.changeAddressLabel',
    icon: 'language',
    tooltip: 'website.changeAddressLabelTooltip',
    form: () =>
      siteActionForm(
        `website/sites/${uuid}/address-label`,
        'website.changeAddressLabel',
        'website.changeAddressLabelDescription',
        { autoLabel: row['autoLabel'] ?? '', revision },
        [
          {
            key: 'autoLabel',
            label: 'website.addressLabel',
            help: 'website.addressLabelChangeHelp',
            helpParams: () => ({ domain: String(row['autoDomain'] ?? '') }),
          },
          { key: 'revision', label: 'documents.revision', hiddenWhen: () => true },
        ],
      ),
  };
}

function siteActionForm(
  endpoint: string,
  title: string,
  description: string,
  initialValues: ConfigurableCrudRecord,
  fields: ConfigurableCrudConfig['fields'],
): ConfigurableCrudConfig {
  return defineCrud({
    endpoint,
    uuidField: 'siteUUID',
    pageTitle: title,
    pageDescription: description,
    createTitle: title,
    editTitle: title,
    dialogDescription: title,
    searchPlaceholder: '',
    emptyLabel: '',
    deleteTitle: '',
    deleteMessage: '',
    deleteSelectedTitle: '',
    deleteSelectedMessage: '',
    savedMessage: 'website.siteSaved',
    deletedMessage: '',
    deleteFailedMessage: '',
    formOnly: true,
    createMethod: 'put',
    initialValues,
    fields,
    columns: [],
    statusMode: 'string',
    activeValue: '1',
    inactiveValue: '0',
  });
}

// Website's three endpoints have different payloads and a customer lookup, so the generic
// account-resale member/publication helper cannot represent this small action set safely.
export function websiteSiteResaleActions(row: ConfigurableCrudRecord): ConfigurableCrudRowAction[] {
  const uuid = String(row['siteUUID'] ?? '');
  const revision = Number(row['revision'] ?? 0);
  return [
    {
      key: 'customer',
      label: 'website.customerSet',
      icon: 'person',
      form: () =>
        siteActionForm(
          `website/sites/${uuid}/customer`,
          'website.customerSet',
          'website.customerSetDescription',
          { customerUUID: row['customerUUID'] ?? '', revision },
          [
            {
              key: 'customerUUID',
              label: 'website.customer',
              type: 'search-select',
              remoteLookup: {
                endpoint: 'registry/customers?status=1',
                uuidField: 'CustomerUUID',
                labelField: 'Name',
                selectedLabelField: 'CustomerName',
              },
              quickCreate: quickCreateFor('RegCustomerRcuUUID'),
            },
            { key: 'revision', label: 'documents.revision', hiddenWhen: () => true },
          ],
        ),
    },
    {
      key: 'portal',
      label: row['portalEnabled'] ? 'website.portalUnpublish' : 'website.portalPublish',
      icon: row['portalEnabled'] ? 'public_off' : 'public',
      visible: () => row['kind'] === 'customer',
      form: () =>
        siteActionForm(
          `website/sites/${uuid}/portal`,
          'website.portal',
          'website.portalDescription',
          { enabled: row['portalEnabled'] ? true : false, revision },
          [
            {
              key: 'enabled',
              label: 'website.portal',
              type: 'select',
              options: [{ value: false, label: 'No' }, { value: true, label: 'Yes' }],
            },
            { key: 'revision', label: 'documents.revision', hiddenWhen: () => true },
          ],
        ),
    },
    {
      key: 'notes',
      label: 'website.notes',
      icon: 'notes',
      form: () =>
        siteActionForm(
          `website/sites/${uuid}/notes`,
          'website.notes',
          'website.notesDescription',
          { notes: row['notes'] ?? '', revision },
          [
            { key: 'notes', label: 'website.notes', type: 'textarea' },
            { key: 'revision', label: 'documents.revision', hiddenWhen: () => true },
          ],
        ),
    },
  ];
}

/**
 * Website › List (tenant): the tenant's storefront sites with their automatic address, custom
 * domain, DNS and publication state. Content is edited in the site editor page.
 */
@Component({
  selector: 'app-website-sites',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class WebsiteSitesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly router = inject(Router);
  private readonly website = inject(WebsiteService);
  private readonly addressAvailability = signal<{
    domain: string | null;
    available: boolean;
    reason: string | null;
  } | null>(null);
  private addressCheckTimer: ReturnType<typeof setTimeout> | null = null;
  private addressCheckSequence = 0;

  constructor() {
    super(websiteSitesConfig());
  }

  protected override async fetchItems(filters: ConfigurableCrudFilters) {
    return (await super.fetchItems(filters)).map(websiteSiteRow);
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    const status = plainText(row['status']);
    return [
      EDIT_CONTENT_ACTION,
      ...(status !== 'suspended' ? [PUBLISH_ACTION] : []),
      ...(status === 'published' ? [UNPUBLISH_ACTION] : []),
      ...(row['dnsCanRetry'] === true ? [RETRY_DNS_ACTION] : []),
      ...(row['status'] !== 'suspended' ? [addressLabelAction(row)] : []),
      ...websiteSiteResaleActions(row),
    ];
  }

  override setFieldValue(key: string, value: unknown): void {
    const next = key === 'autoLabel' ? String(value ?? '').trim().toLowerCase() : value;
    super.setFieldValue(key, next);
    if (key !== 'autoLabel') return;
    if (this.addressCheckTimer) clearTimeout(this.addressCheckTimer);
    const label = String(next ?? '');
    this.addressAvailability.set(null);
    if (!label) return;
    const sequence = ++this.addressCheckSequence;
    const siteUUID = this.editingRecord()?.['siteUUID'] as string | undefined;
    this.addressCheckTimer = setTimeout(() => {
      void this.website
        .checkAddressLabel(label, siteUUID)
        .then((result) => {
          if (sequence === this.addressCheckSequence) this.addressAvailability.set(result);
        })
        .catch(() => undefined);
    }, 350);
  }

  override fieldHelp(field: ConfigurableCrudField): string {
    if (field.key === 'autoLabel') {
      const result = this.addressAvailability();
      if (result?.domain && result.available) {
        return this.t('website.addressLabelAvailable', { domain: result.domain });
      }
      if (result?.reason === 'invalid') return this.t('website.addressLabelInvalid');
      if (result?.reason === 'reserved') return this.t('website.addressLabelReserved');
      if (result?.reason === 'taken') return this.t('website.addressLabelTaken');
    }
    return super.fieldHelp(field);
  }

  override async handleRowAction(action: ConfigurableCrudRowAction, row: ConfigurableCrudRecord) {
    const uuid = this.recordUUID(row);
    if (!uuid) return;
    if (action.key === 'editContent') {
      await this.router.navigate(['/website/sites', uuid, 'editor']);
      return;
    }
    const revision = Number(row['revision']);
    try {
      if (action.key === 'publish') {
        const confirmed = await this.confirmAction(
          'website.publish',
          'website.publishConfirm',
          'website.publish',
        );
        if (!confirmed) return;
        await this.website.publish(uuid, revision);
        this.snack.success(this.t('website.published'));
      } else if (action.key === 'unpublish') {
        const confirmed = await this.confirmAction(
          'website.unpublish',
          'website.unpublishConfirm',
          'website.unpublish',
        );
        if (!confirmed) return;
        await this.website.unpublish(uuid, revision);
        this.snack.success(this.t('website.unpublished'));
      } else if (action.key === 'retryDns') {
        await this.website.retryDns(uuid);
        this.snack.success(this.t('website.dnsRetryQueued'));
      } else {
        return;
      }
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
      this.refreshList();
    }
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const selected = this.formValues()['locales'];
    const locales = Array.isArray(selected) ? selected.map(String) : [];
    if (!locales.includes(String(this.formValues()['defaultLocale'] ?? ''))) {
      return this.rejectField('locales', 'website.validation.localesIncludeDefault');
    }
    return true;
  }
}

@Component({
  selector: 'app-website-resale-sites',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class WebsiteResaleSitesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(websiteSitesConfig(true));
  }

  protected override async fetchItems(filters: ConfigurableCrudFilters) {
    return (await super.fetchItems(filters)).map(websiteSiteRow);
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    return [addressLabelAction(row), ...websiteSiteResaleActions(row)];
  }
}
