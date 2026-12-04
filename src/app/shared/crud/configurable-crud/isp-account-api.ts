import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from './quick-create';

/** Capture the page account; nested forms inherit this isolated client. */
export function ispAccountApi(endpoint: string): ApiService | null {
  const session = inject(CONFIGURABLE_CRUD_QUICK_CREATE, { optional: true });
  if (session?.requestApi) return session.requestApi;
  if (!ApiService.isIspAccountEndpoint(endpoint)) return null;
  const route = inject(ActivatedRoute, { optional: true });
  if (!route?.snapshot.routeConfig?.path?.startsWith('isp/')) return null;
  const uuid = route.snapshot.queryParamMap.get('accountUUID');
  return uuid ? inject(ApiService).withIspAccount(uuid) : null;
}
