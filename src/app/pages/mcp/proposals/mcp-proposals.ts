import { Component, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../../../core/environment/environment-context';
import { AuthService } from '../../../services/auth.service';
import {
  McpProposal,
  McpProposalsListData,
  McpService,
} from '../../../services/mcp/mcp.service';
import { TenantService } from '../../../services/tenant.service';
import {
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import {
  mcpProposalLevelChipClass,
  mcpProposalStatusChipClass,
} from '../proposal-confirm/mcp-proposal-confirm';

const EMPTY_PROPOSALS: McpProposalsListData = {
  items: [],
  total: 0,
  limit: 50,
  offset: 0,
};

export const MCP_PROPOSAL_LEVEL_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'write', label: 'mcp.proposals.level.write' },
  { value: 'sensitive', label: 'mcp.proposals.level.sensitive' },
  { value: 'secret', label: 'mcp.proposals.level.secret' },
];

export const MCP_PROPOSAL_STATUS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'proposed', label: 'mcp.proposals.status.proposed' },
  { value: 'executing', label: 'mcp.proposals.status.executing' },
  { value: 'executed', label: 'mcp.proposals.status.executed' },
  { value: 'revealed', label: 'mcp.proposals.status.revealed' },
  { value: 'rejected', label: 'mcp.proposals.status.rejected' },
  { value: 'failed', label: 'mcp.proposals.status.failed' },
  { value: 'expired', label: 'mcp.proposals.status.expired' },
];

export function formatProposalTargetCell(row: ConfigurableCrudRecord): string {
  const targetLabel = String(row['targetLabel'] ?? '').trim();
  const method = String(row['method'] ?? '')
    .trim()
    .toUpperCase();
  const path = String(row['path'] ?? '').trim();
  const route = [method, path].filter(Boolean).join(' ');
  if (targetLabel && route) return `${targetLabel} · ${route}`;
  return targetLabel || route || '-';
}

// crud-template-exempt: MCP proposals list uses mns-page-shell and read-only mns-global-table linking to each proposal confirmation page (phase M5)
@Component({
  selector: 'app-mcp-proposals',
  standalone: true,
  imports: [
    GlobalTableComponent,
    MatButtonModule,
    MatIconModule,
    PageShellComponent,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './mcp-proposals.html',
  styleUrl: './mcp-proposals.scss',
})
export class McpProposalsPage {
  private readonly mcp = inject(McpService);
  private readonly auth = inject(AuthService);
  private readonly tenants = inject(TenantService);
  private readonly router = inject(Router);

  readonly activeEnvironmentUUID = computed(
    () =>
      normalizeEnvironmentUUID(this.tenants.selectedTenant()?.EnvironmentUUID) ??
      normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID) ??
      readStoredEnvironmentUUID(),
  );

  readonly proposalsResource = resource({
    params: () => ({
      environmentUUID: this.activeEnvironmentUUID(),
    }),
    defaultValue: EMPTY_PROPOSALS,
    loader: async ({ params }): Promise<McpProposalsListData> => {
      if (!this.auth.isLoggedIn() || !params.environmentUUID) return EMPTY_PROPOSALS;
      return await this.mcp.listProposals();
    },
  });

  readonly rows = computed<readonly McpProposal[]>(() => this.proposalsResource.value().items);
  readonly loading = computed(() => this.proposalsResource.isLoading());

  readonly proposalsTable = defineGlobalTable({
    key: 'mcp/proposals',
    uuidField: 'uuid',
    emptyLabel: 'mcp.proposals.empty',
    columns: [
      {
        id: 'clientName',
        label: 'mcp.proposals.columns.clientName',
        kind: 'identity',
        field: 'clientName',
        uuidField: 'uuid',
        rowAction: 'open',
        detail: (row) => String(row['operation'] ?? '').trim(),
      },
      {
        id: 'summary',
        label: 'mcp.proposals.columns.summary',
        field: 'summary',
        translateValue: false,
      },
      {
        id: 'level',
        label: 'mcp.proposals.columns.level',
        field: 'level',
        kind: 'status',
        options: MCP_PROPOSAL_LEVEL_OPTIONS,
        chipClass: (value) => mcpProposalLevelChipClass(String(value ?? '')),
      },
      {
        id: 'target',
        label: 'mcp.proposals.columns.target',
        field: 'targetLabel',
        translateValue: false,
        value: (row) => formatProposalTargetCell(row),
      },
      {
        id: 'status',
        label: 'mcp.proposals.columns.status',
        field: 'status',
        kind: 'status',
        options: MCP_PROPOSAL_STATUS_OPTIONS,
        chipClass: (value) => mcpProposalStatusChipClass(value),
      },
      {
        id: 'expiresAt',
        label: 'mcp.proposals.columns.expiresAt',
        kind: 'datetime',
        field: 'expiresAt',
      },
    ],
    rowActions: [
      {
        key: 'open',
        label: 'mcp.proposals.actions.open',
        icon: 'open_in_new',
        tooltip: 'mcp.proposals.actions.openTooltip',
        inline: true,
        run: (row) => this.openProposal(row),
      },
    ],
  });

  reload(): void {
    this.proposalsResource.reload();
  }

  openProposal(row: ConfigurableCrudRecord): void {
    const uuid = String(row['uuid'] ?? '').trim();
    if (!uuid) return;
    void this.router.navigate(['/mcp/proposals', uuid]);
  }
}
