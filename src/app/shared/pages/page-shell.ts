import { Component, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslocoPipe } from '@jsverse/transloco';
import { RefreshButtonComponent } from '../refresh-button/refresh-button';

@Component({
  selector: 'mns-page-shell',
  // `title` is an input; drop the static host attribute so the browser shows no native tooltip.
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [MatCardModule, TranslocoPipe, RefreshButtonComponent],
  template: `
    <section class="app-page content-page" animate.enter="app-fade-in">
      <mat-card class="app-card content-shell">
        <header class="app-header">
          <div>
            <h1>{{ title() | transloco }}</h1>
            @if (description()) {
              <p>{{ description() | transloco }}</p>
            }
            @if (identity()) {
              <p>
                {{ identity() }}<span class="record-uuid">{{ recordId() }}</span>
              </p>
            }
          </div>
          <div class="header-actions">
            <app-refresh-button
              [loading]="loading()"
              [disabled]="refreshDisabled()"
              (refresh)="refresh.emit()"
            />
          </div>
        </header>
        <div class="content-page-body" [attr.aria-busy]="loading()"><ng-content /></div>
        <ng-content select="[pageFooter]" />
      </mat-card>
    </section>
  `,
})
export class PageShellComponent {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly identity = input('');
  readonly recordId = input('');
  readonly loading = input(false);
  readonly refreshDisabled = input(false);
  readonly refresh = output<void>();
}
