import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';

const config = defineCrud({
  endpoint: 'mcp/calls',
  uuidField: 'uuid',
  pageTitle: 'mcp.tenant.calls',
  pageDescription: 'mcp.tenant.callsDescription',
  fields: [],
  canCreate: false,
  canEdit: false,
  canDelete: false,
  statusFilter: false,
  searchEnabled: false,
  serverSidePagination: true,
  serverSideFiltering: true,
  listFilters: [
    { key: 'outcome', paramKey: 'outcome', label: 'mcp.tenant.outcome', type: 'text', span: 1 },
  ],
  columns: [
    { id: 'createdAt', field: 'createdAt', label: 'mcp.tenant.createdAt', kind: 'datetime' },
    ...['clientName', 'ownerName', 'tool', 'operation', 'level', 'method', 'path', 'outcome'].map(
      (field) => ({ id: field, field, label: `mcp.tenant.${field}`, translateValue: false }),
    ),
    { id: 'status', field: 'status', label: 'mcp.tenant.status', kind: 'number' },
    { id: 'durationMs', field: 'durationMs', label: 'mcp.tenant.durationMs', kind: 'number' },
  ],
});

@Component({
  selector: 'app-mcp-calls',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class McpCallsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
