import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { GlobalTableComponent, defineGlobalTable } from '../../../shared/crud/configurable-crud/global-table';
import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { PageShellComponent } from '../../../shared/pages/page-shell';

export type CyberNotificationCategory = 'urgent' | 'protection' | 'patches' | 'resolved';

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

@Component({
  selector: 'app-cyber-security-notifications',
  standalone: true,
  imports: [GlobalTableComponent, PageShellComponent, TranslocoPipe],
  templateUrl: './notifications.html',
  styleUrl: './notifications.scss',
})
export class CyberSecurityNotificationsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);

  readonly rows = signal<readonly CyberNotificationRecipient[]>([]);
  readonly events = signal<readonly CyberNotificationEvent[]>([]);
  readonly canManage = signal(false);
  readonly loading = signal(false);

  readonly recipientTable = defineGlobalTable({
    key: 'cyber-security/notification-recipients',
    uuidField: 'memberUUID',
    emptyLabel: 'Nenhum membro elegível encontrado.',
    columns: [
      {
        id: 'name',
        label: 'Nome',
        field: 'name',
        kind: 'identity',
        value: (row) => this.memberLabel(row as CyberNotificationRecipient),
      },
      { id: 'email', label: 'E-mail', field: 'email', translateValue: false },
      this.checkboxColumn('urgent', 'Urgentes'),
      this.checkboxColumn('protection', 'Proteção e Agent'),
      this.checkboxColumn('patches', 'Atualizações'),
      this.checkboxColumn('resolved', 'Correções'),
    ],
  });

  readonly eventTable = defineGlobalTable({
    key: 'cyber-security/notification-recipient-events',
    uuidField: 'occurredAt',
    emptyLabel: 'Nenhuma alteração registrada.',
    columns: [
      { id: 'occurredAt', label: 'Data', field: 'occurredAt', kind: 'datetime' },
      { id: 'memberName', label: 'Membro', field: 'memberName' },
      { id: 'category', label: 'Categoria', field: 'category' },
      {
        id: 'change',
        label: 'Alteração',
        value: (row) => `${row['oldEmail'] ? 'Recebia' : 'Não recebia'} → ${row['newEmail'] ? 'recebe' : 'não recebe'}`,
      },
      { id: 'changedByName', label: 'Alterado por', field: 'changedByName' },
    ],
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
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
    } finally {
      this.loading.set(false);
    }
  }

  private checkboxColumn(category: CyberNotificationCategory, label: string) {
    return {
      id: category,
      label,
      field: category,
      kind: 'checkbox' as const,
      checkboxChecked: (row: ConfigurableCrudRecord) => Boolean(row[category]),
      checkboxDisabled: (row: ConfigurableCrudRecord) =>
        !((row as CyberNotificationRecipient).editableCategories ?? []).includes(category),
      checkboxLabel: (row: ConfigurableCrudRecord) => `${label}: ${(row as CyberNotificationRecipient).name}`,
      checkboxChange: (row: ConfigurableCrudRecord, checked: boolean) =>
        void this.save(row as CyberNotificationRecipient, category, checked),
    };
  }

  private memberLabel(row: CyberNotificationRecipient): string {
    const badges = [row.isOwner ? 'Dono' : '', row.isSelf ? 'Você' : ''].filter(Boolean);
    return badges.length ? `${row.name} (${badges.join(', ')})` : row.name;
  }

  private async save(
    row: CyberNotificationRecipient,
    category: CyberNotificationCategory,
    email: boolean,
  ): Promise<void> {
    const previous = Boolean(row[category]);
    this.rows.update((items) =>
      items.map((item) => (item.memberUUID === row.memberUUID ? { ...item, [category]: email } : item)),
    );
    try {
      const response = await this.api.put<{ data?: CyberNotificationRecipient }>(
        `cyber-security/notification-recipients/${encodeURIComponent(row.memberUUID)}`,
        { category, email },
        { handledErrors: true },
      );
      if (response?.data) {
        this.rows.update((items) =>
          items.map((item) => (item.memberUUID === row.memberUUID ? response.data! : item)),
        );
      }
      this.snack.success('Preferência de e-mail atualizada.');
      if (this.canManage()) await this.load();
    } catch (error) {
      this.rows.update((items) =>
        items.map((item) => (item.memberUUID === row.memberUUID ? { ...item, [category]: previous } : item)),
      );
      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.snack.error('Pelo menos uma pessoa precisa continuar recebendo os avisos urgentes');
      } else {
        this.snack.error('Não foi possível atualizar a preferência de e-mail.');
      }
    }
  }
}

