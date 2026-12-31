import { REMOTE_CONTEXT, REMOTE_DIALOG_CONTEXT } from './remote-context';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule, NgModel } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';

import { SnackbarService } from '../../../services/snackbar.service';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  RemoteAssistService,
  RemoteProposal,
  SettingsRecord,
  assistRequestErrorKey,
  errorStatus,
  safeChangeKey,
} from './remote-assistant';
import {
  DEFAULT_SCOPE_BUDGET,
  DEFAULT_SCOPE_MAX_DEVICES,
  SCOPE_MAX_DEVICES_CEILING,
} from './remote-scope';

const DIALOG_STYLES = `
  .fields {
    display: grid;
    grid-template-columns: 1fr;
    gap: 4px;
  }
  pre.commands {
    margin: 0;
    padding: 8px;
    border-radius: 8px;
    max-height: 220px;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.8125rem;
    background: var(--mat-sys-color-surface-container-highest);
  }
  .note {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 8px 12px;
    border-radius: 8px;
    font-size: 0.875rem;
    background: var(--mns-note-container);
    color: var(--mns-on-note-container);
  }
  h3 {
    margin: 8px 0 4px;
    font-size: 0.9375rem;
  }
  .meta {
    color: var(--mat-sys-color-on-surface-variant);
    font-size: 0.8125rem;
  }
  .scope-warning {
    margin: 0;
    padding: 8px 12px;
    border-radius: 8px;
    font-size: 0.875rem;
    color: var(--mat-sys-on-tertiary-container);
    background: var(--mat-sys-tertiary-container);
  }
`;

/* ---------------------------------------------------------------- approve / reject */

export type ProposalDecisionData = { proposal: RemoteProposal; decision: 'approve' | 'reject' };
export type ProposalDecisionResult = { note: string };

