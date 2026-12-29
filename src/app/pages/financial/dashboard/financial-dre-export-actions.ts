import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

/** Export buttons for the DRE panel inside the financial dashboard. */
@Component({
  selector: 'app-financial-dre-export-actions',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule, TranslocoPipe],
  template: `
    <div class="dre-export-actions">
      <button
        mat-stroked-button
        type="button"
        [disabled]="disabled()"
        [matTooltip]="'Export CSV' | transloco"
        [attr.aria-label]="'Export CSV' | transloco"
        (click)="exportCsv.emit()"
      >
        <mat-icon aria-hidden="true">download</mat-icon>
        {{ 'CSV' | transloco }}
      </button>
      <button
        mat-stroked-button
        type="button"
        [disabled]="disabled()"
        [matTooltip]="'financial.dashboard.export.pdf' | transloco"
        [attr.aria-label]="'financial.dashboard.export.pdf' | transloco"
        (click)="exportPdf.emit()"
      >
        <mat-icon aria-hidden="true">picture_as_pdf</mat-icon>
        {{ 'PDF' | transloco }}
      </button>
    </div>
  `,
  styles: [
    `
      .dre-export-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
    `,
  ],
})
export class FinancialDreExportActionsComponent {
  readonly disabled = input(false);
  readonly exportCsv = output<void>();
  readonly exportPdf = output<void>();
}
