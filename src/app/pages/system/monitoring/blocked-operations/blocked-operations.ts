import { Component } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';

/** Meaning of the error codes that leave an operation blocked (ProcMessagingOperationRecover). */
const ERROR_MEANINGS: Record<string, string> = {
  OPERATION_DEADLINE_EXCEEDED: 'Deadline passed after the effect started',
  EXECUTION_OUTCOME_UNCERTAIN: 'Worker stopped during the effect; outcome unknown',
};

/** Operation UUIDs of the heads that hold later operations of their resource (API `headUUIDs`). */
function headUUIDs(row: ConfigurableCrudRecord): string[] {
  const value = row['headUUIDs'];
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

/**
 * Read-only platform view of blocked messaging operations (the dispatcher's "Needs attention"
 * alert), grouped by queue, action and error code, with the blocked heads that hold later
 * operations of the same resource (FIFO head of line). No reprocessing or cleanup here.
 */
const config = defineCrud({
  endpoint: 'system/messaging/operations/blocked-summary',
  uuidField: 'key',
  pageTitle: 'Blocked operations',
  pageDescription:
    'Asynchronous operations that stopped in the blocked state, by queue, action and error code. Read only: nothing is reprocessed or removed here.',
  createTitle: 'Blocked operations',
  searchPlaceholder: 'Search',
  emptyLabel: 'No blocked operations.',
  canCreate: false,
  canEdit: false,
  canDelete: false,
  statusFilter: false,
  initialValues: {},
  fields: [],
  columns: [
    { id: 'queueName', label: 'Queue', field: 'queueName', translateValue: false },
    { id: 'action', label: 'Action', field: 'action', translateValue: false },
    { id: 'errorCode', label: 'Error code', field: 'errorCode', translateValue: false },
    {
      id: 'meaning',
      label: 'Meaning',
      value: (row, translate) => {
        const meaning = ERROR_MEANINGS[String(row['errorCode'] ?? '')];
        return meaning ? translate(meaning) : '-';
      },
    },
    { id: 'blockedCount', label: 'Blocked', field: 'blockedCount', translateValue: false },
    { id: 'tenantCount', label: 'Tenants', field: 'tenantCount', translateValue: false },
    {
      id: 'platformCount',
      label: 'Without tenant',
      field: 'platformCount',
      translateValue: false,
    },
    {
      id: 'headCount',
      label: 'Blocking heads',
      field: 'headCount',
      translateValue: false,
      headerTooltip:
        'Blocked operations that hold later operations of the same resource (first in its queue order).',
    },
    {
      id: 'waitingCount',
      label: 'Waiting behind',
      field: 'waitingCount',
      translateValue: false,
    },
    {
      id: 'headUUIDs',
      label: 'Head operations',
      value: (row) => headUUIDs(row).join(', '),
      emptyValue: '-',
      copyable: true,
      width: 'md',
      headerTooltip: 'Operation UUIDs of the blocking heads, oldest first (at most 20).',
    },
    { id: 'maxAttemptCount', label: 'Attempts', field: 'maxAttemptCount', translateValue: false },
    { id: 'oldestCreatedAt', label: 'Oldest', kind: 'datetime', field: 'oldestCreatedAt' },
    { id: 'newestCreatedAt', label: 'Newest', kind: 'datetime', field: 'newestCreatedAt' },
    { id: 'lastUpdatedAt', label: 'Last update', kind: 'datetime', field: 'lastUpdatedAt' },
  ],
});

@Component({
  selector: 'app-system-monitoring-blocked-operations',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SystemMonitoringBlockedOperationsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
