import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

/** Same rules as the API and the database; they still validate every write. */
export const COMPATIBLE_ENDPOINT_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/;
const BASE_URL_PATTERN = /^https:\/\/([a-z0-9.-]+)(\/[A-Za-z0-9._~/-]*)?$/;

/** `https` only, a named host (no IP literal, no localhost), no port, userinfo, query or trailing slash. */
export function isCompatibleEndpointBaseUrl(value: unknown): boolean {
  const url = String(value ?? '');
  const match = BASE_URL_PATTERN.exec(url);
  if (!match || url.length > 255 || url.endsWith('/')) return false;
  const host = match[1];
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..'))
    return false;
  // The last label of a host name is never numeric: a numeric one is an IPv4 literal.
  return !/^\d+$/.test(host.slice(host.lastIndexOf('.') + 1));
}

const YES_NO_OPTIONS = [
  { value: 1, label: 'Yes' },
  { value: 0, label: 'No' },
] as const;

/**
 * Master catalog of OpenAI-compatible endpoints a tenant may pick for its own AI key
 * (Settings › Own AI › Providers). Tenants never type a URL: the host is fixed here.
 */
export const aiCompatibleEndpointConfig = defineCrud({
  endpoint: 'system/ai/compatible-endpoints',
  uuidField: 'AiCompatibleEndpointUUID',
  pageTitle: 'aiEndpoints.title',
  pageDescription: 'aiEndpoints.description',
  createTitle: 'aiEndpoints.create',
  editTitle: 'aiEndpoints.edit',
  dialogDescription: 'aiEndpoints.dialogHelp',
  searchPlaceholder: 'aiEndpoints.search',
  emptyLabel: 'aiEndpoints.empty',
  deleteTitle: 'aiEndpoints.deleteTitle',
  deleteMessage: 'aiEndpoints.deleteMessage',
  savedMessage: 'aiEndpoints.saved',
  deletedMessage: 'aiEndpoints.deleted',
  deleteFailedMessage: 'aiEndpoints.deleteFailed',
  bulkDelete: 'per-row',
  serverSidePagination: false,
  initialValues: {
    status: 1,
    code: '',
    name: '',
    baseUrl: '',
    supportsJsonSchema: 1,
    supportsTools: 0,
    notes: '',
  },
  columns: [
    {
      id: 'name',
      field: 'Name',
      label: 'Name',
      kind: 'identity',
      detail: (row) => String(row['Code'] ?? ''),
    },
    { id: 'baseUrl', field: 'BaseUrl', label: 'Base URL', width: 'xl' },
    {
      id: 'jsonSchema',
      field: 'SupportsJsonSchema',
      label: 'aiEndpoints.jsonSchema',
      kind: 'boolean',
    },
    { id: 'tools', field: 'SupportsTools', label: 'aiEndpoints.tools', kind: 'boolean' },
    { id: 'status', field: 'Status', label: 'Status', kind: 'status', className: 'status-col' },
  ],
  fields: [
    {
      key: 'status',
      source: 'Status',
      payloadKey: 'status',
      label: 'Status',
      type: 'status',
      span: 1,
      help: 'aiEndpoints.statusHelp',
    },
    {
      key: 'code',
      source: 'Code',
      payloadKey: 'code',
      label: 'Code',
      required: true,
      span: 1,
      help: 'aiEndpoints.codeHelp',
    },
    { key: 'name', source: 'Name', payloadKey: 'name', label: 'Name', required: true, span: 1 },
    {
      key: 'baseUrl',
      source: 'BaseUrl',
      payloadKey: 'baseUrl',
      label: 'Base URL',
      required: true,
      span: 1,
      placeholder: 'aiEndpoints.baseUrlPlaceholder',
      help: 'aiEndpoints.baseUrlHelp',
    },
    {
      key: 'supportsJsonSchema',
      source: 'SupportsJsonSchema',
      payloadKey: 'supportsJsonSchema',
      label: 'aiEndpoints.jsonSchema',
      type: 'search-select',
      required: true,
      options: YES_NO_OPTIONS,
      translateOptions: true,
      span: 1,
      help: 'aiEndpoints.jsonSchemaHelp',
    },
    {
      key: 'supportsTools',
      source: 'SupportsTools',
      payloadKey: 'supportsTools',
      label: 'aiEndpoints.tools',
      type: 'search-select',
      required: true,
      options: YES_NO_OPTIONS,
      translateOptions: true,
      span: 1,
      help: 'aiEndpoints.toolsHelp',
    },
    {
      key: 'notes',
      source: 'Notes',
      payloadKey: 'notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
    },
  ],
  payload: (values) => ({
    status: Number(values['status'] ?? 1),
    code: String(values['code'] ?? '')
      .trim()
      .toLowerCase(),
    name: String(values['name'] ?? '').trim(),
    baseUrl: String(values['baseUrl'] ?? '').trim(),
    supportsJsonSchema: Number(values['supportsJsonSchema'] ?? 1) ? 1 : 0,
    supportsTools: Number(values['supportsTools'] ?? 0) ? 1 : 0,
    notes: String(values['notes'] ?? '').trim() || null,
  }),
});

@Component({
  selector: 'app-ai-compatible-endpoints',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class AiCompatibleEndpointsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(aiCompatibleEndpointConfig);
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    if (!COMPATIBLE_ENDPOINT_CODE_PATTERN.test(String(payload['code'] ?? '').toLowerCase()))
      return this.rejectField('code', 'aiEndpoints.codeInvalid');
    if (!isCompatibleEndpointBaseUrl(payload['baseUrl']))
      return this.rejectField('baseUrl', 'aiEndpoints.baseUrlInvalid');
    if (String(payload['notes'] ?? '').length > 500)
      return this.rejectField('notes', 'aiEndpoints.notesTooLong');
    return true;
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord) {
    return {
      ...super.augmentPayload(payload),
      ...(this.editingRecord() ? { expectedRevision: this.editingRecord()?.['Revision'] } : {}),
    };
  }
}
