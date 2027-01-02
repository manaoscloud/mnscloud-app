import { Component } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export function isoToLocalDateTime(value: unknown): string {
  if (!value) return '';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localDateTimeToIso(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const statusOptions = [
  { value: 'active', label: 'logs.statusActive' },
  { value: 'inactive', label: 'logs.statusInactive' },
] as const;

const config = defineCrud({
  endpoint: 'system/logs/cost-rates',
  uuidField: 'rateUUID',
  pageTitle: 'logs.costRates',
  pageDescription: 'logs.costRatesDescription',
  serverSidePagination: true,
  searchEnabled: false,
  statusFilter: false,
  statusMode: 'string',
  activeValue: 'active',
  inactiveValue: 'inactive',
  statusOptions,
  listResponse: (data) => {
    const value = data as { rows?: ConfigurableCrudRecord[]; total?: number } | null;
    return { items: value?.rows ?? [], total: value?.total };
  },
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
    status: 'active',
  },
  payload: (values) => ({
    effectiveFrom: localDateTimeToIso(values['effectiveFrom']),
    effectiveTo: localDateTimeToIso(values['effectiveTo']),
    currency: String(values['currency'] ?? '').trim().toUpperCase(),
    cpuCoreHourCost: Number(values['cpuCoreHourCost'] ?? 0),
    storageGiBDayCost: Number(values['storageGiBDayCost'] ?? 0),
    overheadPercent: Number(values['overheadPercent'] ?? 0),
    methodology: String(values['methodology'] ?? '').trim(),
    status: values['status'] === 'inactive' ? 'inactive' : 'active',
  }),
  fields: [
    {
      key: 'effectiveFrom',
      source: 'LcrEffectiveFrom',
      label: 'logs.effectiveFrom',
      type: 'datetime',
      required: true,
      fromRecord: (value) => isoToLocalDateTime(value),
    },
    {
      key: 'effectiveTo',
      source: 'LcrEffectiveTo',
      label: 'logs.effectiveTo',
      type: 'datetime',
      fromRecord: (value) => isoToLocalDateTime(value),
    },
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
      span: 4,
    },
    {
      key: 'status',
      source: 'LcrStatus',
      label: 'logs.status',
      type: 'select',
      options: statusOptions,
    },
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
    { id: 'status', field: 'LcrStatus', label: 'logs.status', kind: 'status' },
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
