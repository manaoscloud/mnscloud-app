import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { SupportDesk, supportBase } from '../shared/support-desk';

export type TicketConversationMessage = ConfigurableCrudRecord & {
  ConversationUUID?: string;
  MessageUUID?: string;
  AuthorKind?: string;
  AuthorName?: string | null;
  Body?: string | null;
  Media?: string | null;
  AttachmentReference?: string | null;
  CreatedAt?: string;
  IsInternal?: number;
};

@Component({
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <header class="app-dialog-header">
      <div>
        <h2>{{ 'conversations.ticketHistory.title' | transloco }}</h2>
        <p>{{ data.ticket['SupportTicketID'] }} · {{ data.ticket['Subject'] }}</p>
      </div>
      <button
        mat-icon-button
        type="button"
        (click)="close()"
        [attr.aria-label]="'conversations.ticketHistory.close' | transloco"
      >
        <mat-icon>close</mat-icon>
      </button>
      <mns-report-problem-button />
    </header>
    <section class="ticket-history" [attr.aria-busy]="loading()">
      @for (item of items(); track item['MessageUUID']) {
        <article class="ticket-history-item" [class.is-internal]="item['IsInternal']">
          <div class="ticket-history-meta">
            <span>{{ item['AuthorName'] || item['AuthorKind'] }}</span>
            <time>{{ item['CreatedAt'] | date: 'short' }}</time>
          </div>
          <p>{{ item['Body'] || item['Media'] || item['AttachmentReference'] }}</p>
          @if (item['IsInternal']) {
            <span class="ticket-history-note">{{
              'conversations.ticketHistory.internal' | transloco
            }}</span>
          }
        </article>
      } @empty {
        @if (!loading()) {
          <p>{{ 'conversations.ticketHistory.empty' | transloco }}</p>
        }
      }
      @if (loading()) {
        <mat-spinner diameter="28" />
      }
    </section>
    <footer class="app-dialog-actions">
      @if (nextBefore()) {
        <button mat-stroked-button type="button" (click)="loadMore()" [disabled]="loading()">
          {{ 'conversations.ticketHistory.loadMore' | transloco }}
        </button>
      }
    </footer>
  `,
  styles: [
    `
      .ticket-history {
        display: grid;
        gap: 12px;
        max-height: 60vh;
        overflow: auto;
        padding: 16px;
      }
      .ticket-history-item {
        padding: 12px;
        border-radius: 10px;
        background: var(--mns-surface-variant);
      }
      .ticket-history-item.is-internal {
        border-inline-start: 4px solid var(--mns-color-warning);
        background: var(--mns-color-warning-container);
      }
      .ticket-history-meta {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        font-weight: 600;
      }
      .ticket-history-item p {
        white-space: pre-wrap;
      }
      .ticket-history-note {
        font-size: 0.75rem;
      }
      .app-dialog-actions {
        display: flex;
        justify-content: flex-end;
        padding: 12px;
      }
    `,
  ],
})
export class TicketConversationDialogComponent {
  private readonly api = inject(ApiService);
  readonly data = inject<{ desk: SupportDesk; ticket: ConfigurableCrudRecord }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TicketConversationDialogComponent>);
  readonly items = signal<TicketConversationMessage[]>([]);
  readonly nextBefore = signal<string | null>('initial');
  readonly loading = signal(false);

  constructor() {
    void this.loadMore(true);
  }

  close(): void {
    this.ref.close();
  }

  async loadMore(initial = false): Promise<void> {
    if (this.loading() || (!initial && !this.nextBefore())) return;
    this.loading.set(true);
    try {
      const uuid = encodeURIComponent(String(this.data.ticket['SupportTicketUUID'] ?? ''));
      const before = initial || this.nextBefore() === 'initial' ? null : this.nextBefore();
      const query = before ? `?limit=50&before=${encodeURIComponent(before)}` : '?limit=50';
      const response = await this.api.get<{
        data: { items: TicketConversationMessage[]; nextBefore: string | null };
      }>(`${supportBase(this.data.desk)}/tickets/${uuid}/conversation-messages${query}`);
      this.items.update((current) => [...current, ...(response.data?.items ?? [])]);
      this.nextBefore.set(response.data?.nextBefore ?? null);
    } finally {
      this.loading.set(false);
    }
  }
}
