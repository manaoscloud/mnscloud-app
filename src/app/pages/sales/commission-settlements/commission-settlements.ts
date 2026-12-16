import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { sellerField, sellerFilter, commissionError } from '../commission-shared';

const ENDPOINT = 'sale/commission-settlements';
const statuses = [
  { value: 'draft', label: 'Draft' },
  { value: 'approved', label: 'Approved' },
  { value: 'canceled', label: 'Canceled' },
];

function entries(row: ConfigurableCrudRecord) {
  return defineCrud({
    endpoint: `${ENDPOINT}/${encodeURIComponent(String(row['ScyUUID']))}/entries`,
    uuidField: 'SceUUID',
    pageTitle: 'Commission entries',
    pageDescription: 'Snapshot of sale items and reversals included in this settlement.',
    canCreate: false,
    canEdit: false,
    canDelete: false,
    // crud-bulk-delete-exempt: immutable settlement snapshot; cancellation belongs to the settlement.
    bulkDelete: false,
    statusFilter: false,
    searchEnabled: false,
    serverSidePagination: true,
    serverSideFiltering: true,
    fields: [],
    columns: [
      {
        id: 'sale',
        field: 'PosSalePsaUUID',
        label: 'Sale',
        kind: 'identity',
        uuidField: 'SceUUID',
      },
      { id: 'item', field: 'PosSaleItemPsiUUID', label: 'Sale item' },
      { id: 'product', field: 'SaleProductSprUUID', label: 'Product' },
      {
        id: 'kind',
        field: 'SceKind',
        label: 'Kind',
        value: (r, t) => t(r['SceKind'] === 'reversal' ? 'Reversal' : 'Sale'),
      },
      {
        id: 'base',
        field: 'SceBase',
        label: 'Commission base',
        kind: 'number',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      {
        id: 'percent',
        field: 'ScePercent',
        label: 'Commission (%)',
        kind: 'number',
        maximumFractionDigits: 4,
      },
      {
        id: 'commission',
        field: 'SceCommission',
        label: 'Commission',
        kind: 'number',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      { id: 'rule', field: 'SaleCommissionRuleScmUUID', label: 'Commission rule', optional: true },
    ],
  });
}

const config = defineCrud({
  endpoint: ENDPOINT,
  createEndpoint: `${ENDPOINT}/generate`,
  uuidField: 'ScyUUID',
  pageTitle: 'Commission settlements',
  pageDescription:
    'Generate, review and approve seller commissions for paid sales, including later cancellation reversals.',
  createTitle: 'Generate settlement',
  createLabel: 'action.settleShort',
  createTooltip: 'Generate settlement',
  savedMessage: 'Commission settlements generated.',
  dialogDescription:
    'Choose an inclusive period. Leave the seller empty to generate drafts for all active sellers.',
  canEdit: false,
  canDelete: false,
  // crud-bulk-delete-exempt: settlements are canceled individually with their revision.
  bulkDelete: false,
  initialPageSize: 5,
  serverSidePagination: true,
  serverSideFiltering: true,
  searchEnabled: false,
  statusMode: 'string',
  activeValue: 'draft',
  inactiveValue: 'canceled',
  statusOptions: statuses,
  listFilters: [
    sellerFilter,
    { key: 'from', label: 'Period from', type: 'text', placeholder: 'YYYY-MM-DD', span: 1 },
    { key: 'until', label: 'Period until', type: 'text', placeholder: 'YYYY-MM-DD', span: 1 },
  ],
  initialValues: { sellerUUID: '', from: '', until: '' },
  fields: [
    { ...sellerField, help: 'Leave empty for all active sellers.' },
    { key: 'from', label: 'Period from', type: 'date', required: true, span: 1 },
    { key: 'until', label: 'Period until', type: 'date', required: true, span: 1 },
  ],
  columns: [
    {
      id: 'seller',
      field: 'SaleSellerSslUUID',
      label: 'Seller',
      kind: 'identity',
      uuidField: 'ScyUUID',
    },
    { id: 'from', field: 'ScyPeriodFrom', label: 'Period from' },
    { id: 'until', field: 'ScyPeriodUntil', label: 'Period until' },
    {
      id: 'status',
      field: 'ScyStatus',
      label: 'Status',
      value: (r, t) => t(statuses.find((s) => s.value === r['ScyStatus'])?.label ?? ''),
    },
    {
      id: 'base',
      field: 'ScyBaseTotal',
      label: 'Commission base',
      kind: 'number',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
    {
      id: 'commission',
      field: 'ScyCommissionTotal',
      label: 'Commission',
      kind: 'number',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
    { id: 'count', field: 'ScyEntryCount', label: 'Entries', kind: 'number', rowAction: 'entries' },
    {
      id: 'approved',
      field: 'ScyApprovedAt',
      label: 'Approved at',
      kind: 'datetime',
      optional: true,
    },
  ],
  rowActions: [
    { key: 'entries', label: 'Commission entries', icon: 'list_alt', collection: entries },
    {
      key: 'approve',
      label: 'Approve',
      icon: 'check_circle',
      visible: (r) => r['ScyStatus'] === 'draft',
    },
    {
      key: 'cancel',
      label: 'Cancel settlement',
      icon: 'cancel',
      visible: (r) => r['ScyStatus'] === 'draft',
    },
    { key: 'export', label: 'Export CSV', icon: 'download' },
  ],
  payload: (v) => ({ sellerUUID: v['sellerUUID'] || null, from: v['from'], until: v['until'] }),
});

@Component({
  selector: 'app-commission-settlements',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleCommissionSettlementsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly auth = inject(AuthService);
  private actionPending = false;

  constructor() {
    super({
      ...config,
      canCreate: hasEffectivePermission(
        inject(AuthService).user()?.permissions ?? [],
        'tenant.sale.commission-settlements.write',
      ),
    });
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    return super.rowActions(row).filter((action) => this.allowed(action.key));
  }

  private allowed(action: string): boolean {
    const permission = action === 'cancel' ? 'write' : action === 'entries' ? 'read' : action;
    return hasEffectivePermission(
      this.auth.user()?.permissions ?? [],
      `tenant.sale.commission-settlements.${permission}`,
    );
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (!this.allowed(action.key) || this.actionPending) return;
    if (action.key === 'entries') return super.handleRowAction(action, row);
    const uuid = this.recordUUID(row);
    if (!uuid) return;
    this.actionPending = true;
    try {
      if (action.key === 'export') {
        const blob = await this.api.getBlob(`${ENDPOINT}/${encodeURIComponent(uuid)}/export`);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `commission-${uuid}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (row['ScyStatus'] !== 'draft' || !['approve', 'cancel'].includes(action.key)) return;
      const approving = action.key === 'approve';
      const confirmed = await this.confirmAction(
        approving ? 'Approve settlement' : 'Cancel settlement',
        approving
          ? 'Approve and seal this settlement? Its entries can no longer be changed.'
          : 'Cancel this draft and retire its entries?',
        approving ? 'Approve' : 'Cancel settlement',
      );
      if (!confirmed) return;
      await this.api.post(`${ENDPOINT}/${encodeURIComponent(uuid)}/${action.key}`, {
        revision: Number(row['ScyRevision']),
      });
      this.snack.success(this.t(approving ? 'Settlement approved.' : 'Settlement canceled.'));
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
      this.refreshList();
    } finally {
      this.actionPending = false;
    }
  }

  protected override validatePayload(v: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(v)) return false;
    return String(v['from']) > String(v['until'])
      ? this.rejectField('until', 'The end date must not precede the start date.')
      : true;
  }

  protected override errorMessage(error: unknown): string {
    return commissionError(error) || super.errorMessage(error);
  }
}
