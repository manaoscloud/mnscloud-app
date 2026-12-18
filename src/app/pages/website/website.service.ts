import { Injectable, inject } from '@angular/core';

import { ApiService } from '../../services/api.service';
import { websiteUuid, type WebsiteContentPayload, type WebsiteLocale } from './website-content';

/** Site as listed and returned by `GET /website/sites[/:uuid]` (mnscloud-api `WebsiteSite`). */
export type WebsiteSite = {
  siteUUID: string;
  id?: string | null;
  name: string;
  status: 'draft' | 'published' | 'suspended' | string;
  defaultLocale: WebsiteLocale | string;
  locales: (WebsiteLocale | string)[];
  autoLabel?: string | null;
  autoDomain: string | null;
  themeDomainUUID: string | null;
  themeDomain: string | null;
  /** Custom domain when set, otherwise the automatic address (built by the API). */
  siteUrl: string | null;
  /** 0 = never published. */
  publishedVersion: number;
  publishedAt: string | null;
  revision: number;
  hasUnpublishedChanges?: boolean;
  /** Automatic domain DNS publication; `status` is null when the platform does not publish. */
  dns?: { status: string | null; error: string | null; canRetry: boolean } | null;
  kind?: 'internal' | 'customer' | string;
  customerUUID?: string | null;
  customerName?: string | null;
  portalEnabled?: number | boolean;
  notes?: string | null;
  /** Webapps serving state of the published snapshot (detail only). */
  serving?: {
    state: 'none' | 'installing' | 'live' | 'failed' | 'removed' | string;
    snapshotVersion: number | null;
    version: string | null;
    errorCode: string | null;
  } | null;
  /** Only on the detail (and on mutations that return it). */
  draftContent?: unknown;
  dateCreated?: string | null;
  dateUpdated?: string | null;
};

/** The site with its draft content and whether it differs from the published one. */
export type WebsiteSiteDetail = {
  site: WebsiteSite;
  draftContent: unknown;
  hasUnpublishedChanges: boolean;
};

export type WebsiteAddressLabelAvailability = {
  label: string;
  domain: string | null;
  available: boolean;
  reason: 'invalid' | 'reserved' | 'taken' | null;
};

type Envelope<T> = { status?: string; message?: string; data?: T };

export const WEBSITE_SITES_ENDPOINT = 'website/sites';
export const WEBSITE_OFFERS_ENDPOINT = 'website/offers';

/** Plan a tenant can sell: platform cost per month and of each prepaid term (VPS plans), or PABX specs. */
export interface WebsiteOfferPlanCost {
  planUUID: string;
  currency?: string;
  cost?: number;
  costTerms?: { months: number; totalAmount: number }[];
  extensionsLimit?: number | null;
  serverName?: string | null;
}
export const WEBSITE_ORDERS_ENDPOINT = 'website/orders';
export const WEBSITE_PARAMETERS_ENDPOINT = 'system/website/parameters';

/** True for the optimistic-revision failure of the site routes (`WEBSITE_REVISION_CONFLICT`). */
export function isRevisionConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { error?: { code?: unknown } }).error?.code === 'WEBSITE_REVISION_CONFLICT';
}

/**
 * Editor path of a content validation failure: the API answers `VALIDATION_FAILED` with
 * `fields: ['content']` and `path: 'content.locales.pt-BR.hero.title'` → `pt-BR.hero.title`.
 */
export function websiteContentErrorPath(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const path = (error as { error?: { path?: unknown } }).error?.path;
  if (typeof path !== 'string' || !/^[A-Za-z0-9_.-]{1,200}$/.test(path)) return null;
  const relative = path.replace(/^content\.?/, '').replace(/^locales\./, '');
  return relative || null;
}

/**
 * Website site lifecycle calls (`mnscloud-api` `/website/sites*`). Every mutation carries the
 * revision the user is editing; the API rejects stale ones and owns status, DNS and publication.
 */
@Injectable({ providedIn: 'root' })
export class WebsiteService {
  private readonly api = inject(ApiService);

  async get(uuid: string): Promise<WebsiteSiteDetail> {
    const detail = this.detail(await this.api.get<Envelope<WebsiteSite>>(this.path(uuid)), true);
    if (!detail) throw new Error('Website site not found.');
    return detail;
  }

  async saveContent(
    uuid: string,
    revision: number,
    content: WebsiteContentPayload,
  ): Promise<WebsiteSiteDetail | null> {
    const response = await this.api.put<Envelope<WebsiteSite>>(`${this.path(uuid)}/content`, {
      revision,
      content,
    });
    return this.detail(response);
  }

