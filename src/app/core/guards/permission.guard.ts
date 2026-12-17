import { networkCatalogPermissionAliases } from './network-catalog-permissions';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';

export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const permission = route.data?.['permission'];
  if (typeof permission !== 'string' || !permission.trim()) {
    return router.parseUrl('/dashboard');
  }

  const allowed = hasEffectivePermission(auth.user()?.permissions ?? [], permission);
  return allowed ? true : router.parseUrl('/dashboard');
};

/** Effective permission match shared by route guards and in-page actions (wildcards, master). */
export function hasEffectivePermission(permissions: readonly unknown[], required: string): boolean {
  if (
    networkCatalogPermissionAliases(required).some((alias) =>
      hasEffectivePermission(permissions, alias),
    )
  )
    return true;
  const normalizedRequired = required.toLowerCase();
  return permissions.some((currentPermission) => {
    const normalizedPermission = String(currentPermission ?? '').toLowerCase();
    if (normalizedPermission === normalizedRequired) return true;
    if (
      normalizedPermission === 'platform.master.access' &&
      normalizedRequired.startsWith('platform.')
    ) {
      return true;
    }
    if (normalizedPermission === 'tenant.*' && normalizedRequired.startsWith('tenant.'))
      return true;
    if (!normalizedPermission.includes('*')) return false;
    const pattern = `^${normalizedPermission
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')}$`;
    return new RegExp(pattern).test(normalizedRequired);
  });
}

/** Refresh the navigation hint; the resource API independently authorizes each read. */
export const voipCapacityReadGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const api = inject(ApiService);
  const router = inject(Router);
  const loaded = await auth.loadMeFromApi(api);
  return loaded && auth.user()?.resourceAccess?.voipCapacityRead === true
    ? true
    : router.parseUrl('/dashboard');
};

/** Delegated Cyber Security platform pages: the API hint (or a master); the API reauthorizes. */
export const cyberPlatformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const api = inject(ApiService);
  const router = inject(Router);
  const loaded = await auth.loadMeFromApi(api);
  const user = auth.user();
  return loaded &&
    (user?.resourceAccess?.cyberPlatform === true ||
      (user?.permissions ?? []).includes('platform.master.access'))
    ? true
    : router.parseUrl('/dashboard');
};

/** Delegated Logs platform pages: the API hint (or a master); the API reauthorizes. */
export const logsPlatformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const api = inject(ApiService);
  const router = inject(Router);
  const loaded = await auth.loadMeFromApi(api);
  const user = auth.user();
  return loaded &&
    (user?.resourceAccess?.logsPlatform === true ||
      (user?.permissions ?? []).includes('platform.master.access'))
    ? true
    : router.parseUrl('/dashboard');
};
