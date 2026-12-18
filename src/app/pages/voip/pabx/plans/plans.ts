import { Component } from '@angular/core';

import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';

const STATUS_OPTIONS: ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function config(): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'voip/pabx/plans',
    uuidField: 'VpkUUID',
    pageTitle: 'voipPabx.plans.title',
    pageDescription: 'voipPabx.plans.description',
    createTitle: 'voipPabx.plans.newTitle',
    editTitle: 'voipPabx.plans.editTitle',
    dialogDescription: 'voipPabx.plans.dialogDescription',
    searchPlaceholder: 'Search',
    emptyLabel: 'voipPabx.plans.empty',
    deleteTitle: 'voipPabx.plans.deleteTitle',
    deleteMessage: 'voipPabx.plans.deleteMessage',
    savedMessage: 'voipPabx.plans.saved',
    deletedMessage: 'voipPabx.plans.deleted',
    deleteFailedMessage: 'voipPabx.plans.deleteFailed',
    statusMode: 'number',
    activeValue: 1,
    inactiveValue: 0,
    statusOptions: STATUS_OPTIONS,
    // crud-bulk-delete-exempt: PABX plans API exposes single-record delete only.
    bulkDelete: false,
    editRevisionField: 'revision',
    deletePayload: (row) => ({ revision: Number(row['VpkRevision']) }),
    quickCreateLabelField: 'VpkName',
    initialValues: {
      isActive: 1,
      name: '',
      description: '',
      serverUUID: '',
      dialPlanUUID: '',
      extensionsLimit: 10,
    },
    columns: [
      { id: 'name', field: 'VpkName', label: 'Name', kind: 'identity', uuidField: 'VpkUUID' },
      {
        id: 'server',
        field: 'ServerName',
        label: 'Server',
        kind: 'related',
        uuidField: 'VoipPabxServerVpsUUID',
        lookupKey: 'serverUUID',
      },
      {
        id: 'dialPlan',
        field: 'DialPlanName',
        label: 'Dial Plan',
        kind: 'related',
        uuidField: 'VoipPabxDialPlanVdpUUID',
        lookupKey: 'dialPlanUUID',
      },
      {
        id: 'extensionsLimit',
        field: 'VpkExtensionsLimit',
        label: 'voipPabx.extensionsLimit',
        kind: 'number',
      },
      { id: 'status', field: 'VpkIsActive', label: 'Status', kind: 'status' },
    ],
    fields: [
      {
        key: 'isActive',
        source: 'VpkIsActive',
        payloadKey: 'isActive',
        label: 'Status',
        type: 'status',
        span: 1,
      },
      {
        key: 'name',
        source: 'VpkName',
        payloadKey: 'name',
        label: 'Name',
        required: true,
        span: 1,
      },
      {
        key: 'serverUUID',
        source: 'VoipPabxServerVpsUUID',
        payloadKey: 'serverUUID',
        label: 'Server',
        type: 'search-select',
        required: true,
        span: 1,
        remoteLookup: {
          endpoint: 'voip/pabx/servers?status=1',
          uuidField: 'VpsUUID',
          labelField: 'VpsName',
          selectedLabelField: 'ServerName',
          descriptionField: 'VpsEngine',
        },
      },
      {
        key: 'dialPlanUUID',
        source: 'VoipPabxDialPlanVdpUUID',
        payloadKey: 'dialPlanUUID',
        label: 'Dial Plan',
        type: 'search-select',
        required: true,
        span: 1,
        remoteLookup: {
          endpoint: 'voip/pabx/dial-plans?status=1',
          uuidField: 'uuid',
          labelField: 'name',
          selectedLabelField: 'DialPlanName',
        },
      },
      {
        key: 'extensionsLimit',
        source: 'VpkExtensionsLimit',
        payloadKey: 'extensionsLimit',
        label: 'voipPabx.extensionsLimit',
        type: 'number',
        required: true,
        span: 1,
        help: 'voipPabx.plans.extensionsLimitHelp',
      },
      // business-description: commercial plan summary shown to the tenant when building offers.
      {
        key: 'description',
        source: 'VpkDescription',
        payloadKey: 'description',
        label: 'Description',
        type: 'textarea',
        span: 4,
      },
      { key: 'revision', source: 'VpkRevision', label: 'documents.revision', hidden: true },
    ],
  });
}

@Component({
  selector: 'app-voip-pabx-plans',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class VoipPabxPlansPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config());
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...payload,
      isActive: Number(payload['isActive']) === 1,
      extensionsLimit: Number(payload['extensionsLimit']),
      description: text(payload['description']) ?? null,
    };
  }
}
