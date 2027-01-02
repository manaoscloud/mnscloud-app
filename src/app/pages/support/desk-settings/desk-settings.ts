import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { FormField, disabled, form, validate } from '@angular/forms/signals';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { NavAccessService } from '../../../services/nav-access.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { SettingsPageComponent } from '../../../shared/pages/settings-page';

/** Response payload of GET/PUT support/settings. */
export interface SupportDeskSettings {
  notifyCustomerReceived: boolean;
  notifyCustomerReply: boolean;
  notifyCustomerStatus: boolean;
  notifyTeam: boolean;
  teamEmail: string | null;
  portalShowAgent: boolean;
  revision: number;
  updatedAt: string | null;
}

export type DeskSettingsForm = {
  notifyCustomerReceived: boolean;
  notifyCustomerReply: boolean;
  notifyCustomerStatus: boolean;
  notifyTeam: boolean;
  teamEmail: string;
  portalShowAgent: boolean;
};

const EMPTY_FORM: DeskSettingsForm = {
  notifyCustomerReceived: true,
  notifyCustomerReply: true,
  notifyCustomerStatus: true,
  notifyTeam: true,
  teamEmail: '',
  portalShowAgent: true,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Optional e-mail field: empty is valid, non-empty must be a valid e-mail address. */
export function isValidDeskTeamEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

/** Extracts the settings object from direct or `{ data }` / `{ data: { item } }` responses. */
export function unwrapDeskSettings(response: unknown): SupportDeskSettings | null {
  if (!response || typeof response !== 'object') return null;
  const record = response as Record<string, unknown>;
  const data = record['data'];
  const candidate =
    data && typeof data === 'object' ? ((data as Record<string, unknown>)['item'] ?? data) : record;
  if (!candidate || typeof candidate !== 'object') return null;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj['revision'] !== 'number') return null;
  return {
    notifyCustomerReceived: Boolean(obj['notifyCustomerReceived']),
    notifyCustomerReply: Boolean(obj['notifyCustomerReply']),
    notifyCustomerStatus: Boolean(obj['notifyCustomerStatus']),
    notifyTeam: Boolean(obj['notifyTeam']),
    teamEmail: typeof obj['teamEmail'] === 'string' ? obj['teamEmail'] : null,
    portalShowAgent: typeof obj['portalShowAgent'] === 'boolean' ? obj['portalShowAgent'] : true,
    revision: obj['revision'],
    updatedAt: typeof obj['updatedAt'] === 'string' ? obj['updatedAt'] : null,
  };
}

/** Extracts the API error code from an HTTP error. */
export function deskSettingsErrorCode(error: unknown): string {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? code.trim().toUpperCase() : '';
}

/** Extracts the HTTP status code from an error object. */
export function deskSettingsErrorStatus(error: unknown): number | null {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : null;
}

