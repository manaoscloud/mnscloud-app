import { crmRecordColumn, crmOperatorFilter } from '../crm-table-fields';
import { crmWorkspaceField, crmWorkspaceFilter, crmWorkspaceColumn } from '../crm-workspace-fields';
import {
  economicClassificationFilters,
  industryReferenceColumn,
} from '../../../shared/registry/economic-classification';
import { companyLookupButton } from '../../../shared/data-lookup/company-lookup';
import { CRM_OPTIONS } from '../crm-options';
import { crmPayload } from '../crm-input';
import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { crmActions } from '../crm-actions';
const config = defineCrud({
  endpoint: 'crm/accounts',
  uuidField: 'CacUUID',
  pageTitle: 'crm.title.accounts',
  pageDescription: 'crm.description.accounts',
  initialValues: {
    CrmWorkspaceCwsUUID: null,
    CacName: '',
    CacType: 'company',
    CacDocument: '',
    RegIndustryRinUUID: '',
    CacOccupation: '',
    CacCity: '',
    CacState: '',
    notes: '',
    CacStatus: 1,
    AssignedUserUsrUUID: '',
  },
  fields: [
    {
      key: 'CacStatus',
      source: 'CacStatus',
      label: 'crm.field.Status',
      span: 1,
      required: true,
      type: 'status',
    },
    crmWorkspaceField,
    {
      key: 'AssignedUserUsrUUID',
      source: 'AssignedUserUsrUUID',
      label: 'crm.field.AssignedUserUsrUUID',
      span: 1,
      required: false,
      type: 'search-select',
      remoteLookup: {
        endpoint: 'crm/members',
        uuidField: 'UsrUUID',
        labelField: 'UsrName',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'Assignment selects existing tenant members; membership is managed through the canonical tenant invitation flow.',
    },
    {
      key: 'CacType',
      source: 'CacType',
      label: 'crm.field.Type',
      span: 1,
      breakBefore: true,
      required: true,
      type: 'select',
      translateOptions: true,
      options: CRM_OPTIONS.accountTypes,
    },
    {
      key: 'CacDocument',
      source: 'CacDocument',
      label: 'crm.field.Document',
      span: 1,
      required: false,
      type: 'text',
      suffixButtons: [
        companyLookupButton({
          feature: 'crm.account',
          documentKey: 'CacDocument',
          typeKey: 'CacType',
          nameKey: 'CacName',
          address: {
            zip: '',
            street: '',
            number: '',
            complement: '',
            district: '',
            city: 'CacCity',
            state: 'CacState',
          },
        }),
      ],
    },
    // wide-field: Name span-2 on the Registro tab, user decision 2026-11-25
    {
      key: 'CacName',
      source: 'CacName',
      label: 'crm.field.Name',
      span: 2,
      wideField: true,
      required: true,
      type: 'text',
    },
    {
      key: 'CacOccupation',
      source: 'CacOccupation',
      label: 'crm.field.Occupation',
      span: 1,
      breakBefore: true,
      required: false,
      type: 'text',
    },
    // wide-field: Industry span-2 on the Registro tab, user decision 2026-11-25
    {
      key: 'RegIndustryRinUUID',
      source: 'RegIndustryRinUUID',
      label: 'registry.economy.industries',
      span: 2,
      wideField: true,
      type: 'search-select',
      remoteLookup: {
        endpoint: 'registry/industries',
        uuidField: 'RinUUID',
        labelField: 'RinName',
        descriptionField: 'SectorName',
        selectedLabelField: 'RegIndustryRinUUIDName',
      },
    },
    {
      key: 'CacCity',
      source: 'CacCity',
      label: 'crm.field.City',
      span: 1,
      required: false,
      type: 'text',
      tab: 'address',
    },
    {
      key: 'CacState',
      source: 'CacState',
      label: 'crm.field.RegionState',
      span: 1,
      required: false,
      type: 'text',
      tab: 'address',
    },
    {
      key: 'notes',
      source: 'CacNotes',
      label: 'Notes',
      span: 4,
      required: false,
      type: 'textarea',
      payloadKey: 'CacNotes',
      tab: 'notes',
      rows: 4,
    },
    { key: 'CacRevision', source: 'CacRevision', label: 'crm.field.Revision', hidden: true },
  ],
  columns: [
    crmWorkspaceColumn,
    industryReferenceColumn(),
    crmRecordColumn('CacName', 'crm.field.Name', 'identity'),
    crmRecordColumn('CacDocument', 'crm.field.Document'),
    crmRecordColumn('CacState', 'crm.field.RegionState'),
    crmRecordColumn('CacStatus', 'crm.field.Status', 'status'),
  ],
  listFilters: [
    crmWorkspaceFilter,
    ...economicClassificationFilters(),
    crmOperatorFilter,
    {
      key: 'CacType',
      paramKey: 'CacType',
      label: 'crm.field.Type',
      type: 'select',
      translateOptions: true,
      options: CRM_OPTIONS.accountTypes,
      span: 1,
    },
  ],
  serverSidePagination: true,
  // crud-bulk-delete-exempt: CRM deletion keeps per-record confirmation (app.md, CRM form baseline).
  bulkDelete: false,
  quickCreateLabelField: 'CacName',
  payload: (values, editing) =>
    crmPayload(values, editing, 'CacRevision', ['CacStatus', 'CacRevision'], []),
  rowActions: crmActions('accounts'),
});
@Component({
  selector: 'app-crm-accounts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class CrmAccountPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
