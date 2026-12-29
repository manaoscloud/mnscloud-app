import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { apiInterceptor } from './api.interceptor';
import { AuthService } from '../../services/auth.service';
import { SnackbarService } from '../../services/snackbar.service';
import { ClientDiagnosticsService } from '../../services/client-diagnostics.service';
import { handledErrorsContext, silentErrorsContext } from './silent-errors';

describe('apiInterceptor', () => {
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;
  let snack: jasmine.SpyObj<SnackbarService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['isLoggedIn', 'expireSession']);
    auth.sessionBootstrapToken = jasmine.createSpy('sessionBootstrapToken').and.returnValue(null);
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['error', 'errorWithAction']);
    auth.isLoggedIn.and.returnValue(true);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: SnackbarService, useValue: snack },
      ],
    });

    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses browser credentials for same-origin API calls without Authorization', async () => {
    const promise = httpClient.get('/api/v1/user/me').toPromise();
    const req = http.expectOne('/api/v1/user/me');

    expect(req.request.withCredentials).toBeTrue();
    expect(req.request.headers.has('Authorization')).toBeFalse();

    req.flush({ status: 'success' });
    await promise;
  });

  it('expires the app session when the API returns 401', async () => {
    const promise = httpClient.get('/api/v1/user/me').toPromise();
    const req = http.expectOne('/api/v1/user/me');
    req.flush({ error: 'Invalid or expired token.' }, { status: 401, statusText: 'Unauthorized' });

    await expectAsync(promise).toBeRejected();
    expect(auth.expireSession).toHaveBeenCalled();
    expect(snack.error).toHaveBeenCalledWith('Your session has expired. Please sign in again.');
  });

  it('keeps background reads quiet but still expires the session', async () => {
    const failing = httpClient
      .get('/api/v1/help/tickets/unread-count', { context: silentErrorsContext() })
      .toPromise();
    http
      .expectOne('/api/v1/help/tickets/unread-count')
      .flush({ error: 'Down' }, { status: 503, statusText: 'Service Unavailable' });
    await expectAsync(failing).toBeRejected();
    expect(snack.error).not.toHaveBeenCalled();
    expect(snack.errorWithAction).not.toHaveBeenCalled();

    const expired = httpClient
      .get('/api/v1/help/tickets/unread-count', { context: silentErrorsContext() })
      .toPromise();
    http
      .expectOne('/api/v1/help/tickets/unread-count')
      .flush({ error: 'Invalid or expired token.' }, { status: 401, statusText: 'Unauthorized' });
    await expectAsync(expired).toBeRejected();
    expect(auth.expireSession).toHaveBeenCalled();
  });

  it('does not toast the runtime install token replacement confirmation', async () => {
    const promise = httpClient
      .post('/api/v1/system/voip/pabx/servers/x/install-command', {})
      .toPromise();
    const req = http.expectOne('/api/v1/system/voip/pabx/servers/x/install-command');
    req.flush(
      { error: 'Confirm', code: 'RUNTIME_TOKEN_REPLACE_CONFIRMATION_REQUIRED', data: {} },
      { status: 409, statusText: 'Conflict' },
    );

    await expectAsync(promise).toBeRejected();
    expect(snack.error).not.toHaveBeenCalled();
  });

  it('translates billing codes and names the missing module', async () => {
    const promise = httpClient.post('/api/v1/billing/subscriptions', {}).toPromise();
    const req = http.expectOne('/api/v1/billing/subscriptions');
    req.flush(
      {
        error: 'Package requires an entitlement that is not contracted or included',
        code: 'BILLING_PACKAGE_REQUIREMENT_MISSING',
        requiredEntitlement: 'module.hosting.*',
        requiredModule: 'hosting',
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await expectAsync(promise).toBeRejected();
    expect(snack.error).toHaveBeenCalledWith(
      'This package includes a resource that requires the {{module}} module. Subscribe to {{module}} first or choose a package that includes it.',
      3000,
      { module: 'i18n:commercial.module.hosting' },
    );
  });

  it('translates Cyber Security risk errors by code instead of showing the raw API message', async () => {
    const promise = httpClient
      .post('/api/v1/cyber-security/vulnerability-findings/risk-acceptance', {})
      .toPromise();
    const req = http.expectOne('/api/v1/cyber-security/vulnerability-findings/risk-acceptance');
    req.flush(
      {
        error: 'Between 1 and 500 findings are required',
        code: 'CYBER_RISK_FINDINGS_INVALID',
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await expectAsync(promise).toBeRejected();
    expect(snack.error).toHaveBeenCalledWith(
      'cyberSecurity.error.riskFindingsInvalid',
      3000,
      undefined,
    );
  });

  it('translates billing codes without parameters', async () => {
    const promise = httpClient.post('/api/v1/billing/subscriptions', {}).toPromise();
    const req = http.expectOne('/api/v1/billing/subscriptions');
    req.flush(
      {
        error: 'Offer is already subscribed for this tenant',
        code: 'BILLING_OFFER_ALREADY_SUBSCRIBED',
      },
      { status: 409, statusText: 'Conflict' },
    );

    await expectAsync(promise).toBeRejected();
    expect(snack.error).toHaveBeenCalledWith(
      'You already subscribe to this offer.',
      3000,
      undefined,
    );
  });

  it('still toasts other conflicts', async () => {
    const promise = httpClient.post('/api/v1/example', {}).toPromise();
    const req = http.expectOne('/api/v1/example');
    req.flush({ error: 'Duplicate record.' }, { status: 409, statusText: 'Conflict' });

    await expectAsync(promise).toBeRejected();
    expect(snack.error).toHaveBeenCalled();
  });

  it('records failed calls with their correlation id for problem reports', async () => {
    const promise = httpClient.get('/api/v1/registry/customers?token=abc&page=2').toPromise();
    const req = http.expectOne('/api/v1/registry/customers?token=abc&page=2');
    req.flush(
      { error: 'Invalid filter.' },
      { status: 400, statusText: 'Bad Request', headers: { 'X-Correlation-ID': 'corr-12345678' } },
    );

    await expectAsync(promise).toBeRejected();
    const failure = TestBed.inject(ClientDiagnosticsService).lastFailedRequest();
    expect(failure?.status).toBe(400);
    expect(failure?.requestId).toBe('corr-12345678');
    expect(failure?.url).toBe('/api/v1/registry/customers?token=[redacted]&page=2');
    expect(snack.error).toHaveBeenCalled();
    expect(snack.errorWithAction).not.toHaveBeenCalled();
  });

  it('records the server reason of a JSON error body, handled or not', async () => {
    const body = {
      code: 'VALIDATION_FAILED',
      error: 'bad host '.repeat(60),
      fields: ['NwdName', { field: 'NwdHost' }, 7],
      password: 'hunter2',
    };
    const diagnostics = TestBed.inject(ClientDiagnosticsService);

    const plain = httpClient
      .put('/api/v1/network/devices/D1', { NwdName: 'secret-body' })
      .toPromise();
    http
      .expectOne('/api/v1/network/devices/D1')
      .flush(body, { status: 400, statusText: 'Bad Request' });
    await expectAsync(plain).toBeRejected();
    let failure = diagnostics.lastFailedRequest();
    expect(failure?.code).toBe('VALIDATION_FAILED');
    expect(failure?.error?.length).toBe(300);
    expect(failure?.fields).toEqual(['NwdName', 'NwdHost']);

    const handled = httpClient
      .put('/api/v1/network/devices/D2', {}, { context: handledErrorsContext() })
      .toPromise();
    http
      .expectOne('/api/v1/network/devices/D2')
      .flush(body, { status: 400, statusText: 'Bad Request' });
    await expectAsync(handled).toBeRejected();
    failure = diagnostics.lastFailedRequest();
    expect(failure?.code).toBe('VALIDATION_FAILED');
    expect(failure?.fields).toEqual(['NwdName', 'NwdHost']);
    expect(JSON.stringify(diagnostics.snapshot())).not.toContain('hunter2');
    expect(JSON.stringify(diagnostics.snapshot())).not.toContain('secret-body');
  });

  it('offers Report problem on server errors', async () => {
    const promise = httpClient.post('/api/v1/example', {}).toPromise();
    const req = http.expectOne('/api/v1/example');
    req.flush({ error: 'Boom.' }, { status: 500, statusText: 'Server Error' });

    await expectAsync(promise).toBeRejected();
    expect(snack.errorWithAction).toHaveBeenCalledWith(
      'Boom.',
      'Report problem',
      jasmine.any(Function),
      8000,
      undefined,
    );
    expect(snack.error).not.toHaveBeenCalled();
  });

  it('does not offer Report problem when sending the report itself fails', async () => {
    const promise = httpClient.post('/api/v1/help/tickets', {}).toPromise();
    const req = http.expectOne('/api/v1/help/tickets');
    req.flush({ error: 'Boom.' }, { status: 502, statusText: 'Bad Gateway' });

    await expectAsync(promise).toBeRejected();
    expect(snack.errorWithAction).not.toHaveBeenCalled();
    expect(snack.error).toHaveBeenCalled();
  });

  it('adds CSRF header to mutating same-origin requests when the csrf cookie exists', async () => {
    document.cookie = 'mnscloud_csrf=csrf-token; path=/';

    const promise = httpClient.post('/api/v1/settings/themes', {}).toPromise();
    const req = http.expectOne('/api/v1/settings/themes');

    expect(req.request.withCredentials).toBeTrue();
    expect(req.request.headers.get('X-CSRF-Token')).toBe('csrf-token');

    req.flush({ status: 'success' });
    await promise;
    document.cookie = 'mnscloud_csrf=; path=/; max-age=0';
  });

  it('uses the in-memory bootstrap bearer while the sign-in session is being verified', async () => {
    auth.sessionBootstrapToken.and.returnValue('fresh-jwt');

    const promise = httpClient.get('/api/v1/user/profile').toPromise();
    const req = http.expectOne('/api/v1/user/profile');

    expect(req.request.withCredentials).toBeTrue();
    expect(req.request.headers.get('Authorization')).toBe('Bearer fresh-jwt');

    req.flush({ status: 'success' });
    await promise;
  });
});
