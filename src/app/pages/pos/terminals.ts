import { Component, inject } from '@angular/core';
import { hasEffectivePermission } from '../../core/guards/permission.guard';
import { AuthService } from '../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudFilters,
  ConfigurableCrudListParams,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { showHrSecret } from '../hr/hr-crud-shared';

let canActivateDevice: (() => boolean) | null = null;
let activateDevice: ((row: ConfigurableCrudRecord) => Promise<void>) | null = null;

export const POS_PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'pix', label: 'Pix' },
  { value: 'card_credit', label: 'Credit card' },
  { value: 'card_debit', label: 'Debit card' },
  { value: 'voucher', label: 'Voucher' },
  { value: 'other', label: 'Other' },
];

const config = defineCrud({
  endpoint: 'pos/terminals',
  uuidField: 'PtmUUID',
  pageTitle: 'POS terminals',
  pageDescription:
    'Cash registers of the point of sale with their establishment, stock location, price list and payment methods.',
  createTitle: 'New POS terminal',
  editTitle: 'Edit POS terminal',
  bulkDelete: 'per-row',
  serverSidePagination: true,
  initialValues: {
    status: 1,
    name: '',
    companyUUID: '',
    locationUUID: '',
    priceListUUID: '',
    customerUUID: '',
    paymentMethods: ['cash', 'pix', 'card_credit', 'card_debit'],
    maxDiscountPercent: 0,
    offlineEnabled: 0,
    revision: null,
    notes: '',
  },
  columns: [
    { id: 'name', label: 'Name', field: 'PtmName', uuidField: 'PtmUUID', kind: 'identity' },
    { id: 'company', label: 'Company', field: 'CompanyName' },
    { id: 'location', label: 'Stock location', field: 'StockLocationName' },
    { id: 'priceList', label: 'Price list', field: 'PriceListName' },
    { id: 'activated', label: 'Activated', field: 'Activated', kind: 'boolean' },
    { id: 'device', label: 'Device', field: 'DeviceName' },
    { id: 'platform', label: 'Platform', field: 'DevicePlatform' },
    { id: 'seen', label: 'Last contact', field: 'DeviceLastSeenAt', kind: 'datetime' },
    { id: 'session', label: 'Open register', field: 'OpenSessionUUID', kind: 'boolean' },
    { id: 'offline', label: 'Offline sales', field: 'PtmOfflineEnabled', kind: 'boolean' },
    {
      id: 'fiscalOffline',
      label: 'Offline NFC-e',
      field: 'PtmFiscalOffline',
      kind: 'boolean',
      optional: true,
    },
    { id: 'status', label: 'Status', field: 'PtmStatus', kind: 'status' },
  ],
  fields: [
    { key: 'status', source: 'PtmStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'name', source: 'PtmName', label: 'Name', required: true, span: 1 },
    {
      key: 'maxDiscountPercent',
      source: 'PtmMaxDiscountPercent',
      label: 'Maximum discount (%)',
      type: 'number',
      help: 'Line discount the operator may give without authorization; the server checks it.',
      span: 1,
    },
    {
      key: 'companyUUID',
      source: 'RegCompanyRcoUUID',
      label: 'Company',
      type: 'search-select',
      required: true,
      help: 'Establishment that sells through this terminal and issues its fiscal documents.',
      remoteLookup: {
        endpoint: 'registry/companies',
        uuidField: 'CompanyUUID',
        labelField: 'Name',
        descriptionField: 'Document',
        selectedLabelField: 'CompanyName',
      },
    },
    {
      key: 'locationUUID',
      source: 'StockLocationStlUUID',
      label: 'Stock location',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'stock/locations?status=1',
        uuidField: 'StlUUID',
        labelField: 'StlName',
        selectedLabelField: 'StockLocationName',
      },
    },
    {
      key: 'priceListUUID',
      source: 'SalePriceListSplUUID',
      label: 'Price list',
      type: 'search-select',
      help: 'Empty uses the best valid price list, then the base price of each item.',
      remoteLookup: {
        endpoint: 'sale/price-lists?status=1',
        uuidField: 'SplUUID',
        labelField: 'SplName',
        selectedLabelField: 'PriceListName',
      },
    },
    {
      key: 'customerUUID',
      source: 'RegCustomerRcuUUID',
      label: 'Default customer',
      type: 'search-select',
      help: 'Empty uses the walk-in customer (CONSUMIDOR FINAL), created once.',
      remoteLookup: {
        endpoint: 'registry/customers',
        searchParam: 'q',
        uuidField: 'CustomerUUID',
        labelField: 'Name',
        selectedLabelField: 'CustomerName',
      },
    },
    {
      key: 'paymentMethods',
      source: 'PtmPaymentMethods',
      label: 'Payment methods',
      type: 'checkbox-group',
      options: POS_PAYMENT_METHODS,
      required: true,
      fromRecord: (value) =>
        String(value ?? '')
          .split(',')
          .filter(Boolean),
      span: 2,
    },
    {
      key: 'offlineEnabled',
      source: 'PtmOfflineEnabled',
      label: 'Offline sales',
      type: 'select',
      options: [
        { value: 0, label: 'Online only' },
        { value: 1, label: 'Allowed on installed apps' },
      ],
      fromRecord: (value) => Number(value ?? 0),
      help: 'Installed apps keep selling without internet within their offline authorization; the web version is always online.',
    },
    { key: 'revision', source: 'PtmRevision', label: 'Revision', hidden: true },
    {
      key: 'notes',
      source: 'PtmNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  rowActions: [
    {
      key: 'activate-device',
      label: 'Activate device',
      icon: 'qr_code_2',
      tooltip: 'Generates a one-time code that links a device to this terminal.',
      visible: (row) => Number(row['PtmStatus']) === 1 && (canActivateDevice?.() ?? false),
      run: (row) => activateDevice?.(row),
    },
    {
      key: 'fiscal-offline-on',
      label: 'Enable offline NFC-e',
      icon: 'receipt_long',
      visible: (row) =>
        Number(row['PtmOfflineEnabled']) === 1 && Number(row['PtmFiscalOffline']) !== 1,
      request: {
        method: 'post',
        endpoint: (row) => `pos/terminals/${row['PtmUUID']}/fiscal-offline`,
        body: () => ({ enabled: 1 }),
        successMessage: 'Offline NFC-e enabled for the terminal.',
        confirm: {
          title: 'Enable offline NFC-e',
          message:
            'The installed device of this register will receive the A1 certificate key and the CSC (audited) and sign NFC-e in contingency with its own number range. Create the offline series of the register in Fiscal › Series.',
          confirmLabel: 'Enable',
        },
      },
    },
    {
      key: 'fiscal-offline-off',
      label: 'Disable offline NFC-e',
      icon: 'block',
      visible: (row) => Number(row['PtmFiscalOffline']) === 1,
      request: {
        method: 'post',
        endpoint: (row) => `pos/terminals/${row['PtmUUID']}/fiscal-offline`,
        body: () => ({ enabled: 0 }),
        successMessage:
          'Offline NFC-e disabled; the device wipes its fiscal credentials at the next sync.',
      },
    },
  ],
  payload: (values, editing) => ({
    ...(editing ? { revision: Number(values['revision']) } : {}),
    name: values['name'],
    companyUUID: values['companyUUID'],
    locationUUID: values['locationUUID'],
    priceListUUID: values['priceListUUID'] || null,
    customerUUID: values['customerUUID'] || null,
    paymentMethods: Array.isArray(values['paymentMethods'])
      ? (values['paymentMethods'] as string[]).join(',')
      : values['paymentMethods'],
    maxDiscountPercent: Number(values['maxDiscountPercent'] ?? 0),
    offlineEnabled: Number(values['offlineEnabled'] ?? 0),
    status: Number(values['status'] ?? 1),
    notes: String(values['notes'] ?? '').trim() || null,
  }),
});

@Component({
  selector: 'app-pos-terminals',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class PosTerminalsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
    const auth = inject(AuthService);
    canActivateDevice = () =>
      hasEffectivePermission(
        auth.user()?.permissions ?? [],
        'tenant.pos.terminals.activation.write',
      );
    activateDevice = async (row) => {
      try {
        const response = await this.api.post<{
          data?: { ActivationCode?: string; ExpiresAt?: string };
        }>(`pos/terminals/${row['PtmUUID']}/activation`, {});
        const item = response?.data ?? {};
        showHrSecret(
          this.dialog,
          'Activation code',
          'Type this code in the POS of the device within 15 minutes. It works once; a new code replaces it.',
          [
            {
              label: 'Terminal',
              value: typeof row['PtmName'] === 'string' ? row['PtmName'] : '',
              translate: false,
            },
            { label: 'Expires at', value: item.ExpiresAt ?? '', kind: 'datetime' },
          ],
          item.ActivationCode ?? '',
        );
      } catch (error) {
        this.snack.error(
          this.t(this.errorMessage(error) || 'Failed to create the activation code.'),
        );
      }
    };
  }

  protected override async fetchItems(
    filters: ConfigurableCrudFilters | ConfigurableCrudListParams,
    abortSignal?: AbortSignal,
  ): Promise<ConfigurableCrudRecord[]> {
    const rows = await super.fetchItems(filters, abortSignal);
    return Promise.all(
      rows.map(async (row) => {
        // Suspended devices still occupy the terminal until revoked. Both queries are bounded;
        // revoked history cannot hide the current device behind a page boundary.
        const devices = await Promise.all(
          ['active', 'suspect'].map(async (status) => {
            const params = new URLSearchParams({
              terminalUUID: String(row['PtmUUID']),
              status,
              limit: '1',
              offset: '0',
            });
            const response = await this.api.get<{ data: { items: ConfigurableCrudRecord[] } }>(
              `pos/devices?${params}`,
            );
            return response.data.items[0];
          }),
        );
        if (abortSignal?.aborted)
          throw new DOMException('List request no longer current', 'AbortError');
        const device = devices.find(Boolean);
        return {
          ...row,
          Activated: Boolean(device),
          DeviceName: device?.['SdvName'],
          DevicePlatform: device?.['SdvPlatform'],
          DeviceLastSeenAt: device?.['SdvLastSeenAt'],
        };
      }),
    );
  }
}
