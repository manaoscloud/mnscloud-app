// crud-template-exempt: monthly read-only analysis uses DetailPageComponent and two global tables over the API report.
import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../../services/auth.service';
import { TenantService } from '../../../services/tenant.service';
import { DetailPageComponent } from '../../../shared/pages/detail-page';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import {
  defineGlobalTable,
  GlobalTableComponent,
} from '../../../shared/crud/configurable-crud/global-table';
import { CHANNEL_KINDS, channelKindIcon } from '../conversation-options';
import { ConversationUsageService, USAGE_COUNTERS, usageMonths } from './usage.service';

@Component({
  selector: 'app-conversations-usage',
  standalone: true,
  imports: [
    DetailPageComponent,
    MnsSearchSelectFieldComponent,
    GlobalTableComponent,
    TranslocoPipe,
  ],
  templateUrl: './usage.html',
})
export class ConversationsUsagePage {
  private readonly service = inject(ConversationUsageService);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantService);
  private readonly i18n = inject(TranslocoService);
  private readonly language = toSignal(this.i18n.langChanges$, {
    initialValue: this.i18n.getActiveLang(),
  });
  readonly months = computed(() => usageMonths(new Date(), this.language()));
  readonly month = signal(usageMonths()[0].value);
  private readonly context = computed(() =>
    JSON.stringify([
      this.auth.user(),
      this.auth.sessionGeneration(),
      this.tenant.selectedTenant()?.EnvironmentUUID,
    ]),
  );
  private readonly selection = signal({ context: '', uuid: '', label: '' });
  readonly account = computed(() =>
    this.selection().context === this.context() ? this.selection().uuid : '',
  );
  readonly search = signal('');
  readonly offset = signal(0);
  readonly report = resource({
    params: () =>
      this.auth.user()
        ? { month: this.month(), account: this.account(), context: this.context() }
        : undefined,
    loader: ({ params }) => this.service.summary(params.month, params.account),
  });
  readonly accounts = resource({
    params: () =>
      this.auth.user()
        ? { search: this.search(), offset: this.offset(), context: this.context() }
        : undefined,
    loader: ({ params }) => this.service.accounts(params.search, params.offset),
  });
  readonly accountOptions = computed(() => {
    const options = (this.accounts.hasValue() ? this.accounts.value().items : []).map((row) => ({
      value: row.CvaUUID,
      label: row.CvaName,
    }));
    if (this.account() && !options.some((option) => option.value === this.account()))
      options.unshift({ value: this.account(), label: this.selection().label });
    this.language();
    return [{ value: '', label: this.i18n.translate('conversationUsage.allAccounts') }, ...options];
  });
  readonly data = computed(() => (this.report.hasValue() ? this.report.value() : undefined));
  readonly metrics = computed(() => {
    const totals = this.data()?.totals;
    return totals
      ? [...USAGE_COUNTERS, 'activeMembers' as const].map((key) => ({ key, value: totals[key] }))
      : [];
  });
  readonly rows = computed(() =>
    (this.data()?.rows ?? []).map((row) => ({
      ...row,
      key: `${row.accountUUID ?? 'internal'}:${row.connectionUUID}`,
    })),
  );
  readonly members = computed(() => this.data()?.members.map((row) => ({ ...row })) ?? []);
  readonly usageTable = defineGlobalTable({
    key: 'conversations-usage',
    uuidField: 'key',
    emptyLabel: 'conversationUsage.empty',
    columns: [
      {
        id: 'account',
        field: 'accountName',
        label: 'Account',
        value: (row, translate) =>
          String(row['accountName'] ?? translate('conversationUsage.internal')),
      },
      { id: 'connection', field: 'connectionName', label: 'Channel connection' },
      {
        id: 'kind',
        field: 'connectionKind',
        label: 'Channel',
        options: CHANNEL_KINDS,
        icon: (row) => channelKindIcon(row['connectionKind']),
      },
      ...USAGE_COUNTERS.map((key) => ({
        id: key,
        field: key,
        label: `conversationUsage.${key}`,
        kind: 'number' as const,
      })),
    ],
  });
  readonly membersTable = defineGlobalTable({
    key: 'conversations-usage-members',
    uuidField: 'accountUUID',
    emptyLabel: 'conversationUsage.noMembers',
    columns: [
      { id: 'account', field: 'accountName', label: 'Account' },
      {
        id: 'members',
        field: 'activeMembers',
        label: 'conversationUsage.activeMembers',
        kind: 'number',
      },
    ],
  });
  selectMonth(value: unknown): void {
    if (typeof value === 'string') this.month.set(value);
  }
  selectAccount(value: unknown): void {
    const uuid = typeof value === 'string' ? value : '';
    this.selection.set({
      context: this.context(),
      uuid,
      label: this.accountOptions().find((option) => option.value === uuid)?.label ?? '',
    });
  }
  searchAccounts(value: string): void {
    this.offset.set(0);
    this.search.set(value);
  }
  pageAccounts(direction: number): void {
    this.offset.update((offset) => Math.max(0, offset + direction * 50));
  }
  hasNextAccounts(): boolean {
    return (
      this.accounts.hasValue() &&
      this.offset() + this.accounts.value().items.length < this.accounts.value().total
    );
  }
  refresh(): void {
    this.report.reload();
    this.accounts.reload();
  }
}
