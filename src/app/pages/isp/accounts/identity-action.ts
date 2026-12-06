import type {
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import type { ApiService } from '../../../services/api.service';

const text = (value: unknown): string => String(value ?? '').trim();

/** Provider identity of a customer account: issuer company, Authentication account, SCM data. */
export function ispAccountIdentityAction(
  canEdit: () => boolean,
  scopedApi: (workspaceUUID: string) => ApiService,
): ConfigurableCrudRowAction {
  return {
    key: 'identity',
    label: 'ispAccount.identity',
    icon: 'badge',
    visible: (row) => canEdit() && row['IanKind'] === 'customer',
    form: (row: ConfigurableCrudRecord) => {
      const customerUUID = text(row['RegCustomerRcuUUID']);
      return defineCrud({
        endpoint: `isp/accounts/${row['IanUUID']}/identity`,
        uuidField: 'IanUUID',
        pageTitle: 'ispAccount.identity',
        pageDescription: 'ispAccount.identityDescription',
        createMethod: 'put',
        // The issuer companies belong to the account workspace (X-Registry-Workspace-UUID).
        requestApi: scopedApi(text(row['RegWorkspaceRwkUUID'])),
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
