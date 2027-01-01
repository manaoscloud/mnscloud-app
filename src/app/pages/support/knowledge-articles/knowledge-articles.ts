import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const PUBLISH_OPTIONS = [
  { value: 1, label: 'Published' },
  { value: 0, label: 'Draft' },
];

const LOCALE_OPTIONS = [
  { value: 'pt-BR', label: 'Portuguese (pt-BR)' },
  { value: 'en-US', label: 'English (en-US)' },
  { value: 'es-ES', label: 'Spanish (es-ES)' },
];

const AUDIENCE_OPTIONS = [
  { value: 'platform', label: 'Platform' },
  { value: 'customer-portal', label: 'Customer portal' },
];

const MODULE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'isp', label: 'ISP' },
];

/** How-to articles the support assistant or customer portal may use when answering usage questions. */
const config = defineCrud({
  endpoint: 'system/support/knowledge-articles',
  uuidField: 'SupportKnowledgeArticleUUID',
  board: {
    groupField: 'Slug',
    groupLabelField: 'Slug',
    titleField: 'Title',
    detailColumn: {
      id: 'locale',
      field: 'Locale',
      label: 'Language',
      options: LOCALE_OPTIONS,
      translateValue: true,
    },
  },
  pageTitle: 'Knowledge articles',
  pageDescription:
    'How-to articles used by the support assistant and the customer portal to answer usage questions.',
  createTitle: 'New knowledge article',
  editTitle: 'Edit knowledge article',
  dialogDescription:
    'Write the steps the way a customer should follow them. Only published articles are used by the assistant or the customer portal, according to their audience.',
  searchPlaceholder: 'Title, slug, keywords, menu path or content',
  emptyLabel: 'No knowledge articles found.',
  deleteTitle: 'Delete knowledge article',
  deleteMessage: 'Delete this knowledge article? Its configured consumer will stop using it.',
  savedMessage: 'Knowledge article saved successfully.',
  deletedMessage: 'Knowledge article deleted successfully.',
  deleteFailedMessage: 'Failed to delete knowledge article.',
  bulkDelete: 'per-row',
  serverSidePagination: true,
  statusOptions: PUBLISH_OPTIONS,
  initialValues: {
    status: 1,
    slug: '',
    locale: 'pt-BR',
    audience: 'platform',
    module: '',
    title: '',
    body: '',
    menuPath: '',
    route: '',
    keywords: '',
  },
  columns: [
    {
      id: 'title',
      field: 'Title',
      label: 'Title',
      kind: 'identity',
      detail: (row) => String(row['Slug'] || row['MenuPath'] || ''),
    },
    { id: 'slug', field: 'Slug', label: 'Slug', width: 'md' },
    {
      id: 'locale',
      field: 'Locale',
      label: 'Language',
      options: LOCALE_OPTIONS,
      translateValue: true,
      width: 'sm',
    },
    {
      id: 'audience',
      field: 'Audience',
      label: 'Audience',
      options: AUDIENCE_OPTIONS,
      translateValue: true,
      width: 'sm',
    },
    {
      id: 'module',
      field: 'Module',
      label: 'Module',
      options: MODULE_OPTIONS,
      translateValue: true,
      width: 'sm',
    },
    { id: 'keywords', field: 'Keywords', label: 'Keywords', width: 'md', optional: true },
    { id: 'route', field: 'Route', label: 'App route', width: 'md', optional: true },
    { id: 'updated', field: 'DateUpdated', label: 'Updated at', kind: 'datetime' },
    {
      id: 'status',
      field: 'Status',
      label: 'Status',
      kind: 'status',
      options: PUBLISH_OPTIONS,
      translateValue: true,
      className: 'status-col',
    },
  ],
  fields: [
    {
      key: 'status',
      source: 'Status',
      payloadKey: 'status',
      label: 'Status',
      type: 'search-select',
      options: PUBLISH_OPTIONS,
      translateOptions: true,
      span: 1,
    },
    {
      key: 'slug',
      source: 'Slug',
      payloadKey: 'slug',
      label: 'Slug',
      required: true,
      span: 1,
      help: 'Stable lowercase identifier shared across language versions, for example internet-status.',
    },
    {
      key: 'locale',
      source: 'Locale',
      payloadKey: 'locale',
      label: 'Language',
      type: 'search-select',
      options: LOCALE_OPTIONS,
      translateOptions: true,
      required: true,
      span: 1,
      fromRecord: (value) => String(value || 'pt-BR'),
      help: 'Language of this article version.',
    },
    {
      key: 'audience',
      source: 'Audience',
      payloadKey: 'audience',
      label: 'Audience',
      type: 'search-select',
      options: AUDIENCE_OPTIONS,
      translateOptions: true,
      required: true,
      span: 1,
      fromRecord: (value) => String(value || 'platform'),
      help: 'Where the article is shown: Platform (assistant) or Customer portal.',
    },
    {
      key: 'module',
      source: 'Module',
      payloadKey: 'module',
      label: 'Module',
      type: 'search-select',
      options: MODULE_OPTIONS,
      translateOptions: true,
      span: 1,
      fromRecord: (value) => String(value ?? ''),
      help: 'Optional module scope (for example ISP for subscriber portal articles).',
    },
    { key: 'title', source: 'Title', payloadKey: 'title', label: 'Title', required: true, span: 1 },
    {
      key: 'menuPath',
      source: 'MenuPath',
      payloadKey: 'menuPath',
      label: 'Menu path',
      help: 'Where the customer finds it, exactly as the menu shows it, for example Suporte › Meus chamados.',
    },
    {
      key: 'route',
      source: 'Route',
      payloadKey: 'route',
      label: 'App route',
      help: 'Optional App path starting with /, for example /support/requests.',
      span: 1,
    },
    {
      key: 'keywords',
      source: 'Keywords',
      payloadKey: 'keywords',
      label: 'Keywords',
      help: 'Words customers use for this subject, separated by spaces or commas.',
      span: 1,
    },
    {
      key: 'body',
      source: 'Body',
      payloadKey: 'body',
      label: 'Content',
      type: 'textarea',
      required: true,
      help: 'Plain text with numbered steps. Do not include passwords, internal links or customer data.',
      span: 4,
    },
  ],
  payload: (values) => ({
    status: Number(values['status'] ?? 1),
    slug: String(values['slug'] ?? '').trim(),
    locale: values['locale'] || 'pt-BR',
    audience: values['audience'] || 'platform',
    module: values['module'] || null,
    title: values['title'],
    body: values['body'],
    menuPath: values['menuPath'] || null,
    route: values['route'] || null,
    keywords: values['keywords'] || null,
  }),
});

@Component({
  selector: 'app-support-knowledge-articles',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SupportKnowledgeArticlesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord) {
    return {
      ...payload,
      ...(this.editingRecord() ? { expectedRevision: this.editingRecord()?.['Revision'] } : {}),
    };
  }
}
