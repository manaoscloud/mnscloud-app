import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  resaleAccountCrud,
  resaleAccountFields,
  conventionalResaleAccountRowActions,
} from '../../../shared/crud/configurable-crud/account-resale-actions';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { ApiService } from '../../../services/api.service';
import { ispAccountIdentityAction } from './identity-action';

const ISP_BRAND_LOGO_URL = /^https:\/\/\S+$/i;
const ISP_BRAND_PRIMARY_COLOR = /^#[0-9a-f]{6}$/i;
const NON_NOTICE_CHANNEL_KINDS = new Set(['email', 'internal']);

export type IspAccountBrandField = 'brandName' | 'brandLogoUrl' | 'brandPrimaryColor';

export function ispAccountBrandValidationError(
  values: ConfigurableCrudRecord,
): { field: IspAccountBrandField; message: string } | null {
  const text = (key: IspAccountBrandField) => String(values[key] ?? '').trim();
  const name = text('brandName');
  if (name.length > 120) return { field: 'brandName', message: 'ispAccount.brandNameTooLong' };
  const logoUrl = text('brandLogoUrl');
  if (logoUrl && (!ISP_BRAND_LOGO_URL.test(logoUrl) || logoUrl.length > 500)) {
    return { field: 'brandLogoUrl', message: 'ispAccount.invalidBrandLogoUrl' };
  }
  const primaryColor = text('brandPrimaryColor');
  if (primaryColor && !ISP_BRAND_PRIMARY_COLOR.test(primaryColor)) {
    return { field: 'brandPrimaryColor', message: 'ispAccount.invalidBrandPrimaryColor' };
  }
  return null;
}

const ISP_FINANCIAL_PAGES = [
  [
    'financial/receivables',
    'nav.financial.receivables',
    'receipt_long',
    'tenant.financial.receivables.read',
  ],
  [
    'financial/payment-charges',
    'nav.financial.payment-charges',
    'qr_code_2',
    'tenant.financial.payment-charges.read',
  ],
  [
    'financial/gateway-accounts',
    'nav.financial.gateway-accounts',
    'credit_card',
    'tenant.financial.gateway-accounts.read',
  ],
] as const;

const accountFields = resaleAccountFields({
  statusField: 'IanStatus',
  nameField: 'IanName',
  notesField: 'IanNotes',
  revField: 'IanRevision',
  statusDisabledWhen: ({ editing, values }) => editing && Number(values['IanIsLegacy']) === 1,
});

