import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoPipe } from '@jsverse/transloco';

import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../../../core/environment/environment-context';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { OauthConsentData, OauthService } from '../../../services/oauth/oauth.service';
import { TenantAccess, TenantService } from '../../../services/tenant.service';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { PageShellComponent } from '../../../shared/pages/page-shell';

export type OauthConsentErrorKind = 'invalid_request' | 'refused' | 'generic';

export interface OauthConsentError {
  kind: OauthConsentErrorKind;
  message: string;
}

interface OauthConsentSnapshot {
  data: OauthConsentData | null;
  error: OauthConsentError | null;
}

export function hasWriteScope(scopes: readonly string[] | null | undefined): boolean {
  if (!Array.isArray(scopes)) return false;
  return scopes.some((scope) => {
    const normalized = String(scope ?? '').trim().toLowerCase();
    return normalized === 'mcp:write' || /^mcp:[^:\s]+:write$/.test(normalized);
  });
}

@Component({
  selector: 'app-oauth-consent',
  standalone: true,
  imports: [
    PageShellComponent,
    MatButtonModule,
    MatCheckboxModule,
    MatChipsModule,
    MatIconModule,
    MatMenuModule,
    MNS_MENU,
    TranslocoPipe,
  ],
  templateUrl: './oauth-consent.html',
  styleUrl: './oauth-consent.scss',
})
export class OauthConsentPage {
  private readonly route = inject(ActivatedRoute);
  private readonly oauth = inject(OauthService);
  private readonly auth = inject(AuthService);
  protected readonly tenants = inject(TenantService);
  private readonly i18n = inject(AppI18nService);

  private readonly queryParamMap = toSignal(this.route.queryParamMap);
  readonly requestToken = computed(() => (this.queryParamMap()?.get('request') ?? '').trim());

  readonly activeEnvironmentUUID = computed(
    () =>
      normalizeEnvironmentUUID(this.tenants.selectedTenant()?.EnvironmentUUID) ??
      normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID) ??
      readStoredEnvironmentUUID(),
  );

  readonly currentTenantName = computed(() => {
    const envUuid = this.activeEnvironmentUUID();
    const selected = this.tenants.selectedTenant();
    if (
      selected?.EnvironmentName &&
      normalizeEnvironmentUUID(selected.EnvironmentUUID) === envUuid
    ) {
      return selected.EnvironmentName;
    }
    const found = this.tenants
      .tenants()
      .find((item) => normalizeEnvironmentUUID(item.EnvironmentUUID) === envUuid);
    return found?.EnvironmentName ?? selected?.EnvironmentName ?? envUuid ?? '';
  });

  readonly submitting = signal(false);
  readonly submitError = signal<OauthConsentError | null>(null);

  readonly consentResource = resource({
    params: () => ({
      request: this.requestToken(),
      environmentUUID: this.activeEnvironmentUUID(),
    }),
    defaultValue: { data: null, error: null } as OauthConsentSnapshot,
    loader: async ({ params }): Promise<OauthConsentSnapshot> => {
      this.submitError.set(null);
      if (!params.request) {
        return {
          data: null,
          error: {
            kind: 'invalid_request',
            message: this.i18n.t('oauth.consent.error.requestExpired'),
          },
        };
      }
      try {
        const data = await this.oauth.getConsentRequest(params.request);
        return { data, error: null };
      } catch (error) {
        return { data: null, error: this.resolveError(error) };
      }
    },
  });

  readonly consent = computed(() => this.consentResource.value().data);
  readonly error = computed(() => this.submitError() ?? this.consentResource.value().error);
  readonly loading = computed(() => this.consentResource.isLoading() || this.submitting());

  /** Checked only when the requested scopes include mcp:write; user can toggle before deciding. */
  readonly allowWrite = linkedSignal(() => hasWriteScope(this.consent()?.scopes));

  constructor() {
    if (!this.tenants.tenants().length && !this.tenants.loading()) {
      void this.tenants.loadTenants();
    }
  }

  reload(): void {
    this.submitError.set(null);
    this.consentResource.reload();
  }

  switchTenant(env: TenantAccess): void {
    const nextUuid = normalizeEnvironmentUUID(env?.EnvironmentUUID);
    if (!nextUuid) return;
    const changed = nextUuid !== this.activeEnvironmentUUID();
    this.tenants.setTenant(env);
    this.auth.updateUser({ EnvironmentUUID: nextUuid });
    this.submitError.set(null);
    if (!changed) {
      this.consentResource.reload();
    }
  }

  setAllowWrite(checked: boolean): void {
    this.allowWrite.set(Boolean(checked));
  }

  async decide(approve: boolean): Promise<void> {
    const request = this.requestToken();
    if (!request || this.submitting()) return;
    this.submitting.set(true);
    this.submitError.set(null);
    try {
      const result = await this.oauth.submitConsentDecision({
        request,
        approve,
        write: this.allowWrite(),
      });
      if (result.redirectUrl) {
        this.navigateToRedirect(result.redirectUrl);
      }
    } catch (error) {
      this.submitError.set(this.resolveError(error));
    } finally {
      this.submitting.set(false);
    }
  }

  protected navigateToRedirect(redirectUrl: string): void {
    window.location.assign(redirectUrl);
  }

  private resolveError(error: unknown): OauthConsentError {
    const err = error as {
      status?: number;
      error?: { code?: string; error?: string; message?: string };
      message?: string;
    } | null;
    const status = Number(err?.status ?? 0);
    const code = String(err?.error?.code ?? '').trim();
    const apiMessage = String(err?.error?.error ?? err?.error?.message ?? '').trim();

    if (code === 'OAUTH_REQUEST_INVALID' || status === 400) {
      return {
        kind: 'invalid_request',
        message: this.i18n.t('oauth.consent.error.requestExpired'),
      };
    }

    if (code === 'OAUTH_AUTHORIZE_REFUSED' || status === 403) {
      return {
        kind: 'refused',
        message: apiMessage || this.i18n.t('oauth.consent.error.refused'),
      };
    }

    return {
      kind: 'generic',
      message: apiMessage || String(err?.message ?? '') || this.i18n.t('oauth.consent.error.loadFailed'),
    };
  }
}
