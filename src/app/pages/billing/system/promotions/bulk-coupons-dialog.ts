import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { BillingService } from '../../shared/billing.service';
import { buildCsv, downloadCsv } from '../../../../shared/export/csv';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';

@Component({
  selector: 'app-bulk-coupons-dialog', standalone: true,
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, ReportProblemButtonComponent, TranslocoPipe],
  template: `<div class="crud-dialog"><div class="dialog-header"><h2>{{ 'Generate coupons in bulk' | transloco }}</h2><mns-report-problem-button /></div><div class="dialog-content">
    <mat-form-field appearance="outline"><mat-label>{{ 'Prefix' | transloco }}</mat-label><input matInput maxlength="12" [(ngModel)]="prefix" /></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>{{ 'Quantity' | transloco }}</mat-label><input matInput type="number" min="1" max="1000" [(ngModel)]="count" /></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>{{ 'Max uses' | transloco }}</mat-label><input matInput type="number" min="1" [(ngModel)]="maxUses" /></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>{{ 'Max uses per tenant' | transloco }}</mat-label><input matInput type="number" min="1" [(ngModel)]="maxUsesPerTenant" /></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>{{ 'Expiry' | transloco }}</mat-label><input matInput type="datetime-local" [(ngModel)]="expiresAt" /></mat-form-field>
  </div><div class="form-actions"><button mat-stroked-button type="button" (click)="ref.close(null)">{{ 'Cancel' | transloco }}</button><button mat-flat-button color="primary" type="button" [disabled]="loading()" (click)="generate()">{{ 'Generate' | transloco }}</button></div></div>`,
})
export class BulkCouponsDialogComponent {
  readonly data = inject<{ promotionUUID: string }>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<BulkCouponsDialogComponent>);
  private readonly billing = inject(BillingService);
  readonly loading = signal(false);
  prefix = ''; count = 1; maxUses: number | null = null; maxUsesPerTenant: number | null = null; expiresAt = '';
  async generate(): Promise<void> {
    const prefix = this.prefix.trim().toUpperCase();
    if (!/^[A-Z0-9]{0,12}$/.test(prefix) || this.count < 1 || this.count > 1000) return;
    this.loading.set(true);
    try {
      const result = await this.billing.bulkCreatePromotionCoupons(this.data.promotionUUID, { prefix, count: Math.trunc(this.count), maxUses: this.maxUses, maxUsesPerTenant: this.maxUsesPerTenant, expiresAt: this.expiresAt ? new Date(this.expiresAt).toISOString() : null });
      downloadCsv('billing-coupons.csv', buildCsv(['codigo'], (result.items ?? []).map((item) => [item.code])));
      this.ref.close(result.items ?? []);
    } finally { this.loading.set(false); }
  }
}