  async publish(uuid: string, revision: number): Promise<WebsiteSiteDetail | null> {
    return this.detail(
      await this.api.post<Envelope<WebsiteSite>>(`${this.path(uuid)}/publish`, { revision }),
    );
  }

  /**
   * Web chat connections of the tenant (Conversations › Connections, kind `webchat`) for the site
   * chat field. A tenant without Conversations access gets an error: the field is then hidden.
   */
  async webchatConnections(): Promise<{ value: string; label: string }[]> {
    const response = await this.api.get<{ data?: { items?: Record<string, unknown>[] } }>(
      'conversations/connections?limit=500',
    );
    return (response.data?.items ?? [])
      .filter((row) => row['ChcKind'] === 'webchat' && typeof row['ChcUUID'] === 'string')
      .map((row) => ({
        value: websiteUuid(row['ChcUUID']),
        label: String(row['ChcName'] ?? row['ChcUUID']),
      }));
  }

  /** Website › Orders: approve (the first charge is issued) or cancel an order still waiting. */
  async decideOrder(uuid: string, decision: 'approve' | 'cancel'): Promise<void> {
    await this.api.post(`${WEBSITE_ORDERS_ENDPOINT}/${encodeURIComponent(uuid)}/decision`, {
      decision,
    });
  }

  /** Website › Offers: plans the tenant can sell, with the platform cost (and cost per prepaid term). */
  async offerPlans(kind: string): Promise<WebsiteOfferPlanCost[]> {
    const response = await this.api.get<{ data?: { items?: WebsiteOfferPlanCost[] } }>(
      `${WEBSITE_OFFERS_ENDPOINT}/plans?kind=${encodeURIComponent(kind)}&limit=200`,
    );
    return response.data?.items ?? [];
  }

  /** Website › Offers: publish, back to draft or archive (the API renders the sites again). */
  async setOfferStatus(
    uuid: string,
    revision: number,
    status: 'draft' | 'published' | 'archived',
  ): Promise<void> {
    await this.api.post(`${WEBSITE_OFFERS_ENDPOINT}/${encodeURIComponent(uuid)}/status`, {
      revision,
      status,
    });
  }

  async unpublish(uuid: string, revision: number): Promise<WebsiteSiteDetail | null> {
    return this.detail(
      await this.api.post<Envelope<WebsiteSite>>(`${this.path(uuid)}/unpublish`, { revision }),
    );
  }

  async retryDns(uuid: string): Promise<void> {
    await this.api.post(`${this.path(uuid)}/dns/retry`, {});
  }

  async checkAddressLabel(
    label: string,
    siteUUID?: string,
  ): Promise<WebsiteAddressLabelAvailability> {
    const query = new URLSearchParams({ label: label.trim().toLowerCase() });
    if (siteUUID) query.set('siteUUID', siteUUID);
    const response = await this.api.get<Envelope<WebsiteAddressLabelAvailability>>(
      `${WEBSITE_SITES_ENDPOINT}/address-label/availability?${query.toString()}`,
    );
    if (!response?.data) throw new Error('Website address label availability unavailable.');
    return response.data;
  }

  async changeAddressLabel(
    uuid: string,
    revision: number,
    label: string,
  ): Promise<WebsiteSiteDetail | null> {
    return this.detail(
      await this.api.put<Envelope<WebsiteSite>>(`${this.path(uuid)}/address-label`, {
        revision,
        autoLabel: label.trim().toLowerCase(),
      }),
    );
  }

  async setCustomer(uuid: string, revision: number, customerUUID: string | null): Promise<void> {
    await this.api.put(`${this.path(uuid)}/customer`, { revision, customerUUID });
  }

  async setPortal(uuid: string, revision: number, enabled: boolean): Promise<void> {
    await this.api.put(`${this.path(uuid)}/portal`, { revision, enabled });
  }

  async setNotes(uuid: string, revision: number, notes: string): Promise<void> {
    await this.api.put(`${this.path(uuid)}/notes`, { revision, notes });
  }

  private path(uuid: string): string {
    return `${WEBSITE_SITES_ENDPOINT}/${encodeURIComponent(uuid)}`;
  }

  /**
   * Mutations return the updated site; without its draft (or without a site) callers reload, so
   * the editor never replaces the draft with an empty one.
   */
  private detail(
    response: Envelope<WebsiteSite> | null | undefined,
    read = false,
  ): WebsiteSiteDetail | null {
    const site = response?.data;
    if (!site?.siteUUID) return null;
    if (!read && !('draftContent' in site)) return null;
    return {
      site,
      draftContent: site.draftContent ?? null,
      hasUnpublishedChanges: site.hasUnpublishedChanges === true,
    };
  }
}
