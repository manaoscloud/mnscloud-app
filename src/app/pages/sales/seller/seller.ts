import { Component, inject } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { showHrSecret } from '../../hr/hr-crud-shared';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { showSellerPersonalAccess, SellerPersonalAccess } from './seller-personal-access';

/** Text of a scalar form or row value (objects and empty values become ''). */
function textOf(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

const ENDPOINT = 'sale/sellers';

const profiles = [
  { value: 'seller', label: 'Seller' },
  { value: 'cashier', label: 'Cashier' },
  { value: 'supervisor', label: 'Supervisor' },
];

type SellerPin = { Pin?: string };

/** PIN state of a seller row, from the flags the API returns. */
export function sellerPinState(row: Record<string, unknown>): string {
  if (Number(row['PinLocked'] ?? 0) === 1) return 'Locked';
  if (Number(row['HasPin'] ?? 0) !== 1) return 'No PIN';
  if (Number(row['PinMustChange'] ?? 0) === 1) return 'Change pending';
  return 'PIN set';
}

export function sellerPersonalAccessState(row: Record<string, unknown>): string {
  if (row['PersonalStatus'] === 'blocked') return 'seller.personalAccess.blocked';
  if (row['PersonalStatus'] !== 'active') return 'seller.personalAccess.none';
  return Number(row['PasswordMustChange']) === 1
    ? 'seller.personalAccess.changePending'
    : 'seller.personalAccess.active';
}

// Sellers sign in to the POS with their code and a PIN generated here; the PIN is shown once and
// never stored by the App.
const config = defineCrud({
  endpoint: ENDPOINT,
  uuidField: 'SaleSellerUUID',
  pageTitle: 'Sellers',
  pageDescription: 'Sellers, cashiers and supervisors who sign in to the POS with a code and PIN.',
  createTitle: 'New seller',
  editTitle: 'Edit seller',
  searchPlaceholder: 'Code or employee',
  emptyLabel: 'No sellers found.',
  bulkDelete: true,
  serverSidePagination: true,
  initialValues: {
    status: 1,
    employeeUUID: '',
    teamUUID: '',
    code: '',
    profile: 'seller',
    maxDiscountPercent: 0,
    commissionPercent: 0,
    revision: null,
    notes: '',
  },
  columns: [
    { id: 'code', label: 'Code', field: 'Code', uuidField: 'SaleSellerUUID', kind: 'identity' },
    { id: 'employee', label: 'Employee', field: 'EmployeeName' },
    { id: 'team', label: 'Team', field: 'TeamName' },
    {
      id: 'profile',
      label: 'Profile',
      field: 'Profile',
      value: (row, t) => t(profiles.find((p) => p.value === row['Profile'])?.label ?? ''),
    },
    { id: 'status', label: 'Status', field: 'Status', kind: 'status' },
    {
      id: 'pin',
      label: 'PIN',
      field: 'HasPin',
      value: (row, t) => t(sellerPinState(row)),
    },
    {
      id: 'personalAccess',
      label: 'seller.personalAccess.title',
      field: 'PersonalStatus',
      value: (row, t) => t(sellerPersonalAccessState(row)),
    },
    { id: 'lastSignIn', label: 'Last sign-in', field: 'LastSignInAt', kind: 'datetime' },
  ],
  fields: [
    { key: 'status', source: 'Status', label: 'Status', type: 'status', span: 1 },
    {
      key: 'employeeUUID',
      source: 'EmployeeUUID',
      label: 'Employee',
      type: 'search-select',
      required: true,
      remoteLookup: {
        endpoint: 'registry/employees',
        uuidField: 'EmployeeUUID',
        labelField: 'Name',
        selectedLabelField: 'EmployeeName',
      },
      quickCreate: quickCreateFor('RegEmployeeRemUUID'),
      span: 1,
    },
    {
      key: 'code',
      source: 'Code',
      label: 'Code',
      help: 'Code typed at the POS sign-in; empty generates one.',
      disabledWhen: ({ editing }) => editing,
      span: 1,
    },
    {
      key: 'profile',
      source: 'Profile',
      label: 'Profile',
      type: 'select',
      options: profiles,
      required: true,
      span: 1,
    },
    {
      key: 'maxDiscountPercent',
      source: 'MaxDiscountPercent',
      label: 'Maximum discount (%)',
      type: 'number',
      help: 'Line discount the seller may give without authorization; the server checks it.',
      span: 1,
    },
    {
      key: 'commissionPercent',
      source: 'CommissionPercent',
      label: 'Default commission (%)',
      type: 'number',
      span: 1,
    },
    { key: 'teamUUID', source: 'TeamUUID', quickCreate: quickCreateFor('SaleTeamSltUUID'), label: 'Team', type: 'search-select', span: 1, remoteLookup: { endpoint: 'sale/teams', uuidField: 'SaleTeamUUID', labelField: 'Name', selectedLabelField: 'TeamName' } },
    { key: 'revision', source: 'Revision', label: 'Revision', hidden: true },
    {
      key: 'notes',
      source: 'Notes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
      rows: 4,
    },
  ],
  rowActions: [
    { key: 'personalAccess', label: 'seller.personalAccess.create', icon: 'key' },
    {
      key: 'revokePersonalAccess',
      label: 'seller.personalAccess.revoke',
      icon: 'key_off',
      visible: (row) => ['active', 'blocked'].includes(String(row['PersonalStatus'])),
    },
    { key: 'generatePin', label: 'Generate PIN', icon: 'pin', tooltip: 'Generate PIN' },
    {
      key: 'endSessions',
      label: 'End sessions',
      icon: 'logout',
      tooltip: 'End sessions',
      visible: (row) => Number(row['ActiveSessions'] ?? 0) > 0,
    },
  ],
  payload: (values, editing) => ({
    ...(editing ? { revision: Number(values['revision']) } : {}),
    employeeUUID: values['employeeUUID'],
    teamUUID: values['teamUUID'] || null,
    ...(textOf(values['code']) ? { code: textOf(values['code']) } : {}),
    profile: values['profile'],
    maxDiscountPercent: Number(values['maxDiscountPercent'] ?? 0),
    commissionPercent: Number(values['commissionPercent'] ?? 0),
    status: Number(values['status'] ?? 1),
    notes: textOf(values['notes']) || null,
  }),
});

@Component({
  selector: 'app-sale-seller',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class SaleSellerPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly auth = inject(AuthService);
  private personalAccessBusy = false;

  constructor() {
    super(config);
  }

  private canManagePersonalAccess(): boolean {
    return hasEffectivePermission(this.auth.user()?.permissions ?? [], 'tenant.sale.sellers.write');
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    return super
      .rowActions(row)
      .filter(
        (action) =>
          !['personalAccess', 'revokePersonalAccess'].includes(action.key) ||
          this.canManagePersonalAccess(),
      );
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    const uuid = this.recordUUID(row);
    if (!uuid) return;
    if (action.key === 'personalAccess' || action.key === 'revokePersonalAccess') {
      await this.managePersonalAccess(uuid, action.key === 'revokePersonalAccess');
      return;
    }
    if (action.key === 'endSessions') {
      await this.endSessions(uuid);
      return;
    }
    if (action.key !== 'generatePin') return;
    const confirmed = await this.confirmAction(
      'Generate PIN',
      'Generate a new PIN? The previous PIN stops working immediately and the seller must change the new one at the first sign-in.',
      'Generate PIN',
    );
    if (!confirmed) return;
    try {
      const response = await this.api.post<{ data?: SellerPin }>(`${ENDPOINT}/${uuid}/pin`, {});
      this.refreshList();
      showHrSecret(
        this.dialog,
        'Seller PIN',
        'Give this PIN to the seller securely. It is used with the seller code at the POS and is not shown again; the seller changes it at the first sign-in.',
        [
          { label: 'Seller', value: textOf(row['EmployeeName']), translate: false },
          { label: 'Code', value: textOf(row['Code']), monospace: true, translate: false },
        ],
        response?.data?.Pin ?? '',
        'PIN',
      );
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'Failed to generate the PIN.'));
    }
  }

  private async managePersonalAccess(uuid: string, revoke: boolean): Promise<void> {
    if (this.personalAccessBusy || !this.canManagePersonalAccess()) return;
    this.personalAccessBusy = true;
    const action = revoke ? 'seller.personalAccess.revoke' : 'seller.personalAccess.create';
    try {
      if (
        !(await this.confirmAction(
          action,
          revoke ? 'seller.personalAccess.revokeConfirm' : 'seller.personalAccess.createConfirm',
          action,
        ))
      )
        return;
      const endpoint = `${ENDPOINT}/${uuid}/personal-access`;
      if (revoke) {
        await this.api.delete(endpoint);
        this.snack.success(this.t('seller.personalAccess.revoked'));
      } else {
        const response = await this.api.post<{ data?: SellerPersonalAccess }>(endpoint, {});
        showSellerPersonalAccess(this.dialog, response?.data ?? {});
      }
      this.refreshList();
    } catch (error) {
      this.snack.error(
        this.t(
          this.errorMessage(error) ||
            (revoke ? 'seller.personalAccess.revokeFailed' : 'seller.personalAccess.createFailed'),
        ),
      );
    } finally {
      this.personalAccessBusy = false;
    }
  }

  private async endSessions(uuid: string): Promise<void> {
    const confirmed = await this.confirmAction(
      'End sessions',
      'seller.personalAccess.endSessionsConfirm',
      'End sessions',
    );
    if (!confirmed) return;
    try {
      await this.api.post(`${ENDPOINT}/${uuid}/sessions/revoke`, {});
      this.snack.success(this.t('Seller sessions ended.'));
      this.refreshList();
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error) || 'Failed to end the sessions.'));
    }
  }
}
