import { Component, computed, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { niceMax } from './trend-chart';

export interface CashFlowPoint {
  bucket: string;
  inAmount: number;
  outAmount: number;
  netAmount: number;
  balance?: number | null;
}

export interface CashFlowSeriesLabels {
  in: string;
  out: string;
  net: string;
  balance?: string;
}

const SVG_WIDTH = 640;
const SVG_HEIGHT = 220;
const PAD_LEFT = 64;
const PAD_RIGHT = 12;
const PAD_TOP = 14;
const PAD_BOTTOM = 26;
const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

/**
 * Shared grouped-bar (in/out) + net-line SVG chart for cash flow and projections.
 * Uses --mns-chart-1/2/3 tokens, Intl axis labels, hover/focus tooltip, and an accessible
 * table alternative ("View table" toggle + screen-reader summary list).
 */
@Component({
  selector: 'mns-cash-flow-chart',
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    <figure class="mns-cashflow-chart" [attr.aria-labelledby]="captionId">
      <figcaption class="mns-cashflow-header" [id]="captionId">
        <div class="mns-cashflow-heading">
          <strong>{{ title() | transloco }}</strong>
          @if (subtitle()) {
            <span>{{ subtitle() | transloco }}</span>
          }
        </div>
        <div class="mns-cashflow-controls">
          @if (horizons().length) {
            <div class="mns-cashflow-seg" role="group" [attr.aria-label]="title() | transloco">
              @for (h of horizons(); track h) {
                <button
                  type="button"
                  [class.is-active]="horizon() === h"
                  [attr.aria-pressed]="horizon() === h"
                  (click)="horizonChange.emit(h)"
                >
                  {{
                    horizonLabel()
                      ? (horizonLabel() | transloco: { days: h })
                      : h + 'd'
                  }}
                </button>
              }
            </div>
          }
          @if (points().length) {
            <button
              type="button"
              class="mns-cashflow-toggle"
              [attr.aria-pressed]="viewMode() === 'table'"
              (click)="toggleView()"
            >
              {{
                (viewMode() === 'table' ? viewChartLabel() : viewTableLabel()) | transloco
              }}
            </button>
          }
        </div>
      </figcaption>

      @if (!points().length) {
        <p class="empty-state">{{ emptyLabel() | transloco }}</p>
      } @else {
        <div class="mns-cashflow-legend">
          <span class="mns-trend-legend-item">
            <i class="mns-trend-swatch series-0" aria-hidden="true"></i>
            {{ seriesLabels().in | transloco }}
          </span>
          <span class="mns-trend-legend-item">
            <i class="mns-trend-swatch series-1" aria-hidden="true"></i>
            {{ seriesLabels().out | transloco }}
          </span>
          <span class="mns-trend-legend-item">
            <i class="mns-cashflow-line-swatch" aria-hidden="true"></i>
            {{ seriesLabels().net | transloco }}
          </span>
          @if (hasBalance()) {
            <span class="mns-trend-legend-item">
              <i class="mns-cashflow-balance-swatch" aria-hidden="true"></i>
              {{ (seriesLabels().balance ?? 'Balance') | transloco }}
            </span>
          }
        </div>

        @if (viewMode() === 'chart') {
          <div class="mns-cashflow-stage" (mouseleave)="activeIndex.set(null)">
            <svg
              [attr.viewBox]="'0 0 ' + svgWidth + ' ' + svgHeight"
              role="img"
              [attr.aria-labelledby]="captionId"
            >
              @for (tick of yTicks(); track tick.value) {
                <line
                  class="mns-cashflow-grid"
                  [attr.x1]="padLeft"
                  [attr.x2]="svgWidth - padRight"
                  [attr.y1]="tick.y"
                  [attr.y2]="tick.y"
                />
                <text
                  class="mns-cashflow-axis-label"
                  [attr.x]="padLeft - 6"
                  [attr.y]="tick.y + 4"
                  text-anchor="end"
                >
                  {{ tick.label }}
                </text>
              }

              @if (yMin() < 0) {
                <line
                  class="mns-cashflow-zero"
                  [attr.x1]="padLeft"
                  [attr.x2]="svgWidth - padRight"
                  [attr.y1]="yZero()"
                  [attr.y2]="yZero()"
                />
              }

              @for (bar of buckets(); track bar.bucket; let idx = $index) {
                <rect
                  class="mns-cashflow-bar-in"
                  [attr.x]="bar.inX"
                  [attr.y]="bar.inY"
                  [attr.width]="bar.barWidth"
                  [attr.height]="bar.inHeight"
                  rx="2"
                />
                <rect
                  class="mns-cashflow-bar-out"
                  [attr.x]="bar.outX"
                  [attr.y]="bar.outY"
                  [attr.width]="bar.barWidth"
                  [attr.height]="bar.outHeight"
                  rx="2"
                />
              }

              @if (netLinePoints()) {
                <polyline class="mns-cashflow-net-line" [attr.points]="netLinePoints()" />
              }

              @if (hasBalance() && balanceLinePoints()) {
                <polyline class="mns-cashflow-balance-line" [attr.points]="balanceLinePoints()" />
              }

              @for (bar of buckets(); track bar.bucket; let idx = $index) {
                @if (showDots() || activeIndex() === idx) {
                  <circle
                    class="mns-cashflow-net-dot"
                    [attr.cx]="bar.centerX"
                    [attr.cy]="bar.netY"
                    [attr.r]="activeIndex() === idx ? 4.5 : 3"
                  />
                  @if (bar.balanceY !== null) {
                    <circle
                      class="mns-cashflow-balance-dot"
                      [attr.cx]="bar.centerX"
                      [attr.cy]="bar.balanceY"
                      [attr.r]="activeIndex() === idx ? 4.5 : 3"
                    />
                  }
                }
                <rect
                  class="mns-cashflow-hit"
                  [class.is-active]="activeIndex() === idx"
                  [attr.x]="bar.slotX"
                  [attr.y]="padTop"
                  [attr.width]="bar.slotWidth"
                  [attr.height]="plotHeight"
                  tabindex="0"
                  role="button"
                  [attr.aria-label]="bar.ariaLabel"
                  (mouseenter)="activeIndex.set(idx)"
                  (focus)="activeIndex.set(idx)"
                  (blur)="activeIndex.set(null)"
                />
              }

              @for (xTick of xTicks(); track xTick.index) {
                <text
                  class="mns-cashflow-axis-label"
                  [attr.x]="xTick.x"
                  [attr.y]="svgHeight - 6"
                  text-anchor="middle"
                >
                  {{ xTick.label }}
                </text>
              }
            </svg>

            @if (tooltip(); as tip) {
              <div class="mns-trend-tooltip" [style.left.%]="tip.left" [style.right.%]="tip.right">
                <strong>{{ tip.label }}</strong>
                <span>
                  <i class="mns-trend-swatch" style="background: var(--mns-chart-1)"></i>
                  {{ seriesLabels().in | transloco }}: {{ tip.inFormatted }}
                </span>
                <span>
                  <i class="mns-trend-swatch" style="background: var(--mns-chart-2)"></i>
                  {{ seriesLabels().out | transloco }}: {{ tip.outFormatted }}
                </span>
                <span>
                  <i class="mns-cashflow-line-swatch"></i>
                  {{ seriesLabels().net | transloco }}: {{ tip.netFormatted }}
                </span>
                @if (tip.balanceFormatted !== null) {
                  <span>
                    <i class="mns-cashflow-balance-swatch"></i>
                    {{ (seriesLabels().balance ?? 'Balance') | transloco }}: {{ tip.balanceFormatted }}
                  </span>
                }
              </div>
            }
          </div>

          <ul class="mns-trend-sr">
            @for (bar of buckets(); track bar.bucket) {
              <li>{{ bar.ariaLabel }}</li>
            }
          </ul>
        } @else {
          <div class="mns-cashflow-table" role="table" [attr.aria-label]="title() | transloco">
            <div class="mns-cashflow-table-row is-head" [class.has-balance]="hasBalance()" role="row">
              <span role="columnheader">{{ tablePeriodLabel() | transloco }}</span>
              <span role="columnheader">{{ seriesLabels().in | transloco }}</span>
              <span role="columnheader">{{ seriesLabels().out | transloco }}</span>
              <span role="columnheader">{{ seriesLabels().net | transloco }}</span>
              @if (hasBalance()) {
                <span role="columnheader">{{ (seriesLabels().balance ?? 'Balance') | transloco }}</span>
              }
            </div>
            @for (bar of buckets(); track bar.bucket) {
              <div class="mns-cashflow-table-row" [class.has-balance]="hasBalance()" role="row">
                <span role="cell">{{ bar.label }}</span>
                <span role="cell">{{ bar.inFormatted }}</span>
                <span role="cell">{{ bar.outFormatted }}</span>
                <span role="cell">{{ bar.netFormatted }}</span>
                @if (hasBalance()) {
                  <span role="cell">{{ bar.balanceFormatted ?? '—' }}</span>
                }
              </div>
            }
          </div>
        }
      }
    </figure>
  `,
})
export class CashFlowChartComponent {
  private static nextId = 0;

  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly points = input.required<CashFlowPoint[]>();
  readonly granularity = input<'day' | 'month'>('day');
  readonly seriesLabels = input<CashFlowSeriesLabels>({
    in: 'In',
    out: 'Out',
    net: 'Net',
  });
  readonly format = input<(value: number) => string>((value) => String(Math.round(value)));
  readonly language = input('en-US');
  readonly emptyLabel = input('No records found.');
  readonly viewTableLabel = input('View table');
  readonly viewChartLabel = input('View chart');
  readonly tablePeriodLabel = input('Period');
  readonly horizons = input<number[]>([]);
  readonly horizon = input(30);
  readonly horizonLabel = input('');
  readonly horizonChange = output<number>();

  readonly captionId = `mns-cashflow-${CashFlowChartComponent.nextId++}`;
  readonly svgWidth = SVG_WIDTH;
  readonly svgHeight = SVG_HEIGHT;
  readonly padLeft = PAD_LEFT;
  readonly padRight = PAD_RIGHT;
  readonly padTop = PAD_TOP;
  readonly plotHeight = PLOT_HEIGHT;

  readonly viewMode = signal<'chart' | 'table'>('chart');
  readonly activeIndex = signal<number | null>(null);

  toggleView() {
    this.viewMode.update((mode) => (mode === 'chart' ? 'table' : 'chart'));
  }

  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(
        this.language(),
        this.granularity() === 'month'
          ? { month: 'short', year: '2-digit', timeZone: 'UTC' }
          : { day: '2-digit', month: '2-digit', timeZone: 'UTC' },
      ),
  );

  formatBucket(bucket: string): string {
    const date = new Date(`${bucket.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? bucket : this.dateFormat().format(date);
  }

  readonly hasBalance = computed(() =>
    this.points().some((p) => p.balance !== undefined && p.balance !== null),
  );

  readonly bounds = computed(() => {
    const pts = this.points();
    let maxVal = 0;
    let minVal = 0;
    for (const p of pts) {
      maxVal = Math.max(maxVal, p.inAmount, p.outAmount, p.netAmount);
      minVal = Math.min(minVal, p.netAmount, p.inAmount, p.outAmount);
      if (p.balance !== undefined && p.balance !== null) {
        maxVal = Math.max(maxVal, p.balance);
        minVal = Math.min(minVal, p.balance);
      }
    }
    if (maxVal === 0 && minVal === 0) {
      return { yMin: 0, yMax: 1 };
    }
    const yMax = maxVal > 0 ? niceMax(maxVal) : 0;
    const yMin = minVal < 0 ? -niceMax(Math.abs(minVal)) : 0;
    return { yMin, yMax: yMax === yMin ? yMin + 1 : yMax };
  });

  readonly yMin = computed(() => this.bounds().yMin);
  readonly yMax = computed(() => this.bounds().yMax);

  private valueToY(value: number): number {
    const { yMin, yMax } = this.bounds();
    const span = yMax - yMin || 1;
    return PAD_TOP + ((yMax - value) / span) * PLOT_HEIGHT;
  }

  readonly yZero = computed(() => this.valueToY(0));

  readonly yTicks = computed(() => {
    const { yMin, yMax } = this.bounds();
    const fmt = this.format();
    const values = yMin < 0 ? [yMax, 0, yMin] : [yMax, yMax / 2, 0];
    return values.map((value) => ({
      value,
      y: this.valueToY(value),
      label: fmt(value),
    }));
  });

  readonly showDots = computed(() => this.points().length <= 35);

  readonly buckets = computed(() => {
    const pts = this.points();
    const n = pts.length;
    if (!n) return [];
    const fmt = this.format();
    const zeroY = this.yZero();
    const slotWidth = PLOT_WIDTH / n;
    const innerGap = Math.min(4, slotWidth * 0.12);
    const barWidth = Math.max(1.5, Math.min(18, (slotWidth - innerGap * 3) / 2));
    const pairWidth = barWidth * 2 + innerGap;

    return pts.map((point, index) => {
      const slotX = PAD_LEFT + index * slotWidth;
      const centerX = slotX + slotWidth / 2;
      const pairStartX = centerX - pairWidth / 2;

      const inTopY = this.valueToY(Math.max(0, point.inAmount));
      const outTopY = this.valueToY(Math.max(0, point.outAmount));
      const netY = this.valueToY(point.netAmount);
      const hasBal = point.balance !== undefined && point.balance !== null;
      const balanceY = hasBal ? this.valueToY(Number(point.balance)) : null;
      const label = this.formatBucket(point.bucket);
      const inFormatted = fmt(point.inAmount);
      const outFormatted = fmt(point.outAmount);
      const netFormatted = fmt(point.netAmount);
      const balanceFormatted = hasBal ? fmt(Number(point.balance)) : null;

      return {
        bucket: point.bucket,
        label,
        slotX,
        slotWidth,
        centerX,
        barWidth,
        inX: pairStartX,
        inY: inTopY,
        inHeight: Math.max(0, zeroY - inTopY),
        outX: pairStartX + barWidth + innerGap,
        outY: outTopY,
        outHeight: Math.max(0, zeroY - outTopY),
        netY,
        balanceY,
        inFormatted,
        outFormatted,
        netFormatted,
        balanceFormatted,
        ariaLabel: balanceFormatted
          ? `${label}: ${inFormatted} / ${outFormatted} / ${netFormatted} / ${balanceFormatted}`
          : `${label}: ${inFormatted} / ${outFormatted} / ${netFormatted}`,
      };
    });
  });

  readonly netLinePoints = computed(() =>
    this.buckets()
      .map((bar) => `${bar.centerX.toFixed(1)},${bar.netY.toFixed(1)}`)
      .join(' '),
  );

  readonly balanceLinePoints = computed(() =>
    this.buckets()
      .filter((bar) => bar.balanceY !== null)
      .map((bar) => `${bar.centerX.toFixed(1)},${Number(bar.balanceY).toFixed(1)}`)
      .join(' '),
  );

  readonly xTicks = computed(() => {
    const list = this.buckets();
    const n = list.length;
    if (!n) return [];
    if (n <= 6) {
      return list.map((bar, index) => ({ index, x: bar.centerX, label: bar.label }));
    }
    const maxLabels = 6;
    const indices = new Set<number>([0, n - 1]);
    for (let i = 1; i < maxLabels - 1; i++) {
      indices.add(Math.round((i * (n - 1)) / (maxLabels - 1)));
    }
    return Array.from(indices)
      .sort((a, b) => a - b)
      .map((index) => ({ index, x: list[index].centerX, label: list[index].label }));
  });

  readonly tooltip = computed(() => {
    const idx = this.activeIndex();
    const list = this.buckets();
    if (idx === null || !list[idx]) return null;
    const bar = list[idx];
    const centerPct = list.length > 1 ? ((idx + 0.5) / list.length) * 100 : 50;
    return centerPct <= 50
      ? { ...bar, left: centerPct, right: null }
      : { ...bar, left: null, right: 100 - centerPct };
  });
}
