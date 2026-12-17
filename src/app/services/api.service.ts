import { Injectable, Injector, inject, runInInjectionContext } from '@angular/core';
import { HttpClient, HttpContext, HttpEventType, HttpHeaders } from '@angular/common/http';
import { firstValueFrom, map, Observable, startWith } from 'rxjs';
import { AuthService } from './auth.service';
import { SnackbarService } from './snackbar.service';
import { createInitialFileUploadProgress } from '../shared/upload/file-upload-progress';
import type { FileUploadProgress } from '../shared/upload/file-upload-progress';
import { resolveApiUrl } from '../shared/runtime/app-runtime-config';
import { handledErrorsContext, silentErrorsContext } from '../core/interceptors/silent-errors';
import { RouteScopeService } from '../core/scope/route-scope';
import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../core/environment/environment-context';
export type { FileUploadProgress, FileUploadPhase } from '../shared/upload/file-upload-progress';

const FINANCIAL_ACCOUNT_SCOPED_ENDPOINT =
  /^financial\/(gateway-accounts|payables|payment-charges|receivables|settlements)([/?]|$)/;

/**
 * `silent`: failures are thrown without an error toast (optional background calls).
 * `handledErrors`: the caller shows the failure itself (one toast); 401 stays global.
 */
export interface MutationOptions {
  idempotencyKey?: string;
  silent?: boolean;
  handledErrors?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly snack = inject(SnackbarService);
  private readonly injector = inject(Injector);

  private registryScope?: Readonly<{ uuid: string; environment: string | null; session: number }>;
  private hrScope?: Readonly<{ uuid: string; environment: string | null; session: number }>;

  /** Isolated client for one opened Registry workspace, never shared mutable application state. */
  withRegistryWorkspace(uuid: string): ApiService {
    const normalized = normalizeEnvironmentUUID(uuid);
    if (!normalized) throw new Error('Invalid Registry workspace.');
    const client = runInInjectionContext(this.injector, () => new ApiService());
    client.registryScope = {
      uuid: normalized,
      environment: this.currentEnvironmentUUID(),
      session: this.auth.sessionGeneration(),
    };
    return client;
  }

  get registryWorkspaceUUID(): string | null {
    return this.registryScope?.uuid ?? null;
  }

  private ispScope?: Readonly<{ uuid: string; environment: string | null; session: number }>;

  withIspAccount(uuid: string, workspaceUUID?: string | null): ApiService {
    const normalized = normalizeEnvironmentUUID(uuid);
    if (!normalized) throw new Error('Invalid ISP account.');
    const client = workspaceUUID
      ? this.withRegistryWorkspace(workspaceUUID)
      : runInInjectionContext(this.injector, () => new ApiService());
    client.ispScope = {
      uuid: normalized,
      environment: this.currentEnvironmentUUID(),
      session: this.auth.sessionGeneration(),
    };
    return client;
  }

  get ispAccountUUID(): string | null {
    return this.ispScope?.uuid ?? null;
  }

