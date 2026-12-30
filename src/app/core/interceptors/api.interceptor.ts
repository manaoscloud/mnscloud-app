import { isRuntimeTokenReplaceConfirmationRequired } from '../../shared/install-command-dialog/runtime-install-token';
import { OFFLINE_ERROR_MESSAGE, apiErrorMessage } from '../api-error-message';
import { ApiErrorToastService } from '../api-error-toast.service';
import { Injector, inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { catchError, tap, throwError } from 'rxjs';
import { HANDLED_ERRORS, SILENT_ERRORS } from './silent-errors';

import { AuthService } from '../../services/auth.service';
import { SnackbarService } from '../../services/snackbar.service';
import { ClientDiagnosticsService } from '../../services/client-diagnostics.service';
import { APP_BUILD_INFO } from '../../app-build-info';
import { AppUpdateService } from '../../services/app-update.service';
import { resolveApiBaseUrl } from '../../shared/runtime/app-runtime-config';

/** Client identity sent to the API (versions in use metric). */
export const CLIENT_VERSION_HEADER = 'X-Mns-Client';
/** App version installed on every App node, announced by the API on each response. */
export const APP_VERSION_HEADER = 'X-Mns-App-Version';

function isApiRequest(url: string) {
  return url.startsWith(`${resolveApiBaseUrl()}/`);
}

function isExternalRequest(url: string) {
  if (!/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined') return true;
  try {
    return new URL(url).origin !== window.location.origin;
  } catch {
    return false;
  }
}

function cookieValue(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const match = document.cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(prefix));
  return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

function isMutatingRequest(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

function requestPath(url: string): string {
  try {
    const parsed = new URL(
      url,
      typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
    );
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/** Server reason of a JSON error body: code, text and rejected field names (never the values). */
function serverReason(body: Record<string, unknown> | null) {
  if (!body) return {};
  const fields = Array.isArray(body['fields'])
    ? (body['fields'] as unknown[])
        .map((field) =>
          typeof field === 'string'
            ? field
            : typeof (field as { field?: unknown } | null)?.field === 'string'
              ? String((field as { field: string }).field)
              : '',
        )
        .filter(Boolean)
        .slice(0, 20)
    : [];
  return {
    ...(typeof body['code'] === 'string' && body['code'] ? { code: body['code'] } : {}),
    ...(typeof body['error'] === 'string' && body['error']
      ? { error: body['error'].slice(0, 300) }
      : {}),
    ...(fields.length ? { fields } : {}),
  };
}

function recordFailure(
  diagnostics: ClientDiagnosticsService,
  req: HttpRequest<unknown>,
  error: HttpErrorResponse,
  message: string | null,
) {
  const body = error.error && typeof error.error === 'object' ? error.error : null;
  diagnostics.recordFailedRequest({
    method: req.method,
    url: requestPath(req.urlWithParams),
    status: error.status,
    requestId:
      error.headers?.get('X-Correlation-ID') ??
      (typeof body?.correlationId === 'string' ? body.correlationId : null),
    message,
    ...serverReason(body),
  });
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (isExternalRequest(req.url)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const snack = inject(SnackbarService);
  const diagnostics = inject(ClientDiagnosticsService);
  const injector = inject(Injector);
  const csrfToken = isMutatingRequest(req.method) ? cookieValue('mnscloud_csrf') : null;
  const bootstrapToken = auth.sessionBootstrapToken();
  const setHeaders: Record<string, string> = {};
  const apiRequest = isApiRequest(req.url);
  if (apiRequest) {
    setHeaders[CLIENT_VERSION_HEADER] = `${APP_BUILD_INFO.product}/${APP_BUILD_INFO.version}`;
  }
  if (csrfToken) setHeaders['X-CSRF-Token'] = csrfToken;
  if (bootstrapToken && !req.headers.has('Authorization')) {
    setHeaders['Authorization'] = `Bearer ${bootstrapToken}`;
  }

  const authReq = req.clone({
    withCredentials: true,
    ...(Object.keys(setHeaders).length ? { setHeaders } : {}),
  });

  const appUpdate = apiRequest ? injector.get(AppUpdateService) : null;
  return next(authReq).pipe(
    tap((event) => {
      if (appUpdate && event instanceof HttpResponse) {
        appUpdate.hint(event.headers.get(APP_VERSION_HEADER));
      }
    }),
    catchError((error: HttpErrorResponse) => {
      appUpdate?.hint(error.headers?.get(APP_VERSION_HEADER));
      // Background reads stay quiet; an expired session is still handled below.
      if (req.context.get(SILENT_ERRORS) && error.status !== 401) {
        return throwError(() => error);
      }
      if (req.context.get(HANDLED_ERRORS) && error.status !== 401) {
        recordFailure(diagnostics, req, error, error.message);
        return throwError(() => error);
      }
      // Offline / erro de rede
      if (error.status === 0) {
        recordFailure(diagnostics, req, error, 'Network error');
        snack.error(OFFLINE_ERROR_MESSAGE);
        return throwError(() => error);
      }

      // Sessão expirada / não autorizado
      if (error.status === 401) {
        if (!auth.isLoggedIn()) {
          return throwError(() => error);
        }
        auth.expireSession();
        snack.error('Your session has expired. Please sign in again.');
        return throwError(() => error);
      }

      // Interactive confirmation (not a failure): the caller asks the operator and retries.
      if (isRuntimeTokenReplaceConfirmationRequired(error)) {
        return throwError(() => error);
      }

      // Outros erros (422, 400, 500 etc.): the same message chain the CRUD pages use.
      const message = apiErrorMessage(error);
      recordFailure(diagnostics, req, error, message.key);
      injector.get(ApiErrorToastService).show(message, error, { url: req.url });

      return throwError(() => error);
    }),
  );
};
