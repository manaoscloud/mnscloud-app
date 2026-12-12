import { Injectable, inject, signal } from '@angular/core';
import { networkCatalogPermissionAliases } from '../core/guards/network-catalog-permissions';
import { AuthService } from './auth.service';
import { ContextModeService } from './context-mode.service';

/**
 * Menu-level access checks shared by the layout (sidebar filter) and pages that offer their own
 * module choice, such as Revenda › Contas. Presentation only: the API enforces every permission
 * and commercial entitlement on its own.
 */
@Injectable({ providedIn: 'root' })
export class NavAccessService {
  private readonly auth = inject(AuthService);
  private readonly contextModes = inject(ContextModeService);

  /** Entitlement codes granted to the active tenant; loaded by the main layout. */
  readonly commercialEntitlements = signal<string[]>([]);

  hasPermission(required: string): boolean {
    if (networkCatalogPermissionAliases(required).some((alias) => this.hasPermission(alias)))
      return true;
    const normalizedRequired = required.toLowerCase();
    const permissions = this.auth.user()?.permissions ?? [];
    return permissions.some((permission) => {
      const normalizedPermission = String(permission ?? '').toLowerCase();
      if (normalizedPermission === normalizedRequired) return true;
      if (normalizedPermission === 'platform.master.access') return true;
      if (normalizedPermission === 'tenant.*' && normalizedRequired.startsWith('tenant.'))
        return true;
      if (!normalizedPermission.includes('*')) return false;
      const pattern = `^${normalizedPermission
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')}$`;
      return new RegExp(pattern).test(normalizedRequired);
    });
  }

  hasPermissions(required?: string[]): boolean {
    return (required ?? []).every((permission) => this.hasPermission(permission));
  }

  /**
   * Same rule as the API gate (`FuncBillingEntitlementMatches`, used by
   * `ProcBillingEntitlementAssert`): a grant satisfies the requirement when it is the same code or
   * a wildcard that covers it. A resource grant (`module.cyber-security.secret-accounts`) never
   * satisfies a module requirement (`module.cyber-security.*`): the API answers 402 for it, so the
   * App must not show the entry either.
   */
  hasCommercialEntitlement(required?: string): boolean {
    if (!required) return true;
    if (this.contextModes.isMasterUser() && this.contextModes.effectiveMode() === 'master')
      return true;

    const normalizedRequired = required.toLowerCase();
    return this.commercialEntitlements().some((grant) => {
      const normalizedGrant = grant.toLowerCase();
      if (normalizedGrant === normalizedRequired) return true;
      if (
        !normalizedGrant.endsWith('*') ||
        normalizedGrant.indexOf('*') !== normalizedGrant.length - 1
      )
        return false;
      return normalizedRequired.startsWith(normalizedGrant.slice(0, -1));
    });
  }
}
