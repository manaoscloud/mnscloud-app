import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api.service';

export interface OauthConsentData {
  clientName: string;
  clientUri?: string | null;
  logoUri?: string | null;
  redirectHost: string;
  scopes: string[];
  environmentUUID?: string | null;
}

export interface OauthConsentDecisionPayload {
  request: string;
  approve: boolean;
  write: boolean;
}

export interface OauthConsentDecisionResult {
  redirectUrl: string;
}

export interface OauthGrantItem {
  [key: string]: unknown;
  uuid: string;
  clientName: string;
  clientUri?: string | null;
  logoUri?: string | null;
  scope?: string | string[] | null;
  modules?: string[] | string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
}

export interface OauthGrantsListData {
  items: OauthGrantItem[];
  total: number;
  limit: number;
  offset: number;
}

interface ApiEnvelope<T> {
  status?: string;
  message?: string;
  data?: T;
}

@Injectable({ providedIn: 'root' })
export class OauthService {
  private readonly api = inject(ApiService);

  async getConsentRequest(request: string): Promise<OauthConsentData> {
    const query = new URLSearchParams({ request });
    const response = await this.api.get<ApiEnvelope<OauthConsentData>>(
      `oauth/consent?${query.toString()}`,
      { silent: true },
    );
    const data = response?.data;
    return {
      clientName: String(data?.clientName ?? ''),
      clientUri: data?.clientUri ?? null,
      logoUri: data?.logoUri ?? null,
      redirectHost: String(data?.redirectHost ?? ''),
      scopes: Array.isArray(data?.scopes) ? data.scopes.map((scope) => String(scope)) : [],
      environmentUUID: data?.environmentUUID ?? null,
    };
  }

  async submitConsentDecision(
    payload: OauthConsentDecisionPayload,
  ): Promise<OauthConsentDecisionResult> {
    const response = await this.api.post<ApiEnvelope<OauthConsentDecisionResult>>(
      'oauth/consent',
      payload,
      { silent: true },
    );
    return {
      redirectUrl: String(response?.data?.redirectUrl ?? ''),
    };
  }

  async listGrants(options: { all?: boolean } = {}): Promise<OauthGrantsListData> {
    const endpoint = options.all ? 'oauth/grants?all=1' : 'oauth/grants';
    const response = await this.api.get<ApiEnvelope<Partial<OauthGrantsListData>>>(endpoint);
    const data = response?.data;
    const items = Array.isArray(data?.items) ? data.items : [];
    return {
      items,
      total: Number(data?.total ?? items.length) || 0,
      limit: Number(data?.limit ?? (items.length || 50)) || 50,
      offset: Number(data?.offset ?? 0) || 0,
    };
  }

  async revokeGrant(uuid: string): Promise<void> {
    await this.api.delete(`oauth/grants/${encodeURIComponent(uuid)}`);
  }
}
