import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../../shared/crud/configurable-crud/global-table';

export type WebhostDnsSetupDialogData = { hostUuid: string };
type DnsMode = 'M1' | 'M2' | 'M3';
type DnsSetup = {
  mode: DnsMode;
  partialScope: 'site' | 'email' | null;
  modesAvailable: DnsMode[];
  detection: {
    status: string;
    providerKey: string | null;
    nameservers: string[];
    soaMname: string | null;
    domainConnect: boolean;
    checkedAt: string | null;
    requestedAt: string | null;
    errorCode: string | null;
  } | null;
  provider: { key: string; verified: boolean; proxyWarning?: boolean } | null;
  expectedRecords: Array<{
    key: string;
    service: string;
    type: string;
    name: string;
    fqdn: string;
    value: string | null;
    ttl: number;
    priority?: number;
    required: boolean;
    notes: string[];
  }>;
  revision: string;
};

const setupUrl = (uuid: string) => `hosting/webhost/hosts/${uuid}/dns-setup`;

@Component({
  selector: 'mns-webhost-dns-setup-dialog',
  standalone: true,
  imports: [
    ClipboardModule,
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatSelectModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog dns-setup-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'webhost.dns.title' | transloco }}</h2>
          <p>{{ 'webhost.dns.description' | transloco }}</p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        @if (loading()) {
          <p>{{ 'Loading...' | transloco }}</p>
        } @else if (setup(); as item) {
          <section>
            <h3>{{ 'webhost.dns.mode' | transloco }}</h3>
            <div class="mode-controls">
              <mat-select [value]="item.mode" (selectionChange)="setMode($event.value)" [aria-label]="'webhost.dns.mode' | transloco">
                @for (mode of availableModes(); track mode) {
                  <mat-option [value]="mode">{{ ('webhost.dns.modes.' + mode) | transloco }}</mat-option>
                }
              </mat-select>
              @if (item.mode === 'M3') {
                <mat-select [value]="item.partialScope" (selectionChange)="setScope($event.value)" [aria-label]="'webhost.dns.partialScope' | transloco">
                  <mat-option value="site">{{ 'webhost.dns.scope.site' | transloco }}</mat-option>
                  <mat-option value="email">{{ 'webhost.dns.scope.email' | transloco }}</mat-option>
                </mat-select>
              }
            </div>
          </section>
          <section>
            <div class="section-heading"><h3>{{ 'webhost.dns.detection' | transloco }}</h3><button mat-stroked-button type="button" (click)="verifyNow()" [disabled]="verifying()">{{ 'webhost.dns.verifyNow' | transloco }}</button></div>
            @if (item.detection; as detection) {
              <p><strong>{{ 'webhost.dns.status' | transloco }}:</strong> {{ ('webhost.dns.statuses.' + detection.status) | transloco }}</p>
              <p><strong>{{ 'webhost.dns.provider' | transloco }}:</strong> {{ providerLabel(item.provider?.key) | transloco }}</p>
              @if (detection.nameservers.length) { <p><strong>{{ 'webhost.dns.nameservers' | transloco }}:</strong> {{ detection.nameservers.join(', ') }}</p> }
            } @else { <p>{{ 'webhost.dns.notDetected' | transloco }}</p> }
          </section>
          <section>
            <div class="section-heading"><h3>{{ 'webhost.dns.expectedRecords' | transloco }}</h3><button mat-stroked-button type="button" [cdkCopyToClipboard]="copyAll(item.expectedRecords)">{{ 'webhost.dns.copyAll' | transloco }}</button></div>
            <mns-global-table [config]="recordsTable" [rows]="recordRows(item.expectedRecords)" />
            @for (row of item.expectedRecords; track row.key) {
              <div class="record-notes"><strong>{{ row.fqdn }}</strong>@for (note of row.notes; track note) { <span>{{ ('webhost.dns.notes.' + note) | transloco }}</span> }</div>
            }
          </section>
          <section class="guide">
            <h3>{{ 'webhost.dns.guide' | transloco }}</h3>
            <h4>{{ guideKey(item.provider?.key, 'title') | transloco }}</h4>
            <p><strong>{{ 'webhost.dns.where' | transloco }}:</strong> {{ guideKey(item.provider?.key, 'where') | transloco }}</p>
            <ol>@for (step of guideSteps; track step) { <li>{{ guideKey(item.provider?.key, 'steps.' + step) | transloco }}</li> }</ol>
            <p class="caution"><strong>{{ 'webhost.dns.cautions' | transloco }}:</strong> {{ guideKey(item.provider?.key, 'cautions.0') | transloco }}</p>
            @if (item.provider && !item.provider.verified) { <p class="notice">{{ 'webhost.dns.unverifiedGuide' | transloco }}</p> }
          </section>
        } @else { <p>{{ 'webhost.dns.failed' | transloco }}</p> }
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions"><button mat-stroked-button type="button" mat-dialog-close>{{ 'Close' | transloco }}</button></mat-dialog-actions>
    </div>
  `,
  styles: [`
    .dns-setup-dialog { min-width: min(900px, 82vw); }
    .dialog-header, .section-heading, .mode-controls { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    .dialog-header h2, .dialog-header p { margin: 0; }
    .dialog-header p { margin-top: .25rem; }
    section { margin: 1rem 0; }
    h3 { margin-bottom: .5rem; }
    mat-select { min-width: 12rem; }
    .record-notes { display: flex; gap: .75rem; flex-wrap: wrap; font-size: .85rem; margin: .25rem 0; }
    .record-notes span { color: var(--mat-sys-on-surface-variant); }
    .notice, .caution { padding: .75rem; background: var(--mat-sys-surface-container); }
  `],
})
export class WebhostDnsSetupDialog {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly i18n = inject(TranslocoService);
  private readonly data = inject<WebhostDnsSetupDialogData>(MAT_DIALOG_DATA);
  readonly setup = signal<DnsSetup | null>(null);
  readonly loading = signal(true);
  readonly verifying = signal(false);
  readonly modes: DnsMode[] = ['M1', 'M2', 'M3'];
  readonly availableModes = computed(() => {
    const modesAvailable = this.setup()?.modesAvailable ?? [];
    return this.modes.filter((mode) => modesAvailable.includes(mode));
  });
  readonly guideSteps = [0, 1, 2] as const;
  readonly recordsTable = defineGlobalTable({
    key: 'webhost-dns-expected-records',
    uuidField: 'key',
    emptyLabel: 'webhost.dns.noRecords',
    columns: [
      { id: 'name', label: 'webhost.dns.fields.name', field: 'name', copyable: true, copyLabel: 'webhost.dns.copy.name' },
      { id: 'fqdn', label: 'webhost.dns.fields.fqdn', field: 'fqdn', copyable: true, copyLabel: 'webhost.dns.copy.fqdn' },
      { id: 'type', label: 'webhost.dns.fields.type', field: 'type', copyable: true, copyLabel: 'webhost.dns.copy.type' },
      { id: 'value', label: 'webhost.dns.fields.value', field: 'value', copyable: true, copyLabel: 'webhost.dns.copy.value' },
      { id: 'ttl', label: 'webhost.dns.fields.ttl', field: 'ttl', copyable: true, copyLabel: 'webhost.dns.copy.ttl' },
      { id: 'priority', label: 'webhost.dns.fields.priority', field: 'priority', copyable: true, copyLabel: 'webhost.dns.copy.priority' },
    ],
  });

  constructor() { void this.load(); }

  recordRows(rows: DnsSetup['expectedRecords']) {
    const pendingValue = this.i18n.translate('webhost.dns.pendingValue');
    return rows.map((row) => ({ ...row, value: row.value ?? pendingValue }));
  }

  copyAll(rows: DnsSetup['expectedRecords']): string {
    return rows.map((row) => [row.name, row.type, row.value ?? '', row.ttl, row.priority ?? ''].join('\t')).join('\n');
  }

  providerLabel(key: string | null | undefined): string { return `webhost.dns.providers.${key || 'generic'}`; }
  guideKey(key: string | null | undefined, suffix: string): string {
    const provider = key || 'generic';
    return `webhost.dnsGuides.${provider}.${suffix}`;
  }

  async setMode(mode: DnsMode): Promise<void> {
    const current = this.setup();
    if (!current || mode === current.mode) return;
    await this.saveMode(mode, mode === 'M3' ? current.partialScope || 'site' : null);
  }

  async setScope(scope: 'site' | 'email'): Promise<void> {
    const current = this.setup();
    if (current?.mode === 'M3') await this.saveMode('M3', scope);
  }

  async verifyNow(): Promise<void> {
    if (this.verifying()) return;
    this.verifying.set(true);
    try {
      await this.api.post(`hosting/webhost/hosts/${this.data.hostUuid}/dns-detection`, {});
      this.snack.success('webhost.dns.requested');
      await this.load();
    } catch (error) {
      const status = Number((error as { status?: unknown })?.status);
      this.snack.error(status === 429 ? 'webhost.dns.tooSoon' : 'webhost.dns.verifyFailed');
    } finally { this.verifying.set(false); }
  }

  private async saveMode(mode: DnsMode, partialScope: 'site' | 'email' | null): Promise<void> {
    try {
      const response = await this.api.put<{ data?: DnsSetup }>(`hosting/webhost/hosts/${this.data.hostUuid}/dns-mode`, { mode, partialScope });
      this.setup.set(response?.data ?? null);
    } catch (error) {
      this.snack.error(Number((error as { status?: unknown })?.status) === 409 ? 'webhost.dns.modeUnavailable' : 'webhost.dns.modeFailed');
    }
  }

  private async load(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: DnsSetup }>(setupUrl(this.data.hostUuid));
      this.setup.set(response?.data ?? null);
    } catch { this.snack.error('webhost.dns.failed'); }
    finally { this.loading.set(false); }
  }
}
