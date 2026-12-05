import { ISP_ACCOUNT_LOOKUP } from './isp-account-context';
import { toSignal } from '@angular/core/rxjs-interop';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../services/api.service';
import { MnsSearchSelectFieldComponent } from '../forms/mns-search-select-field/mns-search-select-field';

type Account = Record<string, unknown>;
@Component({
  selector: 'mns-isp-account-selector',
  standalone: true,
  imports: [MnsSearchSelectFieldComponent, TranslocoPipe],
  template: `
    @if (fixed()) {
      <p>{{ 'ispAccount.context' | transloco }}: {{ selectedName() }}</p>
    } @else {
      <mns-search-select-field
        [label]="'ispAccount.context' | transloco"
        [help]="'ispAccount.contextHelp' | transloco"
        [value]="selected()"
        [options]="options()"
        [remoteSearch]="true"
        [loading]="accounts.isLoading()"
        [loadError]="!!accounts.error()"
        [hasPrevious]="offset() > 0"
        [hasNext]="offset() + 50 < accountPage().total"
        (searchChange)="search.set($event); offset.set(0)"
        (pageChange)="page($event)"
        (valueChange)="select($event)"
      />
    }
  `,
})
export class IspAccountSelectorComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(TranslocoService);
  private readonly language = toSignal(this.i18n.langChanges$, {
    initialValue: this.i18n.getActiveLang(),
  });
  readonly fixed = input(false);
  readonly accountUUID = input<string | null | undefined>(undefined);
  readonly selected = computed(() =>
    this.accountUUID() === undefined
      ? (this.route.snapshot.queryParamMap.get('accountUUID') ?? '')
      : (this.accountUUID() ?? ''),
  );
  readonly search = signal('');
  readonly offset = signal(0);
  readonly current = resource<Account | null, string | undefined>({
    params: () => this.selected() || undefined,
    defaultValue: null as Account | null,
    loader: async ({ params }) =>
      (
        await this.api.get<{ data: { item: Account } }>(
          `isp/accounts/${encodeURIComponent(params)}`,
        )
      ).data.item,
  });
  readonly accounts = resource({
    params: () => (this.fixed() ? undefined : { search: this.search(), offset: this.offset() }),
    defaultValue: { items: [] as Account[], total: 0 },
    loader: async ({ params }) =>
      (
        await this.api.get<{ data: { items: Account[]; total: number } }>(
          `${ISP_ACCOUNT_LOOKUP.endpoint}&limit=50&offset=${params.offset}&search=${encodeURIComponent(params.search)}`,
        )
      ).data,
  });
  readonly accountPage = computed(() =>
    this.accounts.hasValue() ? this.accounts.value() : { items: [] as Account[], total: 0 },
  );
  readonly selectedName = computed(() => {
    this.language();
    const current = this.current.hasValue() ? this.current.value() : null;
    return this.selected()
      ? String(current?.['IanName'] ?? this.i18n.translate('ispAccount.unavailable'))
      : this.i18n.translate('ispAccount.internal');
  });
  readonly options = computed(() => {
    this.language();
    const rows = [...this.accountPage().items];
    const current = this.current.hasValue() ? this.current.value() : null;
    if (current && !rows.some((row) => row[ISP_ACCOUNT_LOOKUP.uuidField] === current['IanUUID']))
      rows.unshift(current);
    return [
      { value: '', label: this.i18n.translate('ispAccount.internal') },
      ...rows.map((row) => ({
        value: String(row[ISP_ACCOUNT_LOOKUP.uuidField]),
        label: String(row[ISP_ACCOUNT_LOOKUP.labelField]),
      })),
    ];
  });
  page(direction: number) {
    this.offset.update((value) => Math.max(0, value + direction * 50));
  }
  select(value: unknown) {
    if (typeof value !== 'string' || value === this.selected()) return;
    const tree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { accountUUID: value || null, workspaceUUID: null },
    });
    // Recreate the page and all captured clients; an in-flight dialog never changes account.
    window.location.assign(this.router.serializeUrl(tree));
  }
}
