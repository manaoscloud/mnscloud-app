import { AppI18nService } from '../../../services/app-i18n.service';
import { MatMenuModule } from '@angular/material/menu';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { REMOTE_CONTEXT, REMOTE_DIALOG_CONTEXT, RemoteLaunch, canRemote } from './remote-context';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { SummaryLanguage, assistRequestErrorKey } from './remote-assistant';
import { REMOTE_LEVELS, text } from './remote-session';
import { remoteLookups, RemoteLookupComponent, RemoteLookupSpec } from './remote-lookup';

/** Only the field grid is local: the dialog surface is the shared `crud-form-dialog` + `.crud-dialog`. */
const DIALOG_STYLES = `
  .fields {
    display: grid;
    grid-template-columns: 1fr;
    gap: 4px;
  }
`;

/* ---------------------------------------------------------------- new session */

export type NewSessionResult = {
  title: string;
  level: string;
  customerUUID: string | null;
  ticketUUID: string | null;
  deviceUUIDs: string[];
};

/** `+ Nova`: title, level, optional customer and ticket, and the devices of the session. */
@Component({
  selector: 'mns-support-remote-new-dialog',
  providers: [REMOTE_DIALOG_CONTEXT],
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MnsSearchSelectFieldComponent,
    RemoteLookupComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: [DIALOG_STYLES],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'support.remote.new.title' | transloco }}</h2>
          <p>
            {{
              (context.platform
                ? 'support.remote.platform.newDescription'
                : 'support.remote.new.description'
              ) | transloco
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="fields">
            <mat-form-field appearance="outline">
              <mat-label>{{ 'support.remote.field.title' | transloco }}</mat-label>
              <input
                matInput
                name="title"
                maxlength="160"
                required
                [ngModel]="title()"
                (ngModelChange)="title.set($event)"
              />
              @if (touched() && !title().trim()) {
                <mat-error>{{ 'support.remote.field.titleRequired' | transloco }}</mat-error>
              }
            </mat-form-field>
            <mns-search-select-field
              [label]="'support.remote.field.level' | transloco"
              [options]="levelOptions()"
              [translateOptions]="true"
              [value]="level()"
              (valueChange)="level.set(text($event))"
            />
            @if (!context.platform) {
              <mns-remote-lookup
                [label]="'support.remote.field.customer' | transloco"
                [spec]="lookups.customer"
                [value]="customer()"
                (valueChange)="customer.set($any($event) ?? '')"
              />
            }
            <mns-remote-lookup
              [label]="'support.remote.field.ticket' | transloco"
              [spec]="lookups.ticket"
              [value]="ticket()"
              (valueChange)="ticket.set($any($event) ?? '')"
            />
            <mns-remote-lookup
              [label]="'support.remote.field.devices' | transloco"
              [spec]="lookups.device"
              [multiple]="true"
              [value]="devices()"
              (valueChange)="devices.set($any($event) ?? [])"
            />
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
          <button mat-flat-button type="button" (click)="submit()">
            {{ 'support.remote.new.create' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemoteNewDialogComponent {
  readonly context = inject(REMOTE_CONTEXT);
  readonly data = inject<{ launch?: RemoteLaunch }>(MAT_DIALOG_DATA);

  readonly ref =
    inject<MatDialogRef<SupportRemoteNewDialogComponent, NewSessionResult>>(MatDialogRef);
  private readonly auth = inject(AuthService);
  readonly lookups = remoteLookups(this.context);
  readonly title = signal(this.data.launch?.title ?? '');
  readonly level = signal('n1');
  readonly customer = signal(this.context.platform ? '' : (this.data.launch?.customer ?? ''));
  readonly ticket = signal(this.data.launch?.ticket ?? '');
  readonly devices = signal<string[]>(this.data.launch?.device ? [this.data.launch.device] : []);
  readonly text = text;
  readonly levelOptions = computed(() =>
    this.levels().map((value) => ({ value, label: `support.remote.level.${value}` })),
  );
  readonly touched = signal(false);
  /** UX only: the API refuses a level the user lacks. */
  readonly levels = computed(() => {
    const permissions = this.auth.user()?.permissions ?? [];
    const allowed = REMOTE_LEVELS.filter((item) =>
      canRemote(this.context.platform, permissions, `tenant.support.remote.level.${item}`),
    );
    return allowed.length ? allowed : ['n1'];
  });

  submit() {
    this.touched.set(true);
    const title = this.title().trim();
    if (!title) return;
    this.ref.close({
      title,
      level: this.level(),
      customerUUID: this.context.platform ? null : this.customer() || null,
      ticketUUID: this.ticket() || null,
      deviceUUIDs: this.devices(),
    });
  }
}

/* ---------------------------------------------------------------- prompt */

export type PromptData = {
  title: string;
  description?: string;
  confirm: string;
  lookup?: { label: string; spec: RemoteLookupSpec; exclude?: readonly string[] };
  text?: { label: string; required: boolean; max: number };
  /** Draft of the text field by the AI copilot (close dialog); fills the field, never submits. */
  aiSummary?: (language: SummaryLanguage) => Promise<string>;
};
export type PromptResult = { uuid: string; text: string; language: SummaryLanguage };

/** One lookup and/or one text: transfer, add supervisor, add device, close with summary. */
@Component({
  selector: 'mns-support-remote-prompt-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    ...MNS_MENU,
    RemoteLookupComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: [
    DIALOG_STYLES,
    `
      .summary-actions,
      .summary-language-warning {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .summary-language-manual,
      .summary-language-warning {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
      }
      .summary-language-warning {
        padding: 8px;
        border-radius: 8px;
      }
      .summary-generated {
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-body-small);
      }
    `,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ data.title | transloco }}</h2>
          @if (data.description) {
            <p>{{ data.description | transloco }}</p>
          }
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="fields">
            @if (data.lookup; as lookup) {
              <mns-remote-lookup
                [label]="lookup.label | transloco"
                [spec]="lookup.spec"
                [required]="true"
                [exclude]="lookup.exclude ?? []"
                [invalid]="touched() && !uuid()"
                [value]="uuid()"
                (valueChange)="uuid.set($any($event) ?? '')"
              />
            }
            @if (data.text; as field) {
              <mat-form-field appearance="outline">
                <mat-label>{{ field.label | transloco }}</mat-label>
                <textarea
                  matInput
                  rows="4"
                  [attr.maxlength]="field.max"
                  [ngModel]="body()"
                  (ngModelChange)="body.set($event)"
                ></textarea>
                @if (touched() && field.required && !body().trim()) {
                  <mat-error>{{ 'support.remote.field.required' | transloco }}</mat-error>
                }
              </mat-form-field>
              @if (data.aiSummary) {
                <div class="summary-actions">
                  <button
                    mat-stroked-button
                    type="button"
                    [disabled]="generating()"
                    (click)="generate()"
                  >
                    <mat-icon>auto_awesome</mat-icon>
                    {{
                      (generating()
                        ? 'support.remote.ai.summaryGenerating'
                        : 'support.remote.ai.summaryButton'
                      ) | transloco
                    }}
                  </button>
                  <button
                    mat-stroked-button
                    type="button"
                    class="summary-language"
                    [class.summary-language-manual]="languageChoice() !== 'system'"
                    [matMenuTriggerFor]="languageMenu"
                    [disabled]="generating()"
                    [attr.aria-label]="'support.remote.ai.summaryLanguage' | transloco"
                  >
                    <mat-icon>translate</mat-icon>
                    @if (languageChoice() === 'system') {
                      {{
                        'support.remote.ai.summaryLanguageSystem'
                          | transloco: { language: languageNames[appLanguage()] }
                      }}
                    } @else {
                      {{ languageNames[resolvedLanguage()] }}
                    }
                    <mat-icon iconPositionEnd>arrow_drop_down</mat-icon>
                  </button>
                  <mat-menu #languageMenu="matMenu" class="mns-menu mns-menu-compact">
                    <mns-menu-title>{{
                      'support.remote.ai.summaryLanguage' | transloco
                    }}</mns-menu-title>
                    <button
                      mat-menu-item
                      mnsMenuItem
                      type="button"
                      selection="radio"
                      [checked]="languageChoice() === 'system'"
                      (click)="languageChoice.set('system')"
                    >
                      <mns-menu-label>{{
                        'support.remote.ai.summaryLanguageSystem'
                          | transloco: { language: languageNames[appLanguage()] }
                      }}</mns-menu-label>
                    </button>
                    @for (option of languageOptions; track option.code) {
                      <button
                        mat-menu-item
                        mnsMenuItem
                        type="button"
                        selection="radio"
                        [checked]="languageChoice() === option.code"
                        (click)="languageChoice.set(option.code)"
                      >
                        <mns-menu-label>{{ option.nativeName }}</mns-menu-label>
                      </button>
                    }
                  </mat-menu>
                </div>
                @if (generatedIn(); as language) {
                  <p class="summary-generated">
                    {{
                      'support.remote.ai.summaryGeneratedIn'
                        | transloco: { language: languageNames[language] }
                    }}
                  </p>
                  @if (language !== resolvedLanguage()) {
                    <div class="summary-language-warning" role="status">
                      <span>{{
                        'support.remote.ai.summaryLanguageChanged'
                          | transloco: { from: languageNames[language] }
                      }}</span>
                      <button
                        mat-button
                        type="button"
                        [disabled]="generating()"
                        (click)="generate()"
                      >
                        {{
                          'support.remote.ai.summaryRegenerate'
                            | transloco: { to: languageNames[resolvedLanguage()] }
                        }}
                      </button>
                    </div>
                  }
                }
              }
            }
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
          <button mat-flat-button type="button" (click)="submit()">
            {{ data.confirm | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemotePromptDialogComponent {
  readonly data = inject<PromptData>(MAT_DIALOG_DATA);
  readonly ref =
    inject<MatDialogRef<SupportRemotePromptDialogComponent, PromptResult>>(MatDialogRef);
  readonly uuid = signal('');
  readonly body = signal('');
  readonly touched = signal(false);
  readonly generating = signal(false);
  readonly appLanguage = inject(AppI18nService).language;
  readonly languageChoice = signal<'system' | SummaryLanguage>('system');
  readonly resolvedLanguage = computed(() => {
    const choice = this.languageChoice();
    return !this.data.aiSummary || choice === 'system' ? this.appLanguage() : choice;
  });
  readonly generatedIn = signal<SummaryLanguage | null>(null);
  readonly languageNames = { 'pt-BR': 'Português', 'en-US': 'English', 'es-ES': 'Español' };
  readonly languageOptions: { code: SummaryLanguage; nativeName: string }[] = [
    { code: 'pt-BR', nativeName: 'Português (Brasil)' },
    { code: 'en-US', nativeName: 'English' },
    { code: 'es-ES', nativeName: 'Español' },
  ];
  private readonly snack = inject(SnackbarService);

  async generate() {
    const draft = this.data.aiSummary;
    if (!draft || this.generating()) return;
    const language = this.resolvedLanguage();
    this.generating.set(true);
    try {
      const summary = await draft(language);
      if (summary) {
        this.body.set(summary.slice(0, this.data.text?.max ?? 4000));
        this.generatedIn.set(language);
      } else this.snack.error('support.remote.ai.summaryEmpty', 6000);
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.ai.summaryFailed', 6000);
    } finally {
      this.generating.set(false);
    }
  }

  submit() {
    this.touched.set(true);
    if (this.data.lookup && !this.uuid()) return;
    if (this.data.text?.required && !this.body().trim()) return;
    this.ref.close({
      uuid: this.uuid(),
      text: this.body().trim(),
      language: this.resolvedLanguage(),
    });
  }
}
