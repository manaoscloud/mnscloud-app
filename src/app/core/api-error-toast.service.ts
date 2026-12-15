import { Injectable, Injector, inject } from '@angular/core';
import { SnackbarService } from '../services/snackbar.service';
import { ClientDiagnosticsService } from '../services/client-diagnostics.service';
import { ApiErrorMessage, isHttpError } from './api-error-message';

const SUPPORT_REPORT_ENDPOINT = /\/help\/tickets(?:[/?]|$)/;

/**
 * Server failures, except a failure of the problem report itself. Offline (status 0) only says so:
 * a report could not be sent either.
 */
export function offersProblemReport(error: unknown, url?: string | null): boolean {
  if (!isHttpError(error)) return false;
  const target = url ?? error.url ?? '';
  return error.status >= 500 && !SUPPORT_REPORT_ENDPOINT.test(target);
}

/**
 * Shows the error toast of a failed call. The API interceptor and the pages that handle their own
 * failures (HANDLED_ERRORS) use the same toast, so a failure is shown once and server failures
 * always offer "Report problem" with the failed call already described.
 */
@Injectable({ providedIn: 'root' })
export class ApiErrorToastService {
  private readonly snack = inject(SnackbarService);
  private readonly diagnostics = inject(ClientDiagnosticsService);
  private readonly injector = inject(Injector);

  show(
    message: ApiErrorMessage,
    error: unknown,
    options: { url?: string | null; duration?: number } = {},
  ): void {
    if (offersProblemReport(error, options.url)) {
      this.snack.errorWithAction(
        message.key,
        'Report problem',
        () => this.reportProblem(),
        8000,
        message.params,
      );
    } else {
      this.snack.error(message.key, options.duration ?? 3000, message.params);
    }
  }

  reportProblem(): void {
    const failure = this.diagnostics.lastFailedRequest();
    // Lazy: the report dialog stack is loaded only when the user asks for it.
    void import('../services/support-report.service').then(({ SupportReportService }) => {
      const reports = this.injector.get(SupportReportService);
      const prefill = reports.draft().description
        ? {}
        : {
            typeCode: 'bug',
            priorityCode: 'high',
            description: failure
              ? `${failure.method} ${failure.url} → ${failure.status}${
                  failure.requestId ? ` (correlation ${failure.requestId})` : ''
                }\n\n`
              : '',
          };
      void reports.openReportDialog(prefill);
    });
  }
}
