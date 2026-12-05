import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const FILE_PROTECTION_BASE = 'cyber-security/platform/file-protection';

export const FILE_PROTECTION_MODULES = [
  { value: 'ged', label: 'GED' },
  { value: 'conversations', label: 'Conversations' },
  { value: 'support', label: 'Support' },
  { value: 'financial', label: 'Financial' },
];
const antivirusModes = [
  { value: 'required', label: 'Required' },
  { value: 'best_effort', label: 'Best effort' },
  { value: 'off', label: 'Off' },
];
const onInfected = [{ value: 'reject', label: 'Reject' }];
const yesNo = [
  { value: 1, label: 'Yes' },
  { value: 0, label: 'No' },
];
const scopes = [
  { value: 'global', label: 'Global' },
  { value: 'module', label: 'Module' },
];

const config = defineCrud({
  endpoint: `${FILE_PROTECTION_BASE}/policies`,
  uuidField: 'module',
  pageTitle: 'File protection',
  pageDescription: 'Antivirus mode, size limit and handling of infected files per module.',
  dialogDescription: 'Set the file protection policy of a module.',
  embedded: true,
  createMethod: 'put',
  bulkDelete: 'per-row',
  statusFilter: false,
  searchEnabled: false,
  initialValues: {
    scope: 'module',
    module: 'conversations',
    antivirusMode: 'required',
    maxBytes: 16777216,
    onInfected: 'reject',
    scanInbound: 1,
  },
  columns: [
    { id: 'scope', label: 'Scope', field: 'scope', options: scopes },
    { id: 'module', label: 'Module', field: 'module', options: FILE_PROTECTION_MODULES },
    {
      id: 'antivirusMode',
      label: 'Antivirus mode',
      field: 'antivirusMode',
      options: antivirusModes,
    },
    { id: 'maxBytes', label: 'Maximum size (bytes)', field: 'maxBytes', kind: 'number' },
    { id: 'onInfected', label: 'On infected file', field: 'onInfected', options: onInfected },
    { id: 'scanInbound', label: 'Scan inbound files', field: 'scanInbound', options: yesNo },
  ],
  fields: [
    {
      key: 'scope',
      source: 'scope',
      label: 'Scope',
      type: 'select',
      options: scopes,
      requiredWhen: ({ editing }) => !editing,
      disabledWhen: ({ editing }) => editing,
      span: 1,
    },
    {
      key: 'module',
      source: 'module',
      label: 'Module',
      type: 'select',
      options: FILE_PROTECTION_MODULES,
      requiredWhen: ({ editing, values }) => !editing && values['scope'] !== 'global',
      hiddenWhen: ({ values }) => values['scope'] === 'global',
      disabledWhen: ({ editing }) => editing,
      span: 1,
    },
    {
      key: 'antivirusMode',
      source: 'antivirusMode',
      label: 'Antivirus mode',
      type: 'select',
      options: antivirusModes,
      required: true,
      help: 'Required blocks the file when the scanner is unavailable; best effort accepts it and records the event.',
      span: 1,
    },
    {
      key: 'maxBytes',
      source: 'maxBytes',
      label: 'Maximum size (bytes)',
      type: 'number',
      required: true,
      positive: true,
      span: 1,
    },
    {
      key: 'onInfected',
      source: 'onInfected',
      label: 'On infected file',
      type: 'select',
      options: onInfected,
      required: true,
      span: 1,
    },
    {
      key: 'scanInbound',
      source: 'scanInbound',
      label: 'Scan inbound files',
      type: 'select',
      options: yesNo,
      required: true,
      span: 1,
    },
  ],
});

/** Global policy + per-module overrides; the module is the key, the global row has no module. */
@Component({
  selector: 'app-cyber-security-file-protection-policies',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberSecurityFileProtectionPoliciesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super({
      ...config,
      canDeleteRow: (row) => row['scope'] !== 'global' && !!row['module'],
      updateEndpoint: (row) => policyUrl(row['module']),
      deleteEndpoint: (row) => policyUrl(row['module']),
    });
  }

  override recordUUID(row: ConfigurableCrudRecord): string {
    return String(row['module'] || 'global');
  }

  protected override createEndpoint(): string {
    const values = this.formValues();
    return policyUrl(values['scope'] === 'global' ? null : values['module']);
  }

  protected override deleteUrlFor(row: ConfigurableCrudRecord): string {
    return policyUrl(row['module']);
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    const global = payload['scope'] === 'global';
    const module = global ? '' : String(payload['module'] ?? '');
    return {
      scope: global ? 'global' : 'module',
      module: module || null,
      antivirusMode: payload['antivirusMode'],
      maxBytes: Number(payload['maxBytes']),
      onInfected: payload['onInfected'] || 'reject',
      scanInbound: Number(payload['scanInbound']) ? 1 : 0,
    };
  }
}

/** `policies` for the global row, `policies/<module>` for an override. */
export function policyUrl(module: unknown): string {
  const code = String(module ?? '').trim();
  return code
    ? `${FILE_PROTECTION_BASE}/policies/${encodeURIComponent(code)}`
    : `${FILE_PROTECTION_BASE}/policies`;
}
