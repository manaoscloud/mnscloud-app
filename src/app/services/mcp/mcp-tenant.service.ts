import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api.service';

export interface McpUsage {
  summary: { month: string; calls: number; quota: number; percent: number };
  items: { day: string; calls: number; denied: number }[];
}
export interface McpPolicy {
  enabled: boolean;
  allowWrite: boolean;
  modules: string[];
}

@Injectable({ providedIn: 'root' })
export class McpTenantService {
  private readonly api = inject(ApiService);

  async usage(): Promise<McpUsage> {
    const response = await this.api.get<{ data: McpUsage }>('mcp/usage', { timeout: 30000 });
    return response.data;
  }

  async policy(): Promise<McpPolicy> {
    const response = await this.api.get<{ data: McpPolicy }>('mcp/policy', { timeout: 30000 });
    return response.data;
  }

  async savePolicy(policy: McpPolicy): Promise<void> {
    await this.api.put('mcp/policy', policy, { silent: true });
  }
}