/** Singleton notification and mailbox settings for the tenant support desk. */
@Component({
  selector: 'app-support-desk-settings',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FieldInvalidDirective,
    FormField,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    SettingsPageComponent,
    TranslocoPipe,
  ],
  templateUrl: './desk-settings.html',
  styleUrl: './desk-settings.scss',
})
export class SupportDeskSettingsPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  private readonly navAccess = inject(NavAccessService);
  private readonly snack = inject(SnackbarService);
  private readonly revealInvalid = injectRevealInvalidFields();

  readonly canWrite = computed(() => this.navAccess.hasPermission('tenant.support.settings.write'));

  private readonly settingsResource = resource({
    loader: async () => {
      const response = await this.api.get<unknown>('support/settings');
      return unwrapDeskSettings(response);
    },
  });

  readonly loading = computed(() => this.settingsResource.isLoading());
  readonly saving = signal(false);
  readonly apiError = signal<string | null>(null);
  readonly serverTeamEmailInvalid = signal(false);
  readonly settings = signal<SupportDeskSettings | null>(null);

  readonly model = signal<DeskSettingsForm>({ ...EMPTY_FORM });
  private readonly baseline = signal<DeskSettingsForm>({ ...EMPTY_FORM });

  readonly settingsForm = form(this.model, (schema) => {
    // Users without the write permission see the settings but cannot change them.
    const locked = () => !this.canWrite();
    disabled(schema.notifyCustomerReceived, locked);
    disabled(schema.notifyCustomerReply, locked);
    disabled(schema.notifyCustomerStatus, locked);
    disabled(schema.notifyTeam, locked);
    disabled(schema.teamEmail, locked);
    disabled(schema.portalShowAgent, locked);
    validate(schema.teamEmail, ({ value }) =>
      isValidDeskTeamEmail(String(value() ?? ''))
        ? null
        : { kind: 'email', message: 'support.deskSettings.invalidTeamEmail' },
    );
  });

  readonly dirty = computed(
    () => this.canWrite() && JSON.stringify(this.model()) !== JSON.stringify(this.baseline()),
  );
  readonly valid = computed(() => this.settingsForm().valid() && !this.serverTeamEmailInvalid());
  readonly teamEmailInvalid = computed(
    () =>
      (this.settingsForm.teamEmail().invalid() && this.settingsForm.teamEmail().touched()) ||
      this.serverTeamEmailInvalid(),
  );

  private readonly settingsEffect = effect(() => {
    const value = this.settingsResource.value();
    if (value === undefined) return;
    this.apply(value);
  });

  private readonly errorEffect = effect(() => {
    const error = this.settingsResource.error();
    if (error) {
      this.apiError.set(this.errorMessage(error, 'support.deskSettings.loadFailed'));
    }
  });

  reload(): void {
    this.apiError.set(null);
    this.serverTeamEmailInvalid.set(false);
    this.settingsResource.reload();
  }

  cancel(): void {
    this.model.set({ ...this.baseline() });
    this.serverTeamEmailInvalid.set(false);
    this.apiError.set(null);
  }

  clearServerEmailError(): void {
    if (this.serverTeamEmailInvalid()) {
      this.serverTeamEmailInvalid.set(false);
    }
  }

  async save(): Promise<void> {
    if (!this.canWrite() || this.saving() || this.loading()) return;
    this.serverTeamEmailInvalid.set(false);
    if (!this.settingsForm().valid()) {
      this.revealInvalid(this.settingsForm());
      return;
    }

    const value = this.model();
    const trimmedEmail = value.teamEmail.trim();
    this.saving.set(true);
    this.apiError.set(null);
    try {
      const response = await this.api.put<unknown>(
        'support/settings',
        {
          notifyCustomerReceived: Boolean(value.notifyCustomerReceived),
          notifyCustomerReply: Boolean(value.notifyCustomerReply),
          notifyCustomerStatus: Boolean(value.notifyCustomerStatus),
          notifyTeam: Boolean(value.notifyTeam),
          teamEmail: trimmedEmail ? trimmedEmail : null,
          portalShowAgent: Boolean(value.portalShowAgent),
          revision: this.settings()?.revision ?? 0,
        },
        { handledErrors: true },
      );
      const saved = unwrapDeskSettings(response);
      if (saved) this.apply(saved);
      this.snack.success(this.i18n.t('support.deskSettings.saved'));
    } catch (error) {
      const status = deskSettingsErrorStatus(error);
      const code = deskSettingsErrorCode(error);
      if (status === 409 || code === 'SUPPORT_DESK_SETTING_CONFLICT') {
        const conflictMessage = this.i18n.t('support.deskSettings.conflict');
        this.apiError.set(conflictMessage);
        this.snack.warning(conflictMessage);
        this.settingsResource.reload();
        return;
      }
      if (code === 'SUPPORT_DESK_TEAM_EMAIL_INVALID') {
        this.serverTeamEmailInvalid.set(true);
        const invalidMessage = this.i18n.t('support.deskSettings.invalidTeamEmail');
        this.apiError.set(invalidMessage);
        this.revealInvalid(this.settingsForm());
        return;
      }
      const message = this.errorMessage(error, 'support.deskSettings.saveFailed');
      this.apiError.set(message);
      this.snack.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  private apply(settings: SupportDeskSettings | null): void {
    this.settings.set(settings);
    const next: DeskSettingsForm = settings
      ? {
          notifyCustomerReceived: Boolean(settings.notifyCustomerReceived),
          notifyCustomerReply: Boolean(settings.notifyCustomerReply),
          notifyCustomerStatus: Boolean(settings.notifyCustomerStatus),
          notifyTeam: Boolean(settings.notifyTeam),
          teamEmail: settings.teamEmail ?? '',
          portalShowAgent: Boolean(settings.portalShowAgent),
        }
      : { ...EMPTY_FORM };
    this.baseline.set({ ...next });
    this.model.set({ ...next });
    this.serverTeamEmailInvalid.set(false);
  }

  private errorMessage(error: unknown, fallbackKey: string): string {
    const body = (error as { error?: { error?: unknown } } | null)?.error?.error;
    if (typeof body === 'string' && body.trim()) return body;
    return this.i18n.t(fallbackKey);
  }
}
