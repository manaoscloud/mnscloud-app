import { Component, computed, inject, resource, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { GlobalTableComponent, defineGlobalTable } from '../../../shared/crud/configurable-crud/global-table';
import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { PageShellComponent } from '../../../shared/pages/page-shell';

export type CyberNotificationCategory = 'urgent' | 'protection' | 'patches' | 'resolved' | 'digest';

export interface CyberNotificationRecipient extends ConfigurableCrudRecord {
  memberUUID: string;
  name: string;
  email: string | null;
  isOwner: boolean;
  isSelf: boolean;
  urgent: boolean;
  protection: boolean;
  patches: boolean;
  resolved: boolean;
  digest: boolean;
  editableCategories: string[];
}

export interface CyberNotificationEvent extends ConfigurableCrudRecord {
  occurredAt: string;
  memberName: string;
  category: string;
  oldEmail: boolean;
  newEmail: boolean;
  changedByName: string;
}

const CATEGORY_DEFINITIONS: ReadonlyArray<{
  category: CyberNotificationCategory;
  label: string;
  tooltip?: string;
}> = [
  { category: 'urgent', label: 'cyberSecurity.notifications.urgent' },
  { category: 'protection', label: 'cyberSecurity.notifications.protection' },
  { category: 'patches', label: 'cyberSecurity.notifications.patches' },
  { category: 'resolved', label: 'cyberSecurity.notifications.resolved' },
  {
    category: 'digest',
    label: 'cyberSecurity.notifications.digest',
    tooltip: 'cyberSecurity.notifications.digestHint',
  },
];

@Component({
  selector: 'app-cyber-security-notifications',
  standalone: true,
  imports: [GlobalTableComponent, PageShellComponent, TranslocoPipe],
  templateUrl: './notifications.html',
  styleUrl: './notifications.scss',
})
export class CyberSecurityNotificationsPage {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);

  readonly rows = signal<readonly CyberNotificationRecipient[]>([]);
  readonly events = signal<readonly CyberNotificationEvent[]>([]);
  readonly canManage = signal(false);
  readonly page = resource({
    defaultValue: true,
    loader: () => this.fetchData(),
  });
  readonly loading = computed(() => this.page.isLoading());

  readonly recipientTable = defineGlobalTable({
    key: 'cyber-security/notification-recipients',
    uuidField: 'memberUUID',
    emptyLabel: 'cyberSecurity.notifications.emptyMembers',
    columns: [
      {
        id: 'name',
        label: 'cyberSecurity.notifications.name',
        field: 'name',
        kind: 'identity',
        value: (row, translate) => this.memberLabel(row as CyberNotificationRecipient, translate),
      },
      {
        id: 'email',
        label: 'cyberSecurity.notifications.email',
        field: 'email',
        translateValue: false,
      },
      ...CATEGORY_DEFINITIONS.map(({ category, label, tooltip }) =>
        this.checkboxColumn(category, label, tooltip),
      ),
    ],
  });

  readonly eventTable = defineGlobalTable({
    key: 'cyber-security/notification-recipient-events',
    uuidField: 'occurredAt',
    emptyLabel: 'cyberSecurity.notifications.emptyEvents',
    columns: [
      {
        id: 'occurredAt',
        label: 'cyberSecurity.notifications.date',
        field: 'occurredAt',
        kind: 'datetime',
      },
      { id: 'memberName', label: 'cyberSecurity.notifications.member', field: 'memberName' },
      {
        id: 'change',
        label: 'cyberSecurity.notifications.change',
        value: (row, translate) =>
          `${translate(row['oldEmail'] ? 'cyberSecurity.notifications.received' : 'cyberSecurity.notifications.notReceived')} → ${translate(row['newEmail'] ? 'cyberSecurity.notifications.receives' : 'cyberSecurity.notifications.doesNotReceive')}`,
      },
      {
        id: 'category',
        label: 'cyberSecurity.notifications.category',
        value: (row, translate) =>
          translate(`cyberSecurity.notifications.category.${String(row['category'] ?? '')}`),
      },
      {
        id: 'changedByName',
        label: 'cyberSecurity.notifications.changedBy',
        field: 'changedByName',
      },
    ],
  });

  private async fetchData(): Promise<boolean> {
    try {
      const response = await this.api.get<{
        data?: { canManage?: boolean; items?: CyberNotificationRecipient[] };
      }>('cyber-security/notification-recipients');
      const data = response?.data ?? {};
      this.rows.set(data.items ?? []);
      this.canManage.set(data.canManage === true);
      if (this.canManage()) {
        const events = await this.api.get<{ data?: { items?: CyberNotificationEvent[] } }>(
          'cyber-security/notification-recipients/events?limit=50',
        );
        this.events.set(events?.data?.items ?? []);
      } else {
        this.events.set([]);
      }
      return true;
    } catch {
      this.snack.error('cyberSecurity.notifications.loadError');
      return false;
    }
  }

  private checkboxColumn(category: CyberNotificationCategory, label: string, tooltip?: string) {
    return {
      id: category,
      label,
      field: category,
      kind: 'checkbox' as const,
      ...(tooltip ? { headerTooltip: tooltip } : {}),
      checkboxChecked: (row: ConfigurableCrudRecord) => Boolean(row[category]),
      checkboxDisabled: (row: ConfigurableCrudRecord) =>
        !((row as CyberNotificationRecipient).editableCategories ?? []).includes(category),
      checkboxChange: (row: ConfigurableCrudRecord, checked: boolean) =>
        void this.save(row as CyberNotificationRecipient, category, checked),
    };
  }

  private memberLabel(
    row: CyberNotificationRecipient,
    translate: (key: string) => string,
  ): string {
    const badges = [
      row.isOwner ? translate('cyberSecurity.notifications.owner') : '',
      row.isSelf ? translate('cyberSecurity.notifications.self') : '',
    ].filter(Boolean);
    return badges.length ? `${row.name} (${badges.join(', ')})` : row.name;
  }

  private async save(
    row: CyberNotificationRecipient,
    category: CyberNotificationCategory,
    email: boolean,
  ): Promise<void> {
    const previous = Boolean(row[category]);
    this.replaceRow(row.memberUUID, { [category]: email });
    try {
      const response = await this.api.put<{ data?: CyberNotificationRecipient }>(
        `cyber-security/notification-recipients/${encodeURIComponent(row.memberUUID)}`,
        { category, email },
        { handledErrors: true },
      );
      if (response?.data) this.replaceRow(row.memberUUID, response.data);
      this.snack.success('cyberSecurity.notifications.saveSuccess');
      if (this.canManage()) this.page.reload();
    } catch (error) {
      this.replaceRow(row.memberUUID, { [category]: previous });
      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.snack.error('cyberSecurity.notifications.lastRecipient');
      } else {
        this.snack.error('cyberSecurity.notifications.saveError');
      }
    }
  }

  private replaceRow(memberUUID: string, patch: Partial<CyberNotificationRecipient>): void {
    this.rows.update((items) =>
      items.map((item) => (item.memberUUID === memberUUID ? { ...item, ...patch } : item)),
    );
  }
}

