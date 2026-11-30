import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../../../core/environment/environment-context';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import {
  OauthGrantItem,
  OauthGrantsListData,
  OauthService,
} from '../../../services/oauth/oauth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { TenantService } from '../../../services/tenant.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import { SlowConfirmDialogComponent } from '../../../shared/slow-confirm-dialog/slow-confirm-dialog';

const EMPTY_GRANTS: OauthGrantsListData = {
  items: [],
  total: 0,
  limit: 50,
  offset: 0,
};

export function formatGrantListValue(value: unknown): string {
  if (Array.isArray(value)) {
    const parts = value.map((item) => String(item ?? '').trim()).filter(Boolean);
    return parts.length ? parts.join(', ') : '-';
  }
  const text = String(value ?? '').trim();
  return text || '-';
}

export function formatGrantOwner(row: ConfigurableCrudRecord): string {
  const parts = [row['ownerName'], row['ownerEmail']]
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
  return parts.length ? parts.join(' · ') : '-';
}

// crud-template-exempt: OAuth connected applications uses mns-page-shell with the Todos do tenant slide toggle and mns-global-table (phase M3)
@Component({
  selector: 'app-user-connected-apps',
  standalone: true,
  imports: [
    PageShellComponent,
    GlobalTableComponent,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './connected-apps.html',
  styleUrl: './connected-apps.scss',
})
export class UserConnectedAppsPage {
  private readonly oauth = inject(OauthService);
  private readonly auth = inject(AuthService);
  private readonly tenants = inject(TenantService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);
  private readonly i18n = inject(AppI18nService);

  readonly allTenant = signal(false);
  readonly revoking = signal(false);

  readonly canManageTenantTokens = computed(() =>
    hasEffectivePermission(
      this.auth.user()?.permissions ?? [],
      'tenant.security.api-tokens.manage',
    ),
  );

  readonly effectiveAllTenant = computed(() => this.canManageTenantTokens() && this.allTenant());

  readonly activeEnvironmentUUID = computed(
    () =>
      normalizeEnvironmentUUID(this.tenants.selectedTenant()?.EnvironmentUUID) ??
      normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID) ??
      readStoredEnvironmentUUID(),
  );

  readonly grantsResource = resource({
    params: () => ({
      all: this.effectiveAllTenant(),
      environmentUUID: this.activeEnvironmentUUID(),
    }),
    defaultValue: EMPTY_GRANTS,
    loader: async ({ params }): Promise<OauthGrantsListData> => {
      if (!this.auth.isLoggedIn() || !params.environmentUUID) return EMPTY_GRANTS;
      return await this.oauth.listGrants({ all: params.all });
    },
  });

  readonly rows = computed<readonly OauthGrantItem[]>(() => this.grantsResource.value().items);
  readonly loading = computed(() => this.grantsResource.isLoading() || this.revoking());

  readonly grantsTable = defineGlobalTable({
    key: 'user/connected-apps',
    uuidField: 'uuid',
    emptyLabel: 'oauth.grants.empty',
    columns: [
      {
        id: 'clientName',
        label: 'oauth.grants.clientName',
        kind: 'identity',
        field: 'clientName',
        uuidField: 'uuid',
        detail: (row) => String(row['clientUri'] ?? '').trim(),
      },
      {
        id: 'scope',
        label: 'oauth.grants.scope',
        field: 'scope',
        translateValue: false,
        value: (row) => formatGrantListValue(row['scope']),
      },
      {
        id: 'modules',
        label: 'oauth.grants.modules',
        field: 'modules',
        translateValue: false,
        value: (row) => formatGrantListValue(row['modules']),
      },
      {
        id: 'owner',
        label: 'oauth.grants.owner',
        field: 'ownerName',
        translateValue: false,
        value: (row) => formatGrantOwner(row),
      },
      {
        id: 'createdAt',
        label: 'oauth.grants.createdAt',
        kind: 'datetime',
        field: 'createdAt',
      },
      {
        id: 'lastUsedAt',
        label: 'oauth.grants.lastUsedAt',
        kind: 'datetime',
        field: 'lastUsedAt',
      },
      {
        id: 'expiresAt',
        label: 'oauth.grants.expiresAt',
        kind: 'datetime',
        field: 'expiresAt',
      },
    ],
    rowActions: [
      {
        key: 'revoke',
        label: 'oauth.grants.revoke',
        icon: 'link_off',
        tooltip: 'oauth.grants.revokeTooltip',
        inline: true,
        run: (row) => this.confirmAndRevoke(row),
      },
    ],
  });

  setAllTenant(checked: boolean): void {
    if (!this.canManageTenantTokens()) return;
    this.allTenant.set(Boolean(checked));
  }

  reload(): void {
    this.grantsResource.reload();
  }

  async confirmAndRevoke(row: ConfigurableCrudRecord): Promise<void> {
    const uuid = String(row['uuid'] ?? '').trim();
    if (!uuid || this.revoking()) return;

    const confirmed = await this.openRevokeConfirmDialog();
    if (!confirmed) return;

    this.revoking.set(true);
    try {
      await this.oauth.revokeGrant(uuid);
      this.snack.success(this.i18n.t('oauth.grants.revokedSuccess'));
      this.grantsResource.reload();
    } catch (error) {
      const err = error as { error?: { error?: string; message?: string }; message?: string };
      const message =
        err?.error?.error ||
        err?.error?.message ||
        err?.message ||
        this.i18n.t('oauth.grants.revokeFailed');
      this.snack.error(message);
    } finally {
      this.revoking.set(false);
    }
  }

  protected async openRevokeConfirmDialog(): Promise<boolean> {
    const ref = this.dialog.open(SlowConfirmDialogComponent, {
      width: '420px',
      panelClass: 'slow-confirm-dialog',
      disableClose: true,
      data: {
        title: this.i18n.t('oauth.grants.revokeTitle'),
        message: this.i18n.t('oauth.grants.revokeMessage'),
        confirmLabel: this.i18n.t('oauth.grants.revoke'),
      },
    });
    return Boolean(await firstValueFrom(ref.afterClosed()));
  }
}