  static isIspFinancialEndpoint(endpoint: string): boolean {
    return FINANCIAL_ACCOUNT_SCOPED_ENDPOINT.test(endpoint.replace(/^\//, ''));
  }

  static isIspAccountEndpoint(endpoint: string): boolean {
    const path = endpoint.replace(/^\//, '');
    return (
      (/^isp\//.test(path) && !/^isp\/accounts([/?]|$)/.test(path)) ||
      /^registry\/customers([/?]|$)/.test(path) ||
      /^network\/(sites|devices)\/[^/]+\/isp-link([?]|$)/.test(path) ||
      FINANCIAL_ACCOUNT_SCOPED_ENDPOINT.test(path)
    );
  }

  private commerceScope?: Readonly<{ uuid: string; environment: string | null; session: number }>;

  /**
   * Isolated client for one opened commerce account (Sales, shop resources, POS). Its Registry
   * workspace, when known, scopes the canonical Registry lookups of the shop's companies.
   */
  withCommerceAccount(uuid: string, workspaceUUID?: string | null): ApiService {
    const normalized = normalizeEnvironmentUUID(uuid);
    if (!normalized) throw new Error('Invalid commerce account.');
    const client = workspaceUUID
      ? this.withRegistryWorkspace(workspaceUUID)
      : runInInjectionContext(this.injector, () => new ApiService());
    client.commerceScope = {
      uuid: normalized,
      environment: this.currentEnvironmentUUID(),
      session: this.auth.sessionGeneration(),
    };
    return client;
  }

  /**
   * Isolated client for one opened HR account (X-Hr-Account-UUID on HR routes). Its Registry
   * workspace, when known, scopes the canonical Registry quick-create of employees and companies.
   */
  withHrAccount(uuid: string, workspaceUUID?: string | null): ApiService {
    const normalized = normalizeEnvironmentUUID(uuid);
    if (!normalized) throw new Error('Invalid HR account.');
    const client = workspaceUUID
      ? this.withRegistryWorkspace(workspaceUUID)
      : runInInjectionContext(this.injector, () => new ApiService());
    client.hrScope = {
      uuid: normalized,
      environment: this.currentEnvironmentUUID(),
      session: this.auth.sessionGeneration(),
    };
    return client;
  }

  get commerceAccountUUID(): string | null {
    return this.commerceScope?.uuid ?? null;
  }

  /**
   * Sales resources (account administration excluded), their Registry buyers and the shop's Stock,
   * Financial titles/gateways, Fiscal and Accounting. Tenant catalogs stay unscoped.
   */
  static isCommerceAccountEndpoint(endpoint: string): boolean {
    const path = endpoint.replace(/^\//, '');
    return (
      (/^sale\//.test(path) && !/^sale\/accounts([/?]|$)/.test(path)) ||
      /^registry\/customers([/?]|$)/.test(path) ||
      /^(stock|fiscal|accounting)\//.test(path) ||
      (/^pos\//.test(path) &&
        (!/^pos\/auth\//.test(path) || /^pos\/auth\/handoffs([/?]|$)/.test(path))) ||
      FINANCIAL_ACCOUNT_SCOPED_ENDPOINT.test(path)
    );
  }

  get hrAccountUUID(): string | null {
    return this.hrScope?.uuid ?? null;
  }

  static isHrAccountEndpoint(endpoint: string): boolean {
    return /^\/?hr\/(time-clock-accounts|time-clock-kiosks|time-punches|work-schedules|work-schedule-assignments|holidays|time-policies|timesheets|timesheet-closings|hour-bank|time-issues|reports|dashboard|employees|companies|department-approvers|time-requests|time-adjustments|absences|employee-documents|notices|vacation-balances|employments)([/?]|$)/.test(
      endpoint,
    );
  }

  static isRegistryWorkspaceEndpoint(endpoint: string): boolean {
    return /^\/?registry\/(companies|employees|departments|positions|cost-centers)([/?]|$)/.test(
      endpoint,
    );
  }

  private currentEnvironmentUUID(): string | null {
    const envFromStorage = readStoredEnvironmentUUID();
    const envFromUser = normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID);
    return envFromStorage ?? envFromUser;
  }

  private getHeaders(endpoint: string, isFormData = false): HttpHeaders {
    const environmentUUID = this.currentEnvironmentUUID();
    const scopedEndpoint = this.withApiScope(endpoint);

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (this.registryScope) {
      if (
        this.registryScope.environment !== environmentUUID ||
        this.registryScope.session !== this.auth.sessionGeneration()
      ) {
        throw new Error('Session changed.');
      }
      if (ApiService.isRegistryWorkspaceEndpoint(endpoint))
        headers['X-Registry-Workspace-UUID'] = this.registryScope.uuid;
    }
    if (this.hrScope) {
      if (
        this.hrScope.environment !== environmentUUID ||
        this.hrScope.session !== this.auth.sessionGeneration()
      ) {
        throw new Error('Session changed.');
      }
      if (ApiService.isHrAccountEndpoint(endpoint))
        headers['X-Hr-Account-UUID'] = this.hrScope.uuid;
    }

    if (this.ispScope) {
      if (
        this.ispScope.environment !== environmentUUID ||
        this.ispScope.session !== this.auth.sessionGeneration()
      )
        throw new Error('Session changed.');
      if (ApiService.isIspAccountEndpoint(endpoint))
        headers['X-Isp-Account-UUID'] = this.ispScope.uuid;
    }

    if (this.commerceScope) {
      if (
        this.commerceScope.environment !== environmentUUID ||
        this.commerceScope.session !== this.auth.sessionGeneration()
      ) {
        throw new Error('Session changed.');
      }
      if (ApiService.isCommerceAccountEndpoint(endpoint))
        headers['X-Commerce-Account-UUID'] = this.commerceScope.uuid;
    }

    // 🔹 Environment atual (multi-tenant)
    if (environmentUUID && this.sendsEnvironment(scopedEndpoint)) {
      headers['X-Environment-UUID'] = environmentUUID;
    }

    if (!isFormData) headers['Content-Type'] = 'application/json';

    return new HttpHeaders(headers);
  }

  private url(endpoint: string): string {
    return resolveApiUrl(this.withApiScope(endpoint));
  }

  /** Delegated Cyber Security and Logs platform pages ask their APIs for platform scope. */
  private withApiScope(endpoint: string): string {
    if (!/^\/?(system\/)?cyber-security(\/|\?|$)/.test(endpoint) &&
      !/^\/?logs(\/|\?|$)/.test(endpoint)) return endpoint;
    let scope: string | null = null;
    try {
      scope = this.injector.get(RouteScopeService).apiScope();
    } catch {
      return endpoint;
    }
    if (scope !== 'platform' || /[?&]scope=/.test(endpoint)) return endpoint;
    return `${endpoint}${endpoint.includes('?') ? '&' : '?'}scope=platform`;
  }

  /** Logs delegated platform calls are authorized by the platform scope, not a tenant header. */
  private logsPlatformEndpoint(endpoint: string): boolean {
    if (!/^\/?logs\//.test(endpoint)) return false;
    const query = endpoint.split('?')[1] ?? '';
    return new URLSearchParams(query).get('scope') === 'platform';
  }

  /**
   * Scope of the active route (app.md "Master pages and tenant data"): `/system` pages never send the
   * tenant header; the other pages always send the selected tenant. Resolved lazily (the router may
   * not exist yet while the app boots, which is a tenant-scope call without a tenant).
   */
  private platformRoute(): boolean {
    try {
      return this.injector.get(RouteScopeService).isSystemTree();
    } catch {
      return false;
    }
  }

  /** Session endpoints (sign-in, own profile, health, docs) are the same with or without a tenant. */
  private sessionEndpoint(endpoint: string): boolean {
    const normalized = endpoint.replace(/^\//, '');
    return ['auth', 'user', 'health', 'openapi.yaml', 'docs', 'help/videos'].some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
    );
  }

  private requiresEnvironment(endpoint: string): boolean {
    if (!this.auth.isLoggedIn() || this.platformRoute()) return false;
    if (this.logsPlatformEndpoint(endpoint)) return false;

    const normalized = endpoint.replace(/^\//, '');
    if (this.tenantUserEndpoint(endpoint)) return true;
    if (/^user\/operations(?:[/?]|$)/.test(normalized))
      return new URLSearchParams(normalized.split('?')[1] ?? '').get('scope') !== 'platform';
    if (this.sessionEndpoint(endpoint)) return false;
    // A master widget on a tenant page may call a platform endpoint; it gets the tenant when one is
    // selected, and Cyber Security pages load their account picker before a tenant is chosen.
    return !(
      normalized === 'system' ||
      normalized.startsWith('system/') ||
      normalized === 'cyber-security' ||
      normalized.startsWith('cyber-security/')
    );
  }

  private tenantUserEndpoint(endpoint: string): boolean {
    const path = endpoint.replace(/^\//, '').split('?')[0];
    return (
      (/^user\/access\/(members|roles|invites)(?:\/|$)/.test(path) &&
        !/^user\/access\/invites\/(accept|validate)$/.test(path)) ||
      /^user\/access\/(?:[a-f0-9]{32}|[a-f0-9-]{36})$/i.test(path) ||
      (/^user\/permissions(?:\/|$)/.test(path) &&
        !/^user\/permissions\/platform(?:\/|$)/.test(path))
    );
  }

  private sendsEnvironment(endpoint: string): boolean {
    if (this.platformRoute()) return false;
    if (this.logsPlatformEndpoint(endpoint)) return false;
    if (!this.sessionEndpoint(endpoint)) return true;
    const path = endpoint.replace(/^\//, '').split('?')[0];
    return path === 'user/me' || this.requiresEnvironment(endpoint);
  }

  private assertEnvironment(endpoint: string) {
    if (!this.requiresEnvironment(this.withApiScope(endpoint))) return;

    const environmentUUID = this.currentEnvironmentUUID();

    if (!environmentUUID) {
      const message = 'Select an environment before continuing.';
      this.snack.warning(message);
      throw new Error(message);
    }
  }

  /** `silent` is for background reads: failures are thrown without an error toast. */
  async get<T>(endpoint: string, options: { timeout?: number; silent?: boolean } = {}): Promise<T> {
    this.assertEnvironment(endpoint);
    return await firstValueFrom(
      this.http.get<T>(this.url(endpoint), {
        timeout: options.timeout,
        ...(options.silent ? { context: silentErrorsContext() } : {}),
        headers: this.getHeaders(endpoint),
        withCredentials: true,
      }),
    );
  }

  async getBlob(
    endpoint: string,
    options?: { silent?: boolean; handledErrors?: boolean },
  ): Promise<Blob> {
    this.assertEnvironment(endpoint);
    let context: HttpContext | undefined;
    if (options?.silent) context = silentErrorsContext();
    else if (options?.handledErrors) context = handledErrorsContext();
    return await firstValueFrom(
      this.http.get(this.url(endpoint), {
        headers: this.getHeaders(endpoint),
        responseType: 'blob',
        ...(context ? { context } : {}),
        withCredentials: true,
      }),
    );
  }

  /** Blob with the response headers (file name and API metadata of a generated file). */
  async getBlobResponse(endpoint: string): Promise<{ blob: Blob; headers: HttpHeaders }> {
    this.assertEnvironment(endpoint);
    const response = await firstValueFrom(
      this.http.get(this.url(endpoint), {
        headers: this.getHeaders(endpoint),
        responseType: 'blob',
        observe: 'response',
        withCredentials: true,
      }),
    );
    return { blob: response.body ?? new Blob(), headers: response.headers };
  }

  private readonly pendingMutationKeys = new Map<string, string>();

  private async mutation<T>(
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    endpoint: string,
    body?: any,
    options?: MutationOptions,
  ): Promise<T> {
    this.assertEnvironment(endpoint);
    const session = this.auth.sessionGeneration();
    const isFormData = body instanceof FormData;
    const headers = this.getHeaders(endpoint, isFormData);
    // Keep only a digest in memory. A lost response reuses the key for the same intent.
    const serialized = JSON.stringify([
      method,
      endpoint,
      headers.get('X-Environment-UUID'),
      headers.get('X-Registry-Workspace-UUID'),
      headers.get('X-Commerce-Account-UUID'),
      headers.get('X-Isp-Account-UUID'),
      headers.get('X-Hr-Account-UUID'),
      this.auth.user()?.uuid,
      session,
      isFormData ? crypto.randomUUID() : (body ?? null),
    ]);
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))),
    )
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    if (session !== this.auth.sessionGeneration()) throw new Error('Session changed.');
    const key =
      options?.idempotencyKey ?? this.pendingMutationKeys.get(digest) ?? crypto.randomUUID();
    this.pendingMutationKeys.set(digest, key);
    if (this.pendingMutationKeys.size > 100)
      this.pendingMutationKeys.delete(this.pendingMutationKeys.keys().next().value!);
    try {
      const result = await firstValueFrom(
        this.http.request<T>(method, this.url(endpoint), {
          headers: headers.set('Idempotency-Key', key),
          body,
          withCredentials: true,
          ...(options?.silent
            ? { context: silentErrorsContext() }
            : options?.handledErrors
              ? { context: handledErrorsContext() }
              : {}),
        }),
      );
      this.pendingMutationKeys.delete(digest);
      return result;
    } catch (error) {
      const status = (error as { status?: number })?.status ?? 0;
      if (status >= 400 && status < 500 && ![408, 429].includes(status))
        this.pendingMutationKeys.delete(digest);
      throw error;
    }
  }

  async post<T>(
    endpoint: string,
    body: any,
    options?: MutationOptions,
  ): Promise<T> {
    return await this.mutation<T>('POST', endpoint, body, options);
  }

  postFormWithProgress<T>(
    endpoint: string,
    body: FormData,
    options?: { handledErrors?: boolean },
  ): Observable<FileUploadProgress<T>> {
    this.assertEnvironment(endpoint);
    const startedAt = performance.now();
    let lastLoaded = 0;
    let lastMeasuredAt = startedAt;
    let currentSpeed: number | null = null;
    let latestLoaded = 0;
    let latestTotal: number | null = null;

    const initial = createInitialFileUploadProgress<T>();

    return this.http
      .post<T>(this.url(endpoint), body, {
        headers: this.getHeaders(endpoint, true),
        observe: 'events',
        reportUploadProgress: true,
        ...(options?.handledErrors ? { context: handledErrorsContext() } : {}),
        withCredentials: true,
      })
      .pipe(
        map((event): FileUploadProgress<T> => {
          if (event.type === HttpEventType.Sent) return initial;

          if (event.type === HttpEventType.UploadProgress) {
            const now = performance.now();
            const loaded = event.loaded ?? 0;
            const total = event.total ?? null;
            const elapsedSeconds = Math.max((now - lastMeasuredAt) / 1000, 0.001);
            const instantSpeed = Math.max((loaded - lastLoaded) / elapsedSeconds, 0);
            currentSpeed =
              currentSpeed === null ? instantSpeed : currentSpeed * 0.7 + instantSpeed * 0.3;

            lastLoaded = loaded;
            lastMeasuredAt = now;
            latestLoaded = loaded;
            latestTotal = total;

            const percent = total
              ? Math.min(100, Math.max(0, Math.round((loaded / total) * 100)))
              : null;
            const remainingSeconds =
              total && currentSpeed > 0
                ? Math.max(0, Math.ceil((total - loaded) / currentSpeed))
                : null;

            return {
              phase: 'uploading',
              percent,
              loadedBytes: loaded,
              totalBytes: total,
              speedBytesPerSecond: currentSpeed,
              remainingSeconds,
            };
          }

          if (event.type === HttpEventType.ResponseHeader) {
            return {
              phase: 'processing',
              percent: latestTotal ? 100 : null,
              loadedBytes: latestLoaded,
              totalBytes: latestTotal,
              speedBytesPerSecond: currentSpeed,
              remainingSeconds: null,
            };
          }

          if (event.type === HttpEventType.Response) {
            return {
              phase: 'completed',
              percent: 100,
              loadedBytes: latestTotal ?? latestLoaded,
              totalBytes: latestTotal ?? latestLoaded,
              speedBytesPerSecond: currentSpeed,
              remainingSeconds: 0,
              response: event.body as T,
            };
          }

          return {
            phase: 'processing',
            percent: latestTotal ? 100 : null,
            loadedBytes: latestLoaded,
            totalBytes: latestTotal,
            speedBytesPerSecond: currentSpeed,
            remainingSeconds: null,
          };
        }),
        startWith(initial),
      );
  }

  async put<T>(
    endpoint: string,
    body: any,
    options?: MutationOptions,
  ): Promise<T> {
    return await this.mutation<T>('PUT', endpoint, body, options);
  }

  async patch<T>(
    endpoint: string,
    body: any,
    options?: MutationOptions,
  ): Promise<T> {
    return await this.mutation<T>('PATCH', endpoint, body, options);
  }

  async delete<T>(endpoint: string, body?: any, options?: { idempotencyKey?: string }): Promise<T> {
    return await this.mutation<T>('DELETE', endpoint, body, options);
  }

  async getMe() {
    return await this.get<any>('user/me');
  }
}
