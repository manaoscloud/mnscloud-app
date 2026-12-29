import { AppI18nService } from '../../../services/app-i18n.service';
import { MatMenuModule } from '@angular/material/menu';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { REMOTE_CONTEXT, REMOTE_DIALOG_CONTEXT, RemoteLaunch, canRemote } from './remote-context';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  RemoteAssistService,
  SettingsRecord,
  SummaryLanguage,
  assistRequestErrorKey,
} from './remote-assistant';
import { REMOTE_LEVELS, RemoteRecord, levelChangeReasonValid, text, unwrap } from './remote-session';
import { remoteLookups, RemoteLookupComponent, RemoteLookupSpec } from './remote-lookup';
import {
  DEFAULT_SCOPE_BUDGET,
  DEFAULT_SCOPE_MAX_DEVICES,
  RemoteAiAutonomy,
  RemoteScopeKind,
  SCOPE_MAX_DEVICES_CEILING,
  SCOPE_PERMISSION,
  groupFitsCustomer,
  scopeKindsFor,
} from './remote-scope';

/** Only the field grid is local: the dialog surface is the shared `crud-form-dialog` + `.crud-dialog`. */
const DIALOG_STYLES = `
  .fields {
    display: grid;
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .scope {
    display: grid;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px solid var(--mat-sys-color-outline-variant);
  }
  .scope h3 {
    margin: 0 0 4px;
    font: var(--mat-sys-title-small);
  }
  .scope-warning {
    display: grid;
    gap: 8px;
    padding: 12px;
    border-radius: 8px;
    color: var(--mat-sys-on-tertiary-container);
    background: var(--mat-sys-tertiary-container);
  }
  .scope-warning p {
    margin: 0;
  }
`;

/* ---------------------------------------------------------------- new session */

export type NewSessionResult = {
  title: string;
  level: string;
  customerUUID: string | null;
  ticketUUID: string | null;
  deviceUUIDs: string[];
  /** Only for a scope other than `devices` (SC3); absent keeps today's session. */
  scopeKind?: RemoteScopeKind;
  groupUUID?: string | null;
  aiAutonomy?: RemoteAiAutonomy;
  aiBudgetCredits?: number | null;
  scopeMaxDevices?: number | null;
};

/**
 * `+ Nova`: title, level, optional customer and ticket, the devices of the session and, with the
 * scope permission and the tenant switch (always on the platform desk), the AI scope.
 */
