import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const config = defineCrud({
  endpoint: 'system/logs/cost-rates',
  uuidField: 'LcrUUID',
  pageTitle: 'logs.costRates',
  pageDescription: 'logs.costRatesDescription',
  initialPageSize: 5,
  pageSizeOptions: [5, 10, 25, 50],
  initialValues: {
    effectiveFrom: '',
    effectiveTo: '',
    currency: 'BRL',
    cpuCoreHourCost: 0,
    storageGiBDayCost: 0,
    overheadPercent: 0,
    methodology: '',
    status: 1,
    revision: 1,
  },
  fields: [
    {
      key: 'effectiveFrom',
      source: 'LcrEffectiveFrom',
      label: 'logs.effectiveFrom',
      type: 'datetime',
      required: true,
    },
    { key: 'effectiveTo', source: 'LcrEffectiveTo', label: 'logs.effectiveTo', type: 'datetime' },
    { key: 'currency', source: 'LcrCurrency', label: 'logs.currency', required: true },
    {
      key: 'cpuCoreHourCost',
      source: 'LcrCpuCoreHourCost',
      label: 'logs.cpuCoreHourCost',
      type: 'number',
      required: true,
    },
    {
      key: 'storageGiBDayCost',
      source: 'LcrStorageGiBDayCost',
      label: 'logs.storageGiBDayCost',
      type: 'number',
      required: true,
    },
    {
      key: 'overheadPercent',
      source: 'LcrOverheadPercent',
      label: 'logs.overheadPercent',
      type: 'number',
      required: true,
    },
    {
      key: 'methodology',
      source: 'LcrMethodology',
      label: 'logs.methodology',
      type: 'textarea',
      rows: 3,
      span: 4,
    },
    { key: 'status', source: 'LcrStatus', label: 'Status', type: 'status' },
    { key: 'revision', source: 'LcrRevision', label: 'Revision', type: 'number', hidden: true },
  ],
  columns: [
    { id: 'from', field: 'LcrEffectiveFrom', label: 'logs.effectiveFrom', kind: 'datetime' },
    {
      id: 'to',
      field: 'LcrEffectiveTo',
      label: 'logs.effectiveTo',
      kind: 'datetime',
      optional: true,
    },
    { id: 'currency', field: 'LcrCurrency', label: 'logs.currency' },
    { id: 'cpu', field: 'LcrCpuCoreHourCost', label: 'logs.cpuCoreHourCost', kind: 'number' },
    {
      id: 'storage',
      field: 'LcrStorageGiBDayCost',
      label: 'logs.storageGiBDayCost',
      kind: 'number',
    },
    { id: 'overhead', field: 'LcrOverheadPercent', label: 'logs.overheadPercent', kind: 'number' },
    { id: 'status', field: 'LcrStatus', label: 'Status', kind: 'status' },
  ],
});

@Component({
  selector: 'app-logs-cost-rates',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class LogsCostRatesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
}