export const ISP_ACCOUNTS_CONFIG = defineCrud({
  ...resaleAccountCrud({
    endpoint: 'isp/accounts',
    prefix: 'Ian',
    i18n: 'ispAccount',
    pageTitle: 'ispAccount.title',
    pageDescription: 'ispAccount.description',
    createTitle: 'ispAccount.create',
    editTitle: 'ispAccount.edit',
  }),
  pageTitle: 'ispAccount.title',
  pageDescription: 'ispAccount.description',
  bulkDelete: 'per-row',
  canDeleteRow: (row) => row['IanKind'] === 'customer',
  initialValues: {
    workspaceUUID: null,
    name: '',
    notes: '',
    status: 1,
    brandName: '',
    brandLogoUrl: '',
    brandPrimaryColor: '',
    contractTemplateUUID: null,
    noticeChannelConnectionUUID: null,
  },
  payload: (values, editing) => {
    const payload: Record<string, unknown> = {
      name: values['name'],
      notes: String(values['notes'] ?? '').trim() || null,
      status: Number(values['status'] ?? 1) === 0 ? 0 : 1,
      anatelGrant: String(values['anatelGrant'] ?? '').trim() || null,
      hqIbgeCode: String(values['hqIbgeCode'] ?? '').trim() || null,
      brandName: String(values['brandName'] ?? '').trim() || null,
      brandLogoUrl: String(values['brandLogoUrl'] ?? '').trim() || null,
      brandPrimaryColor:
        String(values['brandPrimaryColor'] ?? '')
          .trim()
          .toUpperCase() || null,
      contractTemplateUUID: String(values['contractTemplateUUID'] ?? '').trim() || null,
      noticeChannelConnectionUUID:
        String(values['noticeChannelConnectionUUID'] ?? '').trim() || null,
    };
    if (editing) payload['revision'] = String(values['revision'] ?? '');
    else payload['workspaceUUID'] = values['workspaceUUID'];
    return payload;
  },
  fields: [
    // Form-only account metadata; the explicit payload above never submits it.
    {
      key: 'IanIsLegacy',
      source: 'IanIsLegacy',
      label: 'Status',
      hiddenWhen: () => true,
    },
    ...accountFields.filter((field) => field.key === 'status'),
    // Keep labels visible to the static app catalog when selecting shared fields.
    { ...accountFields.find((field) => field.key === 'name')!, label: 'Name' },
    {
      key: 'workspaceUUID',
      source: 'RegWorkspaceRwkUUID',
      label: 'ispAccount.workspace',
      type: 'search-select',
      help: 'ispAccount.workspaceHelp',
      requiredWhen: ({ editing }) => !editing,
      disabledWhen: ({ editing }) => editing,
      remoteLookup: {
        endpoint: 'registry/workspaces?status=1',
        uuidField: 'RwkUUID',
        labelField: 'RwkName',
        descriptionField: 'CustomerName',
        selectedLabelField: 'WorkspaceName',
      },
    },
    { ...accountFields.find((field) => field.key === 'notes')!, label: 'Notes' },
    {
      key: 'anatelGrant',
      source: 'IanAnatelGrant',
      label: 'ispAccount.anatelGrant',
      help: 'ispAccount.anatelGrantHelp',
    },
    {
      key: 'hqIbgeCode',
      source: 'IanHqIbgeCode',
      label: 'ispAccount.hqIbgeCode',
      help: 'ispAccount.hqIbgeCodeHelp',
    },
    {
      key: 'brandName',
      source: 'IanBrandName',
      label: 'ispAccount.brandName',
      help: 'ispAccount.brandNameHelp',
      breakBefore: true,
    },
    {
      key: 'brandLogoUrl',
      source: 'IanBrandLogoUrl',
      label: 'ispAccount.brandLogoUrl',
      help: 'ispAccount.brandLogoUrlHelp',
    },
    {
      key: 'brandPrimaryColor',
      source: 'IanBrandPrimaryColor',
      label: 'ispAccount.brandPrimaryColor',
      help: 'ispAccount.brandPrimaryColorHelp',
    },
    {
      key: 'contractTemplateUUID',
      source: 'ContractTemplateCttUUID',
      label: 'ispAccount.portalContractTemplate',
      help: 'ispAccount.portalContractTemplateHelp',
      type: 'search-select',
      remoteLookup: {
        endpoint: 'contracts/templates?status=1',
        uuidField: 'CttUUID',
        labelField: 'CttName',
        selectedLabelField: 'ContractTemplateName',
      },
      quickCreate: quickCreateFor('ContractTemplateCttUUID'),
    },
    {
      key: 'noticeChannelConnectionUUID',
      source: 'IanNoticeChannelConnectionChcUUID',
      fromRecord: (value, row) => value ?? row['noticeChannelConnectionUUID'] ?? null,
      label: 'ispAccount.noticeChannel',
      help: 'ispAccount.noticeChannelHelp',
      placeholder: 'ispAccount.noticeChannelEmpty',
      type: 'search-select',
      remoteLookup: {
        endpoint: 'conversations/connections?status=1',
        uuidField: 'ChcUUID',
        labelField: 'ChcName',
        descriptionField: 'ChcKind',
        selectedLabel: (row) => {
          const name = String(
            row['NoticeChannelConnectionName'] ?? row['noticeChannelConnectionName'] ?? '',
          ).trim();
          const kind = String(
            row['NoticeChannelConnectionKind'] ?? row['noticeChannelConnectionKind'] ?? '',
          ).trim();
          if (name && kind) return `${name} (${kind})`;
          return (
            name ||
            String(
              row['IanNoticeChannelConnectionChcUUID'] ??
                row['noticeChannelConnectionUUID'] ??
                '',
            )
          );
        },
        accept: (item) =>
          Number(item['ChcStatus'] ?? 1) === 1 &&
          !NON_NOTICE_CHANNEL_KINDS.has(
            String(item['ChcKind'] ?? '')
              .trim()
              .toLowerCase(),
          ),
      },
      quickCreate: quickCreateFor('ChannelConnectionChcUUID'),
    },
    { ...accountFields.find((field) => field.key === 'revision')!, label: 'documents.revision' },
  ],
  columns: [
    { id: 'name', field: 'IanName', label: 'Name', kind: 'identity' },
    { id: 'customer', field: 'CustomerName', label: 'Customer' },
    { id: 'workspace', field: 'WorkspaceName', label: 'ispAccount.workspace' },
    {
      id: 'contractStatus',
      field: 'contractStatus',
      label: 'ispAccount.contractStatus',
      value: (row, translate) => {
        switch (row['contractStatus']) {
          case 'open':
            return translate('ispAccount.contractStatus.open');
          case 'suspended':
            return translate('ispAccount.contractStatus.suspended');
          case 'none':
            return translate('ispAccount.contractStatus.none');
          default:
            return '—';
        }
      },
    },
    {
      id: 'portal',
      field: 'IanPortalEnabled',
      label: 'ispAccount.portalEnabled',
      kind: 'boolean',
    },
    {
      id: 'identity',
      field: 'identityComplete',
      label: 'ispAccount.identityComplete',
      kind: 'boolean',
    },
    { id: 'status', field: 'IanStatus', label: 'Status', kind: 'status' },
  ],
});

