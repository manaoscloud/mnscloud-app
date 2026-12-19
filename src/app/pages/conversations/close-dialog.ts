import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { openCrudComponentDialog } from '../../shared/dialog/crud-dialog.util';
import { ReportProblemButtonComponent } from '../../shared/support-report-dialog/report-problem-button';

export interface CloseConversationData {
  conversationUUID: string;
  revision?: number;
  hasTicket: boolean;
}

export interface CloseConversationResult {
  reasonUUID?: string;
  note?: string;
  resolveTicket: boolean;
}

interface CloseReason {
  CcrUUID: string;
  CcrCode?: string;
  CcrName: string;
}

@Component({
  selector: 'app-conversation-close-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'conversations.close.title' | transloco }}</h2>
          <p>{{ 'conversations.close.description' | transloco }}</p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'conversations.close.reason' | transloco }}</mat-label>
            <mat-select [(ngModel)]="reasonUUID">
              <mat-option [value]="undefined">
                {{ 'conversations.close.noReason' | transloco }}
              </mat-option>
              @for (reason of reasons; track reason.CcrUUID) {
                <mat-option [value]="reason.CcrUUID">{{ reason.CcrName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'conversations.close.note' | transloco }}</mat-label>
            <textarea matInput rows="4" maxlength="500" [(ngModel)]="note"></textarea>
          </mat-form-field>
          @if (data.hasTicket) {
            <label class="close-ticket-option">
              <input type="checkbox" [(ngModel)]="resolveTicket" />
              <span>{{ 'conversations.close.resolveTicket' | transloco }}</span>
            </label>
          }
        </div>
      </div>
      <div class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" (click)="ref.close()">
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button mat-flat-button color="primary" type="button" (click)="confirm()">
            {{ 'conversations.close.confirm' | transloco }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    mat-form-field {
      display: block;
      width: 100%;
      margin-bottom: 12px;
    }
    .close-ticket-option {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 8px 0;
    }
  `,
})
export class ConversationCloseDialog {
  readonly data = inject<CloseConversationData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ConversationCloseDialog, CloseConversationResult>);
  private readonly api = inject(ApiService);

  reasons: CloseReason[] = [];
  reasonUUID: string | undefined = undefined;
  note = '';
  resolveTicket = false;

  constructor() {
    void this.loadReasons();
  }

  private async loadReasons(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: CloseReason[] } }>(
        'conversations/close-reasons?status=1&limit=100',
        { silent: true },
      );
      this.reasons = response.data?.items ?? [];
    } catch {
      this.reasons = [];
    }
  }

  confirm(): void {
    this.ref.close({
      reasonUUID: this.reasonUUID,
      note: this.note.trim() || undefined,
      resolveTicket: this.data.hasTicket && this.resolveTicket,
    });
  }
}

export async function openConversationCloseDialog(
  dialog: MatDialog,
  data: CloseConversationData,
): Promise<CloseConversationResult | undefined> {
  const binding = openCrudComponentDialog(dialog, ConversationCloseDialog, 'crud-form-dialog', {
    data,
  });
  try {
    return (await firstValueFrom(binding.ref.afterClosed())) as CloseConversationResult | undefined;
  } finally {
    binding.stop();
  }
}
