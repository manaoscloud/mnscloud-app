import { Component, ElementRef, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { SupportReportContext, SupportReportService } from '../../services/support-report.service';
import { HelpVideoButtonComponent } from '../help-video/help-video-button';

/**
 * "Report problem" for dialog headers (app.md `Dialog Report Problem Baseline`). The report opens
 * over the dialog, the print keeps the dialog visible and the ticket records which window it was.
 * The dialog title is read from the header; pages may add resource/mode/record details.
 * The tutorial video of the page, when one exists, sits right before it (app.md `Help Videos`).
 */
@Component({
  selector: 'mns-report-problem-button',
  standalone: true,
  imports: [
    HelpVideoButtonComponent,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
  host: {
    '[attr.title]': 'null',
    '[class.report-footer]': "variant() === 'footer'",
  },
  template: `
    @if (helpVideo()) {
      <mns-help-video-button />
    }
    @if (variant() === 'footer') {
      <button mat-button type="button" class="report-problem-button" (click)="open()">
        <mat-icon>bug_report</mat-icon>
        {{ 'topbar.reportBug' | transloco }}
      </button>
    } @else {
      <button
        mat-icon-button
        type="button"
        class="report-problem-button"
        [matTooltip]="'topbar.reportBug' | transloco"
        [attr.aria-label]="'topbar.reportBug' | transloco"
        (click)="open()"
      >
        <mat-icon>bug_report</mat-icon>
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      flex: 0 0 auto;
      align-self: center;
      margin: 0 0 0 auto;
    }
    :host(.report-footer) {
      align-self: center;
      margin: 0;
    }
    :host(.report-footer) .report-problem-button {
      min-height: 44px;
    }
    .report-problem-button {
      color: var(--mat-sys-color-on-surface-variant);
    }
  `,
})
export class ReportProblemButtonComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly reports = inject(SupportReportService);
  readonly context = input<Omit<SupportReportContext, 'surface' | 'dialogTitle'> | null>(null);
  /** False inside the tutorial video dialog itself. */
  readonly helpVideo = input(true);
  readonly variant = input<'icon' | 'footer'>('icon');
  /** Explicit translated title for support controls outside the page header. */
  readonly title = input<string | null>(null);

  open() {
    const element = this.host.nativeElement;
    const header = element.closest('.dialog-header, .app-header');
    const title = this.title() ?? header?.querySelector('h1, h2, h3')?.textContent?.trim() ?? '';
    void this.reports.openReportDialog(undefined, {
      context: { ...(this.context() ?? {}), dialogTitle: title },
      element: (element.closest('.cdk-overlay-pane') as HTMLElement | null) ?? null,
    });
  }
}