@Component({
  selector: 'app-isp-accounts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspAccountsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const router = inject(Router);
    const api = inject(ApiService);
    const can = (permission: string) =>
      hasEffectivePermission(auth.user()?.permissions ?? [], permission);
    const canManage = () => can('tenant.isp.accounts.all');
    const actions = conventionalResaleAccountRowActions('isp', 'Ian', 'Iam', canManage).map(
      (action) => {
        if (action.key === 'operators' && action.collection) {
          const collection = action.collection;
          return {
            ...action,
            collection: (row: ConfigurableCrudRecord) => ({
              ...collection(row),
              serverSidePagination: true,
            }),
          };
        }
        if (action.key === 'assign')
          return { ...action, visible: () => canManage() && can('tenant.isp.accounts.write') };
        if (action.key !== 'publication' || !action.form) return action;
        const factory = action.form;
        return {
          ...action,
          visible: (row: ConfigurableCrudRecord) =>
            canManage() && can('tenant.isp.accounts.write') && row['IanKind'] === 'customer',
          form: (row: ConfigurableCrudRecord) => ({
            ...factory(row),
            createMethod: 'put' as const,
            payload: (values: ConfigurableCrudRecord) => ({
              enabled: Number(values['enabled']) === 1,
              revision: String(values['revision']),
            }),
          }),
        };
      },
    );
    super({
      ...ISP_ACCOUNTS_CONFIG,
      canEdit: can('tenant.isp.accounts.write'),
      canCreate: canManage() && can('tenant.isp.accounts.write'),
      canDelete: canManage() && can('tenant.isp.accounts.delete'),
      fields: ISP_ACCOUNTS_CONFIG.fields.map((field) =>
        field.key === 'status'
          ? {
              ...field,
              disabledWhen: ({ values }) => !canManage() || Number(values['IanIsLegacy']) === 1,
            }
          : field,
      ),
      rowActions: [
        {
          key: 'open',
          label: 'ispAccount.open',
          icon: 'open_in_new',
          visible: () => can('tenant.isp.subscriptions.read'),
          run: (row) => {
            void router.navigate(['/isp/subscriptions'], {
              queryParams: { accountUUID: row['IanUUID'] },
            });
          },
        },
        ispAccountIdentityAction({
          canEdit: () => canManage() && can('tenant.isp.accounts.write'),
          canReadGateways: () => can('tenant.financial.gateway-accounts.read'),
          scopedApi: (accountUUID, workspaceUUID) => api.withIspAccount(accountUUID, workspaceUUID),
          openGatewayAccounts: (accountUUID, workspaceUUID) => {
            void router.navigate(['/financial/gateway-accounts'], {
              queryParams: {
                ispAccountUUID: accountUUID,
                ...(workspaceUUID ? { workspaceUUID } : {}),
              },
            });
          },
        }),
        ...ISP_FINANCIAL_PAGES.map(([path, label, icon, permission]) => ({
          key: path,
          label,
          icon,
          visible: () => can(permission),
          run: (row: ConfigurableCrudRecord) => {
            void router.navigate([`/${path}`], {
              queryParams:
                row['IanKind'] === 'customer'
                  ? {
                      ispAccountUUID: row['IanUUID'],
                      workspaceUUID: row['RegWorkspaceRwkUUID'],
                    }
                  : {},
            });
          },
        })),
        ...actions,
      ],
    });
  }

  protected override validatePayload(payload: ConfigurableCrudRecord): boolean {
    if (!super.validatePayload(payload)) return false;
    const error = ispAccountBrandValidationError(payload);
    return error ? this.rejectField(error.field, error.message) : true;
  }
}
