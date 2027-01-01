import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { SupportDesk, supportBase } from '../shared/support-desk';

type LookupItem = { UUID?: string; UserUUID?: string; SupportTeamUUID?: string; Name?: string };

export function buildTicketTransferPayload(
  teamUUID: string,
  agentUUID: string,
  note: string,
  expectedRevision: unknown,
  idempotencyKey: string,
): Record<string, unknown> {
  return {
    targetTeamUUID: teamUUID || null,
    targetAssignedToUserUUID: agentUUID || null,
    note: note.trim(),
    expectedRevision,
    idempotencyKey,
  };
}

export function canSubmitTicketTransfer(
  teamUUID: string,
  agentUUID: string,
  note: string,
  online = true,
): boolean {
  return Boolean((teamUUID || agentUUID) && note.trim() && online);
}

export function ticketTransferErrorKey(status: number): string {
  return status === 404
    ? 'support.ticketTransfer.notFound'
    : status === 409
      ? 'support.ticketTransfer.conflict'
      : 'support.ticketTransfer.failed';
}

@Component({
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <header class="app-dialog-header">
      <div>
        <h2>{{ 'support.ticketTransfer.title' | transloco }}</h2>
        <p>{{ data.ticket['SupportTicketID'] }} · {{ data.ticket['Subject'] }}</p>
      </div>
      <button mat-icon-button type="button" (click)="close()" [disabled]="saving()">
        <mat-icon>close</mat-icon>
      </button>
      <mns-report-problem-button />
    </header>

    @if (result(); as saved) {
      <section class="transfer-result" role="status">
        <mat-icon>check_circle</mat-icon>
        <p>{{ 'support.ticketTransfer.success' | transloco }}</p>
        <p>{{ 'support.ticketTransfer.returnedTicket' | transloco: { ticket: saved.ticket['SupportTicketID'] } }}</p>
        <p>{{ 'support.ticketTransfer.returnedRevision' | transloco: { revision: saved.revision } }}</p>
        <button mat-flat-button type="button" (click)="close(saved.ticket)">
          {{ 'support.ticketTransfer.done' | transloco }}
        </button>
      </section>
    } @else {
      <form class="transfer-form" (ngSubmit)="submit()">
        <mat-form-field appearance="outline">
          <mat-label>{{ 'support.ticketTransfer.team' | transloco }}</mat-label>
          <mat-select name="team" [(ngModel)]="teamUUID" (selectionChange)="loadAgents()">
            @for (team of teams(); track lookupId(team)) {
              <mat-option [value]="lookupId(team)">{{ team.Name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'support.ticketTransfer.agent' | transloco }}</mat-label>
          <mat-select name="agent" [(ngModel)]="agentUUID" [disabled]="loadingAgents()">
            <mat-option [value]="''">{{ 'support.ticketTransfer.noAgent' | transloco }}</mat-option>
            @for (agent of agents(); track lookupId(agent)) {
              <mat-option [value]="lookupId(agent)">{{ agent.Name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'support.ticketTransfer.note' | transloco }}</mat-label>
          <textarea matInput name="note" [(ngModel)]="note" required rows="5"></textarea>
          <mat-hint>{{ 'support.ticketTransfer.noteHelp' | transloco }}</mat-hint>
          @if ((teamUUID || agentUUID) && !note.trim()) {
            <mat-error>{{ 'support.ticketTransfer.noteRequired' | transloco }}</mat-error>
          }
        </mat-form-field>
        @if (errorKey(); as error) {
          <p class="transfer-error" role="alert">{{ error | transloco }}</p>
        }
        <footer class="app-dialog-actions">
          <button mat-button type="button" (click)="close()" [disabled]="saving()">
            {{ 'support.ticketTransfer.cancel' | transloco }}
          </button>
          <button mat-flat-button type="submit" [disabled]="saving() || !canSubmit()">
            @if (saving()) { <mat-spinner diameter="18" /> }
            {{ 'support.ticketTransfer.submit' | transloco }}
          </button>
        </footer>
      </form>
    }
  `,
  styles: [
    `
      .transfer-form { display: grid; gap: 14px; padding: 20px; min-width: min(520px, 90vw); }
      .transfer-result { display: grid; gap: 10px; justify-items: center; padding: 32px; }
      .transfer-result mat-icon { color: var(--mns-color-success); font-size: 36px; width: 36px; height: 36px; }
      .transfer-error { color: var(--mns-color-error); }
      .app-dialog-actions { display: flex; justify-content: flex-end; gap: 10px; }
    `,
  ],
})
export class TicketTransferDialogComponent {
  readonly data = inject<{ desk: SupportDesk; ticket: ConfigurableCrudRecord }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TicketTransferDialogComponent>);
  private readonly api = inject(ApiService);
  readonly teams = signal<LookupItem[]>([]);
  readonly agents = signal<LookupItem[]>([]);
  readonly saving = signal(false);
  readonly loadingAgents = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly result = signal<{ ticket: ConfigurableCrudRecord; revision: number } | null>(null);
  teamUUID = '';
  agentUUID = '';
  note = '';
  private readonly idempotencyKey = crypto.randomUUID();

  constructor() {
    void this.loadTeams();
    void this.loadAgents();
  }

  lookupId(item: LookupItem): string {
    return String(item.SupportTeamUUID ?? item.UserUUID ?? item.UUID ?? '');
  }

  canSubmit(): boolean {
    return canSubmitTicketTransfer(
      this.teamUUID,
      this.agentUUID,
      this.note,
      navigator.onLine !== false,
    );
  }

  close(ticket?: ConfigurableCrudRecord): void {
    this.ref.close(ticket);
  }

  async loadTeams(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: LookupItem[] } | LookupItem[] }>(
        `${supportBase(this.data.desk)}/teams?status=1`,
      );
      const data = response.data;
      this.teams.set(Array.isArray(data) ? data : (data?.items ?? []));
    } catch {
      this.errorKey.set('support.ticketTransfer.notFound');
    }
  }

  async loadAgents(): Promise<void> {
    this.agentUUID = '';
    this.agents.set([]);
    this.loadingAgents.set(true);
    try {
      const team = this.teamUUID
        ? `&teamUUID=${encodeURIComponent(this.teamUUID)}`
        : '';
      const response = await this.api.get<{ data?: { items?: LookupItem[] } | LookupItem[] }>(
        `${supportBase(this.data.desk)}/agents?status=1${team}`,
      );
      const data = response.data;
      this.agents.set(Array.isArray(data) ? data : (data?.items ?? []));
    } finally {
      this.loadingAgents.set(false);
    }
  }

  async submit(): Promise<void> {
    if (!this.canSubmit() || this.saving()) return;
    this.saving.set(true);
    this.errorKey.set(null);
    try {
      const response = await this.api.post<{
        data?:
          | ConfigurableCrudRecord
          | { ticket?: ConfigurableCrudRecord; revision?: number };
      }>(
        `${supportBase(this.data.desk)}/tickets/${encodeURIComponent(String(this.data.ticket['SupportTicketUUID']))}/transfer`,
        buildTicketTransferPayload(
          this.teamUUID,
          this.agentUUID,
          this.note,
          this.data.ticket['Revision'],
          this.idempotencyKey,
        ),
        { idempotencyKey: this.idempotencyKey },
      );
      const returned = response.data;
      const envelope =
        returned && typeof returned === 'object' && 'ticket' in returned
          ? (returned as { ticket?: ConfigurableCrudRecord; revision?: number })
          : null;
      const ticket = envelope?.ticket ?? (returned as ConfigurableCrudRecord | undefined) ?? this.data.ticket;
      const revision = Number(
        envelope?.revision ?? ticket['Revision'] ?? this.data.ticket['Revision'] ?? 0,
      );
      this.result.set({ ticket, revision });
    } catch (error) {
      const status = Number((error as { status?: number })?.status ?? 0);
      this.errorKey.set(ticketTransferErrorKey(status));
    } finally {
      this.saving.set(false);
    }
  }
}
