import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

export type HorizontalBarTone = 'chart-1' | 'chart-2' | 'warning' | 'danger';

export interface HorizontalBarItem {
  key: string;
  label: string;
  translateLabel?: boolean;
  value: number;
  formattedValue: string;
  count: number;
  formattedCount: string;
  route?: string;
  queryParams?: Record<string, string>;
  tone?: HorizontalBarTone;
}

/**
 * Shared horizontal bar chart for aging and categorical breakdowns.
 * Renders accessible list rows with optional RouterLink drill-downs and empty state.
 */
@Component({
  selector: 'mns-horizontal-bar-chart',
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  template: `
    <figure class="mns-hbar-chart" [attr.aria-labelledby]="captionId">
      <figcaption class="mns-hbar-header" [id]="captionId">
        <strong>{{ title() | transloco }}</strong>
        @if (subtitle()) {
          <span>{{ subtitle() | transloco }}</span>
        }
      </figcaption>
      @if (hasNonZero()) {
        <ul class="mns-hbar-list">
          @for (bar of bars(); track bar.key) {
            <li>
              @if (bar.route) {
                <a
                  class="mns-hbar-row"
                  [routerLink]="bar.route"
                  [queryParams]="bar.queryParams ?? null"
                  [attr.aria-label]="ariaLabel(bar)"
                >
                  <span class="mns-hbar-label">{{
                    bar.translateLabel === false ? bar.label : (bar.label | transloco)
                  }}</span>
                  <span class="mns-hbar-track" aria-hidden="true">
                    <i
                      class="mns-hbar-fill"
                      [class]="'mns-hbar-fill tone-' + (bar.tone ?? 'chart-1')"
                      [style.width.%]="bar.percent"
                    ></i>
                  </span>
                  <span class="mns-hbar-value">
                    <strong>{{ bar.formattedValue }}</strong>
                    @if (bar.formattedCount) {
                      <small>({{ bar.formattedCount }})</small>
                    }
                  </span>
                </a>
              } @else {
                <div class="mns-hbar-row" [attr.aria-label]="ariaLabel(bar)">
                  <span class="mns-hbar-label">{{
                    bar.translateLabel === false ? bar.label : (bar.label | transloco)
                  }}</span>
                  <span class="mns-hbar-track" aria-hidden="true">
                    <i
                      class="mns-hbar-fill"
                      [class]="'mns-hbar-fill tone-' + (bar.tone ?? 'chart-1')"
                      [style.width.%]="bar.percent"
                    ></i>
                  </span>
                  <span class="mns-hbar-value">
                    <strong>{{ bar.formattedValue }}</strong>
                    @if (bar.formattedCount) {
                      <small>({{ bar.formattedCount }})</small>
                    }
                  </span>
                </div>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="empty-state">
          {{ emptyLabel() | transloco }}
          @if (emptyRoute() && emptyActionLabel()) {
            <a [routerLink]="emptyRoute()" [queryParams]="emptyQueryParams() ?? null">
              {{ emptyActionLabel() | transloco }}
            </a>
          }
        </p>
      }
    </figure>
  `,
})
export class HorizontalBarChartComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly items = input.required<HorizontalBarItem[]>();
  readonly emptyLabel = input('No records found.');
  readonly emptyRoute = input<string | null>(null);
  readonly emptyQueryParams = input<Record<string, string> | null>(null);
  readonly emptyActionLabel = input('');

  readonly captionId = `mns-hbar-${Math.random().toString(36).slice(2, 9)}`;

  readonly maxValue = computed(() =>
    this.items().reduce((max, item) => Math.max(max, Math.max(0, item.value)), 0),
  );

  readonly hasNonZero = computed(() =>
    this.items().some((item) => item.value > 0 || item.count > 0),
  );

  readonly bars = computed(() => {
    const max = this.maxValue();
    return this.items().map((item) => ({
      ...item,
      percent:
        max > 0 && item.value > 0
          ? Math.max(4, Math.min(100, Math.round((item.value / max) * 100)))
          : 0,
    }));
  });

  ariaLabel(bar: HorizontalBarItem): string {
    return bar.formattedCount
      ? `${bar.label}: ${bar.formattedValue} (${bar.formattedCount})`
      : `${bar.label}: ${bar.formattedValue}`;
  }
}
