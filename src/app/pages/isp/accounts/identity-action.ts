import { signal } from '@angular/core';
import type {
  ConfigurableCrudFormNotice,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import type { ApiService } from '../../../services/api.service';

const text = (value: unknown): string => String(value ?? '').trim();

export type IspAccountIdentityActionOptions = {
  canEdit: () => boolean;
  canReadGateways: () => boolean;
  scopedApi: (accountUUID: string, workspaceUUID: string) => ApiService;
  openGatewayAccounts: (accountUUID: string, workspaceUUID: string) => void | Promise<void>;
};

/** Provider identity of a customer account: issuer company, Authentication account, SCM data. */
export function ispAccountIdentityAction(
  options: IspAccountIdentityActionOptions,
): ConfigurableCrudRowAction {
  return {
    key: 'identity',
    label: 'ispAccount.identity',
    icon: 'badge',
    visible: (row) => options.canEdit() && row['IanKind'] === 'customer',
    form: (row: ConfigurableCrudRecord) => {
      const accountUUID = text(row['IanUUID']);
      const workspaceUUID = text(row['RegWorkspaceRwkUUID']);
      const customerUUID = text(row['RegCustomerRcuUUID']);
      // Scopes company lookups (X-Registry-Workspace-UUID) and gateway checks (X-Isp-Account-UUID).
      const requestApi = options.scopedApi(accountUUID, workspaceUUID);
      const missingGateway = signal(false);

      if (accountUUID && options.canReadGateways()) {
        void requestApi
          .get<{ data?: { items?: unknown[]; total?: number } }>(
            'financial/gateway-accounts?status=1&limit=1',
            { silent: true },
          )
          .then((response) => {
            const items = response?.data?.items ?? [];
            const total = response?.data?.total;
            missingGateway.set(items.length === 0 && (total === undefined || total === 0));
          })
          .catch(() => {
            // Do not display a false warning when the gateway list could not be checked.
          });
      }

      const gatewayNotice = (): ConfigurableCrudFormNotice | null =>
        missingGateway()
          ? {
              tone: 'warning',
              icon: 'warning',
              message: 'ispAccount.noGatewayWarning',
              actionLabel: 'ispAccount.openGatewayAccounts',
              onAction: (host) => {
                host.closeDialog();
                return options.openGatewayAccounts(accountUUID, workspaceUUID);
              },
            }
          : null;

      return defineCrud({
        endpoint: `isp/accounts/${accountUUID}/identity`,
        uuidField: 'IanUUID',
        pageTitle: 'ispAccount.identity',
        pageDescription: 'ispAccount.identityDescription',
        createTitle: 'ispAccount.identity',
        dialogDescription: 'ispAccount.identityDescription',
        createMethod: 'put',
        requestApi,
        formNotice: gatewayNotice,
        initialValues: {
          companyUUID: row['companyUUID'] ?? null,
          authenticationAccountUUID: row['authenticationAccountUUID'] ?? null,
          anatelGrant: row['IanAnatelGrant'] ?? '',
          hqIbgeCode: row['IanHqIbgeCode'] ?? '',
          revision: row['IanRevision'],
        },
        payload: (values) => ({
          revision: String(values['revision'] ?? ''),
          companyUUID: values['companyUUID'] || null,
          authenticationAccountUUID: values['authenticationAccountUUID'] || null,
          anatelGrant: text(values['anatelGrant']) || null,
          hqIbgeCode: text(values['hqIbgeCode']) || null,
        }),
        fields: [
          {
            key: 'companyUUID',
            label: 'ispAccount.issuerCompany',
            type: 'search-select',
            required: true,
            span: 1,
            help: 'ispAccount.issuerCompanyHelp',
            remoteLookup: {
              endpoint: 'registry/companies?status=1',
              uuidField: 'RcoUUID',
              labelField: 'RcoLegalName',
              selectedLabel: () => text(row['companyName']),
            },
          },
          {
            key: 'authenticationAccountUUID',
            label: 'ispAccount.authenticationAccount',
            type: 'search-select',
            span: 1,
            help: 'ispAccount.authenticationAccountHelp',
            remoteLookup: {
              endpoint: 'authentication/accounts?status=1',
              uuidField: 'AacUUID',
              labelField: 'AacName',
              selectedLabel: () => text(row['authenticationAccountName']),
              // The API has no filter for these: only the provider's customer accounts.
              accept: (item) =>
                item['AacKind'] === 'customer' &&
                text(item['RegCustomerRcuUUID']) === customerUUID,
            },
          },
          { key: 'anatelGrant', label: 'ispAccount.anatelGrant', help: 'ispAccount.anatelGrantHelp' },
          { key: 'hqIbgeCode', label: 'ispAccount.hqIbgeCode', help: 'ispAccount.hqIbgeCodeHelp' },
          { key: 'revision', label: 'documents.revision', hiddenWhen: () => true },
        ],
        columns: [],
      });
    },
  };
}
