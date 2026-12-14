import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { GlobalTableComponent, defineGlobalTable } from '../../../shared/crud/configurable-crud/global-table';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { IspMigrationDialogComponent, MigrationItem, MigrationReport } from './migration-dialog';
import { migrationStateChipClass } from './migrations';
import { MatDialog } from '@angular/material/dialog';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';

interface DetailData { api: ApiService; row: ConfigurableCrudRecord; canApply: boolean; }
const REPORT_TABLE = defineGlobalTable({ key: 'isp-migration-report', uuidField: 'row', emptyLabel: 'isp.migration.reportEmpty', columns: [
  { id: 'row', label: 'isp.migration.report.row', field: 'row', kind: 'identity' },
  { id: 'externalId', label: 'isp.migration.report.externalId', field: 'externalId', translateValue: false },
  { id: 'entity', label: 'isp.migration.report.entity', field: 'entity' },
  { id: 'action', label: 'isp.migration.report.action', field: 'action' },
  { id: 'message', label: 'isp.migration.report.message', field: 'message', translateValue: false },
] });

@Component({ selector: 'app-isp-migration-detail-dialog', standalone: true, imports: [CommonModule, GlobalTableComponent, MatButtonModule, MatDialogModule, MatProgressBarModule, MatSelectModule, ReportProblemButtonComponent, TranslocoPipe], template: `
<div class="crud-dialog"><div class="dialog-header"><div><h2>{{ 'isp.migration.detailTitle' | transloco }}</h2><p>{{ item()?.['ImbFileName'] }}</p></div><mns-report-problem-button /></div>@if (loading()) {<mat-progress-bar mode="indeterminate" />}<div class="dialog-content"><div class="dialog-scroll">@if (item(); as batch) {<dl class="summary"> <div><dt>{{ 'isp.migration.sourceKey' | transloco }}</dt><dd>{{ batch['ImbSourceKey'] }}</dd></div><div><dt>{{ 'State' | transloco }}</dt><dd><span class="status-chip" [class]="stateClass(batch['ImbState'])">{{ batch['ImbState'] }}</span></dd></div><div><dt>{{ 'isp.migration.rows' | transloco }}</dt><dd>{{ batch['ImbRowCount'] }}</dd></div>@for (key of countKeys; track key) {<div><dt>{{ ('isp.migration.count.' + key) | transloco }}</dt><dd>{{ counts()[key] ?? 0 }}</dd></div>}</dl><mat-form-field appearance="outline"><mat-label>{{ 'isp.migration.filterAction' | transloco }}</mat-label><mat-select [value]="action()" (selectionChange)="action.set($event.value)"><mat-option value="">{{ 'All' | transloco }}</mat-option>@for (value of actions; track value) {<mat-option [value]="value">{{ value }}</mat-option>}</mat-select></mat-form-field><mns-global-table [config]="reportTable" [rows]="pageRows()" /><div class="pager"><button mat-button type="button" (click)="page.set(page()-1)" [disabled]="page()===0">{{ 'Previous' | transloco }}</button><span>{{ page()+1 }}</span><button mat-button type="button" (click)="page.set(page()+1)" [disabled]="(page()+1)*pageSize >= filtered().length">{{ 'Next' | transloco }}</button></div>}</div></div><div class="form-actions"><button mat-stroked-button type="button" (click)="reapply()" [disabled]="!data.canApply || !canReapply()">{{ 'isp.migration.reapply' | transloco }}</button><button mat-stroked-button type="button" (click)="dialogRef.close()">{{ 'Close' | transloco }}</button></div></div>`, styles: `.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.summary div{display:flex;flex-direction:column;gap:4px}.summary dt{color:var(--mat-sys-color-on-surface-variant);font-size:.8rem}.summary dd{margin:0;font-weight:500}.pager{display:flex;align-items:center;justify-content:center;gap:14px}` })
export class IspMigrationDetailDialogComponent {
  readonly data = inject<DetailData>(MAT_DIALOG_DATA); readonly dialogRef = inject(MatDialogRef<IspMigrationDetailDialogComponent>); private readonly dialog = inject(MatDialog); private readonly destroyRef = inject(DestroyRef); readonly reportTable = REPORT_TABLE; readonly item = signal<MigrationItem | null>(this.data.row); readonly loading = signal(false); readonly action = signal(''); readonly page = signal(0); readonly pageSize = 20; readonly actions = ['create','match','imported','skip','error']; readonly countKeys = ['validRows','customersCreate','customersMatch','accessesCreate','subscriptionsCreate','ipsCreate','alreadyImported','errors','passwordsGenerated'];
  readonly counts = computed(() => this.item()?.ImbCounts ?? {}); readonly filtered = computed(() => (this.item()?.ImbReport ?? []).filter((row) => !this.action() || row.action === this.action())); readonly pageRows = computed(() => this.filtered().slice(this.page()*this.pageSize, (this.page()+1)*this.pageSize));
  constructor() { void this.load(); }
  async load() { this.loading.set(true); try { const response = await this.data.api.get<{ data?: { item?: MigrationItem } }>(`isp/migrations/${String(this.data.row['ImbUUID'])}`); if (response.data?.item) this.item.set(response.data.item); } finally { this.loading.set(false); } }
  canReapply() { return ['validated', 'failed'].includes(String(this.item()?.['ImbState'] ?? '')); }
  stateClass(value: unknown) { return migrationStateChipClass(value); }
  reapply() { const binding = openCrudComponentDialog(this.dialog, IspMigrationDialogComponent, 'crud-form-dialog', { data: { api: this.data.api, canApply: this.data.canApply, item: this.item() } }); bindDialogClosed(binding.ref, (changed) => { binding.stop(); if (changed) void this.load(); }, this.destroyRef); }
}
