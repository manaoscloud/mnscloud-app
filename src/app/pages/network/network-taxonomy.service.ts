import { Injectable, inject, signal } from '@angular/core';

import { ApiService } from '../../services/api.service';
import { networkBase } from './network-options';
import type { NetworkTaxonomy } from './network-taxonomy';

/** Taxonomy loaded once per session and environment (tenant or platform), shared by the pages. */
@Injectable({ providedIn: 'root' })
export class NetworkTaxonomyService {
  private readonly api = inject(ApiService);
  private readonly loaded = {
    tenant: signal<NetworkTaxonomy | undefined>(undefined),
    platform: signal<NetworkTaxonomy | undefined>(undefined),
  };
  private readonly loadingState = { tenant: signal(false), platform: signal(false) };
  private readonly requested = new Set<'tenant' | 'platform'>();

  taxonomy(platform: boolean): NetworkTaxonomy | undefined {
    return this.loaded[platform ? 'platform' : 'tenant']();
  }

  loading(platform: boolean): boolean {
    return this.loadingState[platform ? 'platform' : 'tenant']();
  }

  /** Requests the taxonomy once; a failure is retried by the next page that asks. */
  async ensure(platform: boolean): Promise<void> {
    const key = platform ? 'platform' : 'tenant';
    if (this.requested.has(key)) return;
    this.requested.add(key);
    this.loadingState[key].set(true);
    try {
      const response = await this.api.get<{ data?: NetworkTaxonomy }>(
        `${networkBase(platform)}/devices/taxonomy`,
      );
      if (response?.data) this.loaded[key].set(response.data);
      else this.requested.delete(key);
    } catch {
      this.requested.delete(key);
    } finally {
      this.loadingState[key].set(false);
    }
  }
}
