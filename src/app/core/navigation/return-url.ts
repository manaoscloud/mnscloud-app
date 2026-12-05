import { Router, UrlTree } from '@angular/router';

/** Query parameter that carries the page to open after sign-in (e-mail deep links). */
export const RETURN_URL_PARAM = 'returnUrl';

const MAX_RETURN_URL = 2000;

/**
 * Accepts only an App-internal path: one leading slash, no scheme, host, backslash or control
 * characters, never the sign-in page itself. Anything else is dropped (no open redirect).
 */
export function safeReturnUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (!url || url.length > MAX_RETURN_URL) return null;
  if (!url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(url) || /^\/[a-z][a-z0-9+.-]*:/i.test(url)) return null;
  if (/^\/signin(?:[/?#]|$)/.test(url)) return null;
  return url;
}

/** Web clients served by the edge beside the App; sign-in returns to them with a full page load. */
export const WEB_CLIENT_PREFIXES: readonly string[] = ['/conversations-app/'];

/** True when a (safe) return url points under a web-client prefix, not at an Angular route. */
export function isWebClientReturnUrl(value: unknown): boolean {
  const url = safeReturnUrl(value);
  return !!url && WEB_CLIENT_PREFIXES.some((prefix) => url.startsWith(prefix));
}

/**
 * Opens the return url: web clients with a full page load (same origin, they are not Angular
 * routes), everything else through the router. Returns true when a full load was started.
 */
export function openReturnUrl(
  value: unknown,
  assign: (url: string) => void = (url) => window.location.assign(url),
): boolean {
  const url = safeReturnUrl(value);
  if (!url || !isWebClientReturnUrl(url)) return false;
  assign(url);
  return true;
}

/** Sign-in page that returns to `url` (when safe) after a successful login. */
export function signinUrlTree(router: Router, url?: string | null): UrlTree {
  const returnUrl = safeReturnUrl(url);
  return router.createUrlTree(
    ['/signin'],
    returnUrl ? { queryParams: { [RETURN_URL_PARAM]: returnUrl } } : {},
  );
}
