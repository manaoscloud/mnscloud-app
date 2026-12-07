import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import { READ_ONLY_LOG_CRUD } from '../platform-provider-crud';
import { POLICY_MODE_OPTIONS } from '../tenant-ai/tenant-ai.service';
const config = defineCrud({
  endpoint: 'system/ai/tenant-keys',
  uuidField: 'TenantUUID',
  pageTitle: 'tenantAi.overview',
  pageDescription: 'tenantAi.overviewHelp',
  ...READ_ONLY_LOG_CRUD,
  searchEnabled: false,
  columns: [
    {
      id: 'tenant',
      field: 'TenantName',
      label: 'Tenant',
      kind: 'identity',
      detail: (row) => String(row['TenantUUID']),
    },
    {
      id: 'mode',
      field: 'Mode',
      label: 'tenantAi.mode',
      options: POLICY_MODE_OPTIONS,
      translateValue: true,
    },
    { id: 'fallback', field: 'FallbackOnError', label: 'tenantAi.fallback', kind: 'boolean' },
    { id: 'providers', field: 'ProvidersCount', label: 'tenantAi.providers', kind: 'number' },
    { id: 'failed', field: 'FailedProviders', label: 'tenantAi.failures', kind: 'number' },
    { id: 'calls', field: 'TenantCallsLast30Days', label: 'tenantAi.calls30', kind: 'number' },
  ],
  fields: [],
});

@Component({
  selector: 'app-ai-tenant-keys',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class AiTenantKeysPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