@Component({
  selector: 'mns-support-remote-new-dialog',
  providers: [REMOTE_DIALOG_CONTEXT, RemoteAssistService],
  standalone: true,
  imports: [
    FieldHelpComponent,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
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
                (valueChange)="setCustomer($any($event) ?? '')"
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
            @if (scopeAvailable()) {
              <section class="scope" [attr.aria-label]="'support.remote.scope.title' | transloco">
                <h3>{{ 'support.remote.scope.title' | transloco }}</h3>
                <mns-search-select-field
                  class="scope-kind"
                  [label]="'support.remote.scope.field.kind' | transloco"
                  [help]="'support.remote.scope.field.kindHelp' | transloco"
                  [options]="kindOptions()"
                  [translateOptions]="true"
                  [value]="scopeKind()"
                  (valueChange)="setKind(text($event))"
                />
                @if (scopeKind() === 'group') {
                  <mns-search-select-field
                    class="scope-group"
                    [label]="'support.remote.scope.field.group' | transloco"
                    [help]="'support.remote.scope.field.groupHelp' | transloco"
                    [options]="groupOptions()"
                    [loading]="groupsLoading()"
                    [loadError]="groupsFailed()"
                    [invalid]="touched() && !group()"
                    [errorMessage]="'support.remote.scope.field.groupRequired' | transloco"
                    [value]="group()"
                    (valueChange)="group.set(text($event))"
                  />
                }
                @if (scoped()) {
                  <mns-search-select-field
                    class="scope-autonomy"
                    [label]="'support.remote.scope.field.autonomy' | transloco"
                    [help]="'support.remote.scope.field.autonomyHelp' | transloco"
                    [options]="autonomyOptions"
                    [translateOptions]="true"
                    [value]="autonomy()"
                    (valueChange)="autonomy.set(text($event) === 'off' ? 'off' : 'read')"
                  />
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'support.remote.scope.field.budget' | transloco }}</mat-label>
                    <input
                      matInput
                      type="number"
                      name="scopeBudget"
                      min="1"
                      step="1"
                      [ngModel]="budget()"
                      (ngModelChange)="budget.set($event)"
                    />
                    <mns-field-help
                      matIconSuffix
                      [label]="'support.remote.scope.field.budget' | transloco"
                      [text]="'support.remote.scope.field.budgetHelp' | transloco"
                    />
                    @if (touched() && !budgetValid()) {
                      <mat-error>{{
                        'support.remote.scope.field.budgetInvalid' | transloco
                      }}</mat-error>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'support.remote.scope.field.maxDevices' | transloco }}</mat-label>
                    <input
                      matInput
                      type="number"
                      name="scopeMaxDevices"
                      min="1"
                      [attr.max]="maxCeiling"
                      step="1"
                      [ngModel]="maxDevices()"
                      (ngModelChange)="maxDevices.set($event)"
                    />
                    <mns-field-help
                      matIconSuffix
                      [label]="'support.remote.scope.field.maxDevices' | transloco"
                      [text]="'support.remote.scope.field.maxDevicesHelp' | transloco"
                    />
                    @if (touched() && !maxDevicesValid()) {
                      <mat-error>{{
                        'support.remote.scope.field.maxDevicesInvalid' | transloco
                      }}</mat-error>
                    }
                  </mat-form-field>
                  <div class="scope-warning" role="note">
                    <p>{{ 'support.remote.scope.warning' | transloco }}</p>
                    <mat-checkbox
                      class="scope-ack"
                      name="scopeAck"
                      [ngModel]="acknowledged()"
                      (ngModelChange)="acknowledged.set($event === true)"
                      >{{ 'support.remote.scope.acknowledge' | transloco }}</mat-checkbox
                    >
                  </div>
                }
              </section>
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
          <button
            mat-flat-button
            type="button"
            class="create"
            [disabled]="scoped() && !acknowledged()"
            (click)="submit()"
          >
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
  private readonly api = inject(ApiService);
  private readonly assist = inject(RemoteAssistService);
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

  // ------------------------------------------------------------------ AI scope (SC3)

  readonly maxCeiling = SCOPE_MAX_DEVICES_CEILING;
  /** UX only: the API refuses a scope without the permission or with the tenant switch off. */
  readonly scopePermitted = canRemote(
    this.context.platform,
    this.auth.user()?.permissions ?? [],
    SCOPE_PERMISSION,
  );
  /** Tenant scope settings, read only when the scope section may show. */
  private readonly settingsResource = resource({
    params: () => (this.context.platform || this.scopePermitted ? true : undefined),
    loader: () => this.assist.settings(),
  });
  /** Null until loaded, when the user lacks the scope permission or when the read failed. */
  readonly settings = computed<SettingsRecord | null>(() =>
    this.settingsResource.hasValue() ? this.settingsResource.value() : null,
  );
  /** The platform desk has no tenant switch; a tenant needs the permission and the switch. */
  readonly scopeAvailable = computed(
    () => this.context.platform || (this.scopePermitted && this.settings()?.scopeEnabled === true),
  );
  readonly scopeKind = signal<RemoteScopeKind>('devices');
  readonly scoped = computed(() => this.scopeAvailable() && this.scopeKind() !== 'devices');
  readonly group = signal('');
  /** Device groups, read when the group kind is chosen, per customer boundary. */
  private readonly groupsResource = resource({
    params: () =>
      this.scopeKind() === 'group' ? { customer: this.customerUUID() ?? '' } : undefined,
    loader: async ({ params }) => {
      const response = await this.api.get<unknown>(
        `${this.context.network}/device-groups?limit=500&offset=0${params.customer ? `&customerUUID=${encodeURIComponent(params.customer)}` : ''}`,
        { silent: true },
      );
      return unwrap<{ items?: RemoteRecord[] }>(response)?.items ?? [];
    },
  });
  readonly groups = computed<RemoteRecord[]>(() =>
    this.groupsResource.hasValue() ? this.groupsResource.value() : [],
  );
  readonly groupsLoading = computed(() => this.groupsResource.isLoading());
  readonly groupsFailed = computed(() => this.groupsResource.status() === 'error');
  readonly autonomy = signal<RemoteAiAutonomy>('read');
  /** Prefilled from the tenant default (500 when none, D6); the user may change it. */
  readonly budget = linkedSignal<number | string | null>(
    () => this.settings()?.scopeDefaultBudgetCredits ?? DEFAULT_SCOPE_BUDGET,
  );
  readonly maxDevices = linkedSignal<number | string | null>(
    () => this.settings()?.scopeMaxDevices ?? DEFAULT_SCOPE_MAX_DEVICES,
  );
  readonly acknowledged = signal(false);
  readonly autonomyOptions = [
    { value: 'read', label: 'support.remote.scope.autonomy.read' },
    { value: 'off', label: 'support.remote.scope.autonomy.off' },
  ];
  private customerUUID(): string | null {
    return this.context.platform ? null : this.customer() || null;
  }
  readonly kindOptions = computed(() =>
    scopeKindsFor(!!this.customer() && !this.context.platform).map((value) => ({
      value,
      label: `support.remote.scope.kind.${value}`,
    })),
  );
  /** Groups of the chosen customer boundary; without a customer, the own-infrastructure groups. */
  readonly groupOptions = computed(() => {
    const customer = this.customerUUID();
    return this.groups()
      .filter((group) => groupFitsCustomer(group, customer))
      .map((group) => ({ value: text(group['NdgUUID']), label: text(group['NdgName']) }))
      .filter((option) => option.value);
  });
  readonly budgetValid = computed(() => {
    const value = Number(this.budget());
    return this.budget() !== '' && this.budget() !== null && Number.isFinite(value) && value > 0;
  });
  readonly maxDevicesValid = computed(() => {
    const value = Number(this.maxDevices());
    return (
      this.maxDevices() !== '' &&
      this.maxDevices() !== null &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= SCOPE_MAX_DEVICES_CEILING
    );
  });

  setCustomer(value: string) {
    this.customer.set(value);
    // A kind that no longer fits the customer falls back to the plain device list.
    if (!scopeKindsFor(!!value && !this.context.platform).includes(this.scopeKind())) {
      this.setKind('devices');
    }
    this.group.set('');
  }

  setKind(value: string) {
    const kind = (scopeKindsFor(!!this.customer() && !this.context.platform) as string[]).includes(
      value,
    )
      ? (value as RemoteScopeKind)
      : 'devices';
    this.scopeKind.set(kind);
    if (kind === 'devices') this.acknowledged.set(false);
  }

  submit() {
    this.touched.set(true);
    const title = this.title().trim();
    if (!title) return;
    const base: NewSessionResult = {
      title,
      level: this.level(),
      customerUUID: this.customerUUID(),
      ticketUUID: this.ticket() || null,
      deviceUUIDs: this.devices(),
    };
    if (!this.scoped()) {
      this.ref.close(base);
      return;
    }
    if (!this.acknowledged() || !this.budgetValid() || !this.maxDevicesValid()) return;
    if (this.scopeKind() === 'group' && !this.group()) return;
    this.ref.close({
      ...base,
      scopeKind: this.scopeKind(),
      groupUUID: this.scopeKind() === 'group' ? this.group() : null,
      aiAutonomy: this.autonomy(),
      aiBudgetCredits: Number(this.budget()),
      scopeMaxDevices: Number(this.maxDevices()),
    });
  }
}

