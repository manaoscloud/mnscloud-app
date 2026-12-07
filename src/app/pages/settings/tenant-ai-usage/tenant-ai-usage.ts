import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

import { aiUsageConfig } from '../ai-usage/ai-usage';
const config = defineCrud({
  ...aiUsageConfig,
  endpoint: 'ai/usage',
  pageTitle: 'tenantAi.usage',
  pageDescription: 'tenantAi.usageHelp',
  columns: aiUsageConfig.columns.filter((column) => column.id !== 'tenant'),
});

@Component({
  selector: 'app-tenant-ai-usage',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class TenantAiUsagePage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
