import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { FILE_PROTECTION_BASE, FILE_PROTECTION_MODULES } from './file-protection-policies';

export const FILE_SCAN_OUTCOMES = [
  { value: 'clean', label: 'Clean' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'infected', label: 'Infected' },
  { value: 'unavailable', label: 'Unavailable' },
  { value: 'skipped', label: 'Skipped' },
];

const config = defineCrud({
  endpoint: `${FILE_PROTECTION_BASE}/events`,
  uuidField: 'uuid',
  pageTitle: 'File protection events',
  pageDescription: 'Scan outcomes per module. File contents are never stored.',
  embedded: true,
  serverSidePagination: true,
  serverSideFiltering: true,
  canCreate: false,
  canEdit: false,
  canDelete: false,
  // crud-bulk-delete-exempt: read-only event log, nothing is deleted
  bulkDelete: false,
  statusFilter: false,
  searchEnabled: false,
  initialValues: {},
  listFilters: [
    {
      key: 'module',
      label: 'Module',
      type: 'select',
      options: FILE_PROTECTION_MODULES,
      span: 1,
    },
    {
      key: 'outcome',
      label: 'Outcome',
      type: 'select',
      options: FILE_SCAN_OUTCOMES,
      span: 1,
    },
  ],
  columns: [
    { id: 'at', label: 'Date', field: 'at', kind: 'datetime' },
    { id: 'module', label: 'Module', field: 'module', options: FILE_PROTECTION_MODULES },
    { id: 'outcome', label: 'Outcome', field: 'outcome', options: FILE_SCAN_OUTCOMES },
    { id: 'engine', label: 'Engine', field: 'engine', translateValue: false },
    { id: 'signature', label: 'Signature', field: 'signature', translateValue: false },
    { id: 'size', label: 'Size', field: 'size', kind: 'number' },
    { id: 'ref', label: 'Reference', field: 'ref', translateValue: false },
  ],
  fields: [],
});

@Component({
  selector: 'app-cyber-security-file-protection-events',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CyberSecurityFileProtectionEventsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }

  override recordUUID(row: ConfigurableCrudRecord): string {
    return String(row['uuid'] ?? `${row['at'] ?? ''}-${row['ref'] ?? ''}`);
  }
}