/* ---------------------------------------------------------------- raise AI budget */

export type BudgetData = { used: number; budget: number };

/** "Ampliar orçamento": the new AI credit budget of the session (only upward). */
@Component({
  selector: 'mns-support-remote-budget-dialog',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FormsModule,
    MatButtonModule,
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
          <h2>{{ 'support.remote.scope.budget.title' | transloco }}</h2>
          <p>
            {{
              'support.remote.scope.budget.description'
                | transloco: { used: data.used, budget: data.budget }
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="fields">
            <mat-form-field appearance="outline">
              <mat-label>{{ 'support.remote.scope.field.budget' | transloco }}</mat-label>
              <input
                matInput
                type="number"
                name="budget"
                step="1"
                [attr.min]="data.budget + 1"
                [ngModel]="value()"
                (ngModelChange)="value.set($event)"
              />
              <mns-field-help
                matIconSuffix
                [label]="'support.remote.scope.field.budget' | transloco"
                [text]="'support.remote.scope.budget.help' | transloco"
              />
              @if (touched() && !valid()) {
                <mat-error>{{ 'support.remote.scope.budget.invalid' | transloco }}</mat-error>
              }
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
          <button mat-flat-button type="button" (click)="submit()">
            {{ 'support.remote.scope.budget.confirm' | transloco }}
          </button>
        </div>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemoteBudgetDialogComponent {
  readonly data = inject<BudgetData>(MAT_DIALOG_DATA);
  readonly ref = inject<MatDialogRef<SupportRemoteBudgetDialogComponent, number>>(MatDialogRef);
  readonly value = signal<number | string | null>(
    Math.max(this.data.budget, this.data.used) + DEFAULT_SCOPE_BUDGET,
  );
  readonly touched = signal(false);
  readonly valid = computed(() => {
    const value = Number(this.value());
    return this.value() !== '' && Number.isFinite(value) && value > this.data.budget;
  });

  submit() {
    this.touched.set(true);
    if (!this.valid()) return;
    this.ref.close(Number(this.value()));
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

export type SupportRemoteLevelResult = { level: 'n1' | 'n2' | 'n3'; reason: string };

@Component({
  selector: 'mns-support-remote-level-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MnsSearchSelectFieldComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: [DIALOG_STYLES],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'support.remote.levelDialog.title' | transloco }}</h2>
          <p>{{ 'support.remote.levelDialog.reconnect' | transloco }}</p>
        </div>
        <mns-report-problem-button />
      </header>
      <div class="dialog-content"><div class="dialog-scroll"><div class="fields">
        <mns-search-select-field
          [label]="'support.remote.field.level' | transloco"
          [options]="options"
          [translateOptions]="true"
          [value]="level()"
          (valueChange)="level.set(text($event))"
        />
        @if (raising()) {
          <mat-form-field appearance="outline">
            <mat-label>{{ 'support.remote.levelDialog.reason' | transloco }}</mat-label>
            <textarea matInput name="reason" maxlength="500" required [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
            @if (touched() && !reasonValid()) {
              <mat-error>{{ 'support.remote.levelDialog.reasonRequired' | transloco }}</mat-error>
            }
          </mat-form-field>
        }
        @if (raising()) { <p class="scope-warning">{{ 'support.remote.levelDialog.warning' | transloco }}</p> }
      </div></div></div>
      <mat-dialog-actions class="form-actions">
        <button mat-stroked-button type="button" (click)="ref.close()">{{ 'Cancel' | transloco }}</button>
        <button mat-flat-button type="button" (click)="submit()">{{ 'support.remote.levelDialog.confirm' | transloco }}</button>
      </mat-dialog-actions>
    </div>
  `,
})
export class SupportRemoteLevelDialogComponent {
  readonly data = inject<{ current: string; levels: readonly string[] }>(MAT_DIALOG_DATA);
  readonly ref = inject<MatDialogRef<SupportRemoteLevelDialogComponent, SupportRemoteLevelResult>>(MatDialogRef);
  readonly text = text;
  readonly level = signal(this.data.current);
  readonly reason = signal('');
  readonly touched = signal(false);
  readonly options = this.data.levels.map((value) => ({ value, label: `support.remote.level.${value}` }));
  readonly raising = computed(() => REMOTE_LEVELS.indexOf(this.level() as (typeof REMOTE_LEVELS)[number]) > REMOTE_LEVELS.indexOf(this.data.current as (typeof REMOTE_LEVELS)[number]));
  readonly reasonValid = computed(() => levelChangeReasonValid(this.reason()));

  submit() {
    this.touched.set(true);
    if (this.raising() && !this.reasonValid()) return;
    this.ref.close({ level: this.level() as 'n1' | 'n2' | 'n3', reason: this.reason().trim() });
  }
}
