import type {
  ConfigurableCrudConfig,
  ConfigurableCrudField,
} from '../crud/configurable-crud/configurable-crud-page-base';
import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from '../crud/configurable-crud/quick-create';

/** Capture the page account; nested forms inherit this isolated client. */
export function ispAccountApi(endpoint: string): ApiService | null {
  const session = inject(CONFIGURABLE_CRUD_QUICK_CREATE, { optional: true });
  if (session?.requestApi) return session.requestApi;
  if (!ApiService.isIspAccountEndpoint(endpoint)) return null;
  const route = inject(ActivatedRoute, { optional: true });
  const path = route?.snapshot.routeConfig?.path ?? '';
  const query = route?.snapshot.queryParamMap;
  if (path.startsWith('isp/')) {
    const uuid = query?.get('accountUUID');
    return uuid ? inject(ApiService).withIspAccount(uuid) : null;
  }
  if (ApiService.isIspFinancialEndpoint(path)) {
    const uuid = query?.get('ispAccountUUID');
    return uuid ? inject(ApiService).withIspAccount(uuid, query?.get('workspaceUUID')) : null;
  }
  return null;
}

/** Operational pages share the same captured client, including reports and settings. */
export function injectIspAccountApi(endpoint: string): ApiService {
  return ispAccountApi(endpoint) ?? inject(ApiService);
}

export const ISP_ACCOUNT_LOOKUP = {
  endpoint: 'isp/accounts?status=1',
  uuidField: 'IanUUID',
  labelField: 'IanName',
};

/** Explicit scope for a Network link; account administration stays outside this scope. */
export function ispAccountField(): ConfigurableCrudField {
  return {
    key: 'ispAccountUUID',
    label: 'ispAccount.context',
    help: 'ispAccount.contextHelp',
    type: 'search-select',
    required: true,
    remoteLookup: { ...ISP_ACCOUNT_LOOKUP },
    quickCreate: false,
    quickCreateExemptReason: 'ISP accounts are administered in ISP resale accounts.',
  };
}

export const ispAccountApiForSave: NonNullable<ConfigurableCrudConfig['requestApiForSave']> = (
  values,
  api,
) => api.withIspAccount(String(values['ispAccountUUID']));
