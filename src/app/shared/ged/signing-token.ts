let captured = false;
let token = '';

/**
 * Reads the signing token from the URL fragment of `/sign/ged#<token>` and removes it from the
 * address bar. Called from `main.ts` before the app (and its router, diagnostics and error
 * handlers) can see the URL; the token then lives only in this module variable.
 */
export function captureGedSigningToken(): void {
  if (captured) return;
  captured = true;
  const { pathname, search, hash } = window.location;
  if (!/^\/sign\/ged\/?$/.test(pathname)) return;
  const raw = hash.replace(/^#\/?/, '');
  if (!raw) return;
  try {
    token = decodeURIComponent(raw).trim();
  } catch {
    token = raw.trim();
  }
  window.history.replaceState(
    window.history.state,
    '',
    `${pathname}${search}`,
  );
}

/** The captured token ('' when the link had none). */
export function gedSigningToken(): string {
  captureGedSigningToken();
  return token;
}

/** Test hook: forgets the captured token. */
export function resetGedSigningTokenForTests(): void {
  captured = false;
  token = '';
}