/** Confirmation of a proposal decision: approving repeats the commands and the rollback note. */
@Component({
  selector: 'mns-support-remote-proposal-decision-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: [DIALOG_STYLES],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>
            {{
              (approving
                ? 'support.remote.proposal.approveTitle'
                : 'support.remote.proposal.rejectTitle'
              ) | transloco
            }}
          </h2>
          <p>{{ data.proposal.SrpTitle }}</p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="fields">
            @if (approving) {
              <p class="meta">{{ 'support.remote.proposal.approveHelp' | transloco }}</p>
              <h3>{{ 'support.remote.proposal.commands' | transloco }}</h3>
              <pre class="commands" data-report-mask>{{ commands }}</pre>
              <div class="note" role="note">
                <mat-icon>shield</mat-icon>
                <span>{{ safeKey | transloco }}</span>
              </div>
              @if (data.proposal.SrpRollback.length) {
                <h3>{{ 'support.remote.proposal.rollback' | transloco }}</h3>
                <pre class="commands" data-report-mask>{{ rollback }}</pre>
              }
            }
            <mat-form-field appearance="outline">
              <mat-label>{{ 'support.remote.proposal.note' | transloco }}</mat-label>
              <textarea
                matInput
                rows="3"
                maxlength="500"
                [ngModel]="note()"
                (ngModelChange)="note.set($event)"
              ></textarea>
            </mat-form-field>
          </div>
        </div>
      </div>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" (click)="ref.close()">
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button mat-flat-button type="button" (click)="ref.close({ note: note().trim() })">
            {{
              (approving
                ? 'support.remote.proposal.approveConfirm'
                : 'support.remote.proposal.rejectConfirm'
              ) | transloco
            }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemoteProposalDecisionDialogComponent {
  readonly data = inject<ProposalDecisionData>(MAT_DIALOG_DATA);
  readonly ref =
    inject<MatDialogRef<SupportRemoteProposalDecisionDialogComponent, ProposalDecisionResult>>(
      MatDialogRef,
    );
  readonly note = signal('');
  readonly approving = this.data.decision === 'approve';
  readonly commands = this.data.proposal.SrpCommands.join('\n');
  readonly rollback = this.data.proposal.SrpRollback.join('\n');
  readonly safeKey = safeChangeKey(this.data.proposal.SrpSafeChange);
}

/* ---------------------------------------------------------------- settings */

/** Sessões › Configurações: comment prefix the AI copilot writes on devices. */
@Component({
  selector: 'mns-support-remote-settings-dialog',
  standalone: true,
  providers: [REMOTE_DIALOG_CONTEXT, RemoteAssistService],
  imports: [
    FieldHelpComponent,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: [DIALOG_STYLES],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'support.remote.settings.title' | transloco }}</h2>
          <p>
            {{
              (context.platform
                ? 'support.remote.platform.settingsDescription'
                : 'support.remote.settings.description'
              ) | transloco
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="fields">
            @if (context.platform) {
              <p>{{ 'support.remote.settings.platformPrefixHelp' | transloco }}</p>
            } @else {
              <mat-form-field appearance="outline">
                <mat-label>{{ 'support.remote.settings.prefix' | transloco }}</mat-label>
                <input
                  matInput
                  name="prefix"
                  maxlength="24"
                  pattern="[A-Za-z0-9 ._-]{0,24}"
                  [disabled]="loading()"
                  [placeholder]="current()?.effectivePrefix ?? ''"
                  [ngModel]="prefix()"
                  (ngModelChange)="prefix.set($event)"
                />
                <mat-hint>{{ 'support.remote.settings.prefixHelp' | transloco }}</mat-hint>
                <mat-error>{{ 'support.remote.settings.prefixInvalid' | transloco }}</mat-error>
              </mat-form-field>
              @if (current(); as settings) {
                <p class="meta">
                  {{
                    'support.remote.settings.effective'
                      | transloco: { prefix: settings.effectivePrefix }
                  }}
                  @if (settings.commentPrefix === null) {
                    · {{ 'support.remote.settings.default' | transloco }}
                  }
                </p>
              }
              <mat-checkbox
                name="customerApproval"
                [disabled]="loading()"
                [ngModel]="customerApproval()"
                (ngModelChange)="customerApproval.set($event)"
                >{{ 'support.remote.settings.customerApproval' | transloco }}</mat-checkbox
              >
              <p class="meta">{{ 'support.remote.settings.customerApprovalHelp' | transloco }}</p>
              <mat-checkbox
                name="autonomyEnabled"
                [disabled]="loading()"
                [ngModel]="autonomyEnabled()"
                (ngModelChange)="autonomyEnabled.set($event === true)"
                >{{ 'support.remote.settings.autonomyEnabled' | transloco }}</mat-checkbox
              >
              <p class="meta">{{ 'support.remote.settings.autonomyEnabledHelp' | transloco }}</p>
              <section class="scope-settings">
                <h3>{{ 'support.remote.scope.title' | transloco }}</h3>
                <mat-checkbox
                  name="scopeEnabled"
                  class="scope-enabled"
                  [disabled]="loading()"
                  [ngModel]="scopeEnabled()"
                  (ngModelChange)="scopeEnabled.set($event === true)"
                  >{{ 'support.remote.settings.scopeEnabled' | transloco }}</mat-checkbox
                >
                <p class="meta">{{ 'support.remote.settings.scopeEnabledHelp' | transloco }}</p>
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'support.remote.settings.scopeBudget' | transloco }}</mat-label>
                  <input
                    matInput
                    type="number"
                    name="scopeBudget"
                    min="1"
                    step="1"
                    [disabled]="loading()"
                    [ngModel]="scopeBudget()"
                    (ngModelChange)="scopeBudget.set($event)"
                  />
                  <mns-field-help
                    matIconSuffix
                    [label]="'support.remote.settings.scopeBudget' | transloco"
                    [text]="'support.remote.settings.scopeBudgetHelp' | transloco"
                  />
                  @if (scopeTouched() && !scopeBudgetValid()) {
                    <mat-error>{{
                      'support.remote.scope.field.budgetInvalid' | transloco
                    }}</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'support.remote.settings.scopeMaxDevices' | transloco }}</mat-label>
                  <input
                    matInput
                    type="number"
                    name="scopeMaxDevices"
                    min="1"
                    [attr.max]="maxCeiling"
                    step="1"
                    [disabled]="loading()"
                    [ngModel]="scopeMaxDevices()"
                    (ngModelChange)="scopeMaxDevices.set($event)"
                  />
                  <mns-field-help
                    matIconSuffix
                    [label]="'support.remote.settings.scopeMaxDevices' | transloco"
                    [text]="'support.remote.settings.scopeMaxDevicesHelp' | transloco"
                  />
                  @if (scopeTouched() && !scopeMaxDevicesValid()) {
                    <mat-error>{{
                      'support.remote.scope.field.maxDevicesInvalid' | transloco
                    }}</mat-error>
                  }
                </mat-form-field>
                <p class="scope-warning" role="note">
                  {{ 'support.remote.settings.scopeWarning' | transloco }}
                </p>
              </section>
            }
          </div>
        </div>
      </div>
      <mat-dialog-actions class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" (click)="ref.close()">
            {{ (context.platform ? 'Close' : 'Cancel') | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          @if (!context.platform) {
            <button
              mat-flat-button
              type="button"
              [disabled]="loading() || saving()"
              (click)="save()"
            >
              {{ 'Save' | transloco }}
            </button>
          }
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemoteSettingsDialogComponent {
  readonly context = inject(REMOTE_CONTEXT);
  readonly ref =
    inject<MatDialogRef<SupportRemoteSettingsDialogComponent, SettingsRecord>>(MatDialogRef);
  private readonly service = inject(RemoteAssistService);
  private readonly snack = inject(SnackbarService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly current = signal<SettingsRecord | null>(null);
  readonly prefix = signal('');
  readonly customerApproval = signal(false);
  readonly autonomyEnabled = signal(true);
  readonly maxCeiling = SCOPE_MAX_DEVICES_CEILING;
  readonly scopeEnabled = signal(false);
  readonly scopeBudget = signal<number | string | null>(DEFAULT_SCOPE_BUDGET);
  readonly scopeMaxDevices = signal<number | string | null>(DEFAULT_SCOPE_MAX_DEVICES);
  readonly scopeTouched = signal(false);
  /** Values shown after loading: the scope is saved only when one of them changes. */
  private scopeInitial = { enabled: false, budget: '', maxDevices: '' };
  readonly scopeBudgetValid = computed(() => {
    const value = Number(this.scopeBudget());
    return this.scopeBudget() !== '' && this.scopeBudget() !== null && value > 0;
  });
  readonly scopeMaxDevicesValid = computed(() => {
    const value = Number(this.scopeMaxDevices());
    return (
      this.scopeMaxDevices() !== '' &&
      this.scopeMaxDevices() !== null &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= SCOPE_MAX_DEVICES_CEILING
    );
  });
  private readonly prefixField = viewChild(NgModel);

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const settings = await this.service.settings();
      this.current.set(settings);
      this.prefix.set(settings.commentPrefix ?? '');
      this.customerApproval.set(settings.customerApprovalRequired);
      this.autonomyEnabled.set(settings.autonomyEnabled);
      this.scopeEnabled.set(settings.scopeEnabled);
      this.scopeBudget.set(settings.scopeDefaultBudgetCredits ?? DEFAULT_SCOPE_BUDGET);
      this.scopeMaxDevices.set(settings.scopeMaxDevices);
      this.scopeInitial = this.scopeValues();
    } catch {
      this.snack.error('support.remote.settings.loadFailed');
    } finally {
      this.loading.set(false);
    }
  }

  private scopeValues() {
    return {
      enabled: this.scopeEnabled(),
      budget: String(this.scopeBudget() ?? ''),
      maxDevices: String(this.scopeMaxDevices() ?? ''),
    };
  }

  /** The scope switch, budget or limit differ from what was loaded. */
  scopeChanged(): boolean {
    const now = this.scopeValues();
    return (
      now.enabled !== this.scopeInitial.enabled ||
      now.budget !== this.scopeInitial.budget ||
      now.maxDevices !== this.scopeInitial.maxDevices
    );
  }

  async save() {
    const settings = this.current();
    if (this.context.platform || !settings || this.saving()) return;
    // Required-field feedback: Save stays enabled; an invalid prefix is marked and explained.
    const field = this.prefixField();
    field?.control.markAsTouched();
    field?.control.updateValueAndValidity();
    this.scopeTouched.set(true);
    if (field?.invalid || !this.scopeBudgetValid() || !this.scopeMaxDevicesValid()) return;
    this.saving.set(true);
    try {
      const value = this.prefix().trim();
      let saved = await this.service.saveSettings(value || null, settings.revision);
      if (this.customerApproval() !== settings.customerApprovalRequired) {
        saved = await this.service.saveCustomerApproval(this.customerApproval(), saved.revision);
      }
      if (this.autonomyEnabled() !== settings.autonomyEnabled) {
        saved = await this.service.saveAutonomyEnabled(this.autonomyEnabled(), saved.revision);
      }
      if (this.scopeChanged()) {
        saved = await this.service.saveScopeSettings({
          enabled: this.scopeEnabled(),
          defaultBudgetCredits: Number(this.scopeBudget()),
          maxDevices: Number(this.scopeMaxDevices()),
          revision: saved.revision,
        });
      }
      this.snack.success('support.remote.settings.saved');
      this.ref.close(saved);
    } catch (error) {
      if (errorStatus(error) === 409) {
        // Someone else saved first: show their value and let the user decide again.
        await this.load();
        this.snack.error('support.remote.error.revision');
      } else {
        this.snack.error(assistRequestErrorKey(error) || 'support.remote.settings.saveFailed');
      }
    } finally {
      this.saving.set(false);
    }
  }
}
