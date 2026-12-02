// crud-template-exempt: Sales AI analysis actions and narrative results, per sales-seller-program section 10.3; no record list.
import { Component, DestroyRef, computed, effect, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SystemParameterService } from '../../../services/system-parameter.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';

const actions = [
  { feature: 'sale.seller_ranking', label: 'sellerAi.ranking', permission: 'tenant.sale.sellers.report.read' },
  { feature: 'sale.sale_suggestion', label: 'sellerAi.suggestion', permission: 'tenant.sale.quotations.read' },
  { feature: 'pos.discount_alert', label: 'sellerAi.discount', permission: 'tenant.pos.sales.read' },
] as const;
type Feature = (typeof actions)[number]['feature'];
interface Analysis {
  feature: Feature;
  period: { from: string; until: string };
  summary: string;
  highlights: string[];
  recommendations: string[];
}
interface Seller { SaleSellerUUID: string; EmployeeName: string }
function currentPeriod() {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return { from: `${month}-01`, until: `${month}-${new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()}` };
}
function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

@Component({
  selector: 'app-sale-seller-ai',
  standalone: true,
  imports: [PageShellComponent, MatButtonModule, MatFormFieldModule, MatInputModule, TranslocoPipe, MnsSearchSelectFieldComponent],
  template: `
    <mns-page-shell title="sellerAi.title" description="sellerAi.description"
      [loading]="busy()" [refreshDisabled]="busy()" (refresh)="reset()">
      <div class="form-grid">
        <mat-form-field appearance="outline" floatLabel="always">
          <mat-label>{{ 'From day' | transloco }}</mat-label>
          <input matInput type="date" required [value]="from()" [disabled]="busy()"
            (input)="from.set($any($event.target).value); clearResult()" />
        </mat-form-field>
        <mat-form-field appearance="outline" floatLabel="always">
          <mat-label>{{ 'Until day' | transloco }}</mat-label>
          <input matInput type="date" required [value]="until()" [disabled]="busy()"
            (input)="until.set($any($event.target).value); clearResult()" />
        </mat-form-field>
        <mns-search-select-field [label]="'Seller' | transloco" [value]="seller()"
          [options]="sellerOptions()" [clearable]="true" [remoteSearch]="true"
          [disabled]="busy()" [loading]="sellers.isLoading()" [loadError]="!!sellers.error()"
          [hasPrevious]="offset() > 0" [hasNext]="hasNext()"
          (valueChange)="selectSeller($event)" (searchChange)="search.set($event); offset.set(0)"
          (pageChange)="movePage($event)" />
      </div>
      <div class="form-grid">
        @for (action of actions; track action.feature) {
          <button mat-stroked-button type="button" [disabled]="busy() || !allowed(action.permission)"
            (click)="analyze(action.feature)">{{ action.label | transloco }}</button>
        }
      </div>
      @if (busy()) { <p role="status">{{ 'sellerAi.loading' | transloco }}</p> }
      @if (error()) { <p role="alert">{{ error() | transloco }}</p> }
      @if (result(); as analysis) {
        <section aria-live="polite">
          <h2>{{ resultLabel() | transloco }}</h2>
          <p>{{ analysis.period.from }} – {{ analysis.period.until }}</p>
          <h3>{{ 'sellerAi.summary' | transloco }}</h3>
          <p>{{ analysis.summary }}</p>
          <h3>{{ 'sellerAi.highlights' | transloco }}</h3>
          @for (highlight of analysis.highlights; track $index) { <p>{{ highlight }}</p> }
          <h3>{{ 'sellerAi.recommendations' | transloco }}</h3>
          @for (recommendation of analysis.recommendations; track $index) { <p>{{ recommendation }}</p> }
        </section>
      }
    </mns-page-shell>
  `,
})
export class SaleSellerAiPage {
  private readonly baseApi = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly parameters = inject(SystemParameterService);
  private readonly i18n = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly context = computed(() => JSON.stringify([this.parameters.context(), this.query().get('accountUUID'), this.query().get('workspaceUUID')]));
  private readonly api = computed(() => {
    this.context();
    const account = this.query().get('accountUUID');
    return account ? this.baseApi.withCommerceAccount(account, this.query().get('workspaceUUID')) : this.baseApi;
  });
  readonly actions = actions;
  readonly from = signal(currentPeriod().from);
  readonly until = signal(currentPeriod().until);
  readonly seller = signal('');
  readonly search = signal('');
  readonly offset = signal(0);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly result = signal<Analysis | null>(null);
  private selectedSeller: { value: string; label: string } | null = null;
  private generation = 0;
  readonly resultLabel = computed(() => actions.find(action => action.feature === this.result()?.feature)?.label ?? 'sellerAi.title');
  readonly sellers = resource({
    params: () => ({ api: this.api(), search: this.search(), offset: this.offset() }),
    loader: async ({ params }) => {
      const query = new URLSearchParams({ search: params.search, limit: '50', offset: String(params.offset) });
      return (await params.api.get<{ data: { items: Seller[]; total: number } }>(`sale/sellers?${query}`, { silent: true })).data;
    },
  });
  readonly sellerOptions = computed(() => {
    const options = (this.sellers.hasValue() ? this.sellers.value().items : []).map(row => ({ value: row.SaleSellerUUID, label: row.EmployeeName }));
    const selected = this.seller();
    return selected && this.selectedSeller && !options.some(option => option.value === selected) ? [this.selectedSeller, ...options] : options;
  });
  readonly hasNext = computed(() => this.sellers.hasValue() && this.offset() + 50 < this.sellers.value().total);

  constructor() {
    effect(() => { this.context(); this.reset(); });
  }
  allowed(permission: string): boolean {
    return hasEffectivePermission(this.auth.user()?.permissions ?? [], permission);
  }
  selectSeller(value: unknown): void {
    const uuid = typeof value === 'string' ? value : '';
    this.selectedSeller = this.sellerOptions().find(option => option.value === uuid) ?? null;
    this.seller.set(uuid);
    this.clearResult();
  }
  movePage(delta: number): void { this.offset.update(value => Math.max(0, value + delta * 50)); }
  clearResult(): void { this.result.set(null); this.error.set(''); }
  reset(): void {
    ++this.generation;
    this.busy.set(false);
    this.clearResult();
    this.seller.set('');
    this.selectedSeller = null;
    this.search.set('');
    this.offset.set(0);
    const period = currentPeriod();
    this.from.set(period.from);
    this.until.set(period.until);
  }
  async analyze(feature: Feature): Promise<void> {
    const action = actions.find(item => item.feature === feature);
    if (this.busy() || !action || !this.allowed(action.permission)) return;
    this.clearResult();
    if (!validDay(this.from()) || !validDay(this.until()) || this.from() > this.until()) {
      this.error.set('Enter a valid inclusive period in YYYY-MM-DD format.');
      return;
    }
    const ticket = ++this.generation;
    const context = this.context();
    const parameterContext = this.parameters.contextKey();
    const current = () => ticket === this.generation && !this.destroyRef.destroyed && context === this.context() && parameterContext === this.parameters.contextKey();
    this.busy.set(true);
    try {
      const response = await this.api().post<{ data: Analysis }>('sale/sellers/ai/analyze', {
        feature, from: this.from(), until: this.until(),
        ...(this.seller() ? { sellerUUID: this.seller() } : {}), language: this.i18n.getActiveLang(),
      }, { silent: true });
      if (current()) this.result.set(response.data);
    } catch {
      if (current()) this.error.set('sellerAi.unavailable');
    } finally {
      if (current()) this.busy.set(false);
    }
  }
}
