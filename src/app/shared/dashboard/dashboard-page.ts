import { Component, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RefreshButtonComponent } from '../refresh-button/refresh-button';

@Component({
  selector: 'mns-dashboard-page',
  // `title` is an input; drop the static host attribute so the browser shows no native tooltip.
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
    RefreshButtonComponent,
  ],
  template: `
    <section class="app-page dashboard-page" animate.enter="app-fade-in">
      <mat-card class="app-card dashboard-shell">
        <header class="app-header">
          <div>
            <h1>{{ resolveText(title()) }}</h1>
            <p>{{ resolveText(description()) }}</p>
          </div>
          <div class="header-actions">
            @if (exportable()) {
              <button
                mat-stroked-button
                type="button"
                class="dashboard-export-csv-button"
                [disabled]="!hasData() || exporting()"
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
                class="dashboard-export-pdf-button"
                [disabled]="!hasData() || exporting()"
                [matTooltip]="'financial.dashboard.export.pdf' | transloco"
                [attr.aria-label]="'financial.dashboard.export.pdf' | transloco"
                (click)="exportPdf.emit()"
              >
                <mat-icon aria-hidden="true">picture_as_pdf</mat-icon>
                {{ 'PDF' | transloco }}
              </button>
            }
            @if (customizable()) {
              <button
                mat-stroked-button
                type="button"
                class="dashboard-customize-button"
                [disabled]="!hasData()"
                (click)="customize.emit()"
              >
                <mat-icon aria-hidden="true">tune</mat-icon>
                {{ 'Customize' | transloco }}
              </button>
            }
            <app-refresh-button [loading]="loading()" (refresh)="refresh.emit()" />
          </div>
        </header>
        @if (error()) {
          <p class="dashboard-message" role="alert">
            {{ 'Unable to refresh dashboard.' | transloco }}
            @if (hasData()) {
              {{ 'Showing the last successful update.' | transloco }}
            }
          </p>
        }
        @if (loading() && !hasData()) {
          <div class="dashboard-skeleton" role="status" [attr.aria-label]="'Loading' | transloco">
            @for (tile of [1, 2, 3, 4]; track tile) {
              <div></div>
            }
          </div>
        }
        <div class="dashboard-body" [hidden]="!hasData()" [attr.aria-busy]="loading()">
          <ng-content />
        </div>
      </mat-card>
    </section>
  `,
})
export class DashboardPageComponent {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly loading = input(false);
  readonly error = input<unknown>(undefined);
  readonly hasData = input(false);
  readonly refresh = output<void>();
  /** App home only (check:dashboard): a second header action that opens the layout dialog. */
  readonly customizable = input(false);
  readonly customize = output<void>();
  /** Optional CSV/PDF export actions in the dashboard header. */
  readonly exportable = input(false);
  readonly exporting = input(false);
  readonly exportCsv = output<void>();
  readonly exportPdf = output<void>();

  private readonly transloco = inject(TranslocoService);

  resolveText(value: string): string {
    if (!value) {
      return '';
    }
    const translations = this.transloco.getTranslation(this.transloco.getActiveLang()) ?? {};
    return Object.prototype.hasOwnProperty.call(translations, value)
      ? this.transloco.translate(value)
      : value;
  }
}
