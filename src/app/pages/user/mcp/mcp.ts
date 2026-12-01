import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppI18nService } from '../../../services/app-i18n.service';
import { McpTenantService } from '../../../services/mcp/mcp-tenant.service';
import { SystemParameterService } from '../../../services/system-parameter.service';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import { TrendChartComponent } from '../../../shared/charts/trend-chart';
import { McpCallsPage } from './calls/calls';
import { McpPolicyComponent } from './mcp-policy';

@Component({
  selector: 'app-user-mcp',
  standalone: true,
  imports: [
    PageShellComponent,
    MatTabsModule,
    MatProgressBarModule,
    TranslocoPipe,
    RouterLink,
    TrendChartComponent,
    McpCallsPage,
    McpPolicyComponent,
  ],
  templateUrl: './mcp.html',
})
export class UserMcpPage {
  private readonly service = inject(McpTenantService);
  private readonly context = inject(SystemParameterService);
  readonly i18n = inject(AppI18nService);
  readonly usage = resource({
    params: () => this.context.context(),
    loader: () => this.service.usage(),
  });
  readonly snapshot = computed(() => (this.usage.hasValue() ? this.usage.value() : null));
  readonly points = computed(() =>
    (this.snapshot()?.items ?? []).map((item) => ({
      day: item.day,
      values: { calls: item.calls, denied: item.denied },
    })),
  );
  readonly series = [
    { key: 'calls', label: 'mcp.tenant.calls' },
    { key: 'denied', label: 'mcp.tenant.denied' },
  ];
  readonly formatNumber = (value: number) =>
    new Intl.NumberFormat(this.i18n.language()).format(value);
}
