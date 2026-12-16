import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ElementRef, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { EMPTY, Subject, of } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';
import {
  PortalRequestDecisionDialogComponent,
  PortalRequestRow,
  PortalRequestsDialogComponent,
  buildPortalRequestDecisionPayload,
  formatPortalRequestAddress,
  formatPortalRequestContact,
  formatSubscriptionCurrentAddress,
  normalizePortalRequestRow,
  portalRequestStatusChipClass,
} from './portal-requests-dialog';
import { IspSubscriptionsPage } from './subscriptions';

const TEST_ENV_UUID = '11111111-1111-4111-8111-111111111111';

function drainBackgroundRequests(http: HttpTestingController): void {
  for (const req of http.match(
    (r) =>
      r.url.includes('/help/videos') ||
      r.url.includes('/settings/parameters/resolve/') ||
      r.url.includes('/registry/customers') ||
      r.url.includes('/isp/plans') ||
      r.url.includes('/isp/subscriptions?'),
  )) {
    req.flush({ data: { items: [] } });
  }
}

const flushMicrotasks = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('ISP portal requests dialog helpers', () => {
  const translate = (key: string) => {
    if (key === 'isp.portalRequests.phoneLabel') return 'Telefone';
    if (key === 'isp.portalRequests.emailLabel') return 'E-mail';
    return key;
  };

  it('formats requested address payloads with and without complement and 8-digit zip', () => {
    expect(
      formatPortalRequestAddress({
        street: 'Rua das Flores',
        number: '120',
        complement: 'Bloco B',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        zip: '01001000',
      }),
    ).toBe('Rua das Flores, 120 (Bloco B) · Centro · São Paulo/SP · 01001-000');

    expect(
      formatPortalRequestAddress({
        street: 'Av. Brasil',
        number: '500',
        district: 'Jardins',
        city: 'Curitiba',
        state: 'PR',
        zip: '80010-000',
      }),
    ).toBe('Av. Brasil, 500 · Jardins · Curitiba/PR · 80010-000');

    expect(formatPortalRequestAddress({})).toBe('—');
  });

  it('formats current subscription address from IsbAddress* fields', () => {
    expect(
      formatSubscriptionCurrentAddress({
        IsbAddressStreet: 'Rua Antiga',
        IsbAddressNumber: '10',
        IsbAddressDistrict: 'Vila Nova',
        IsbAddressCity: 'Campinas',
        IsbAddressState: 'SP',
        IsbAddressZip: '13010000',
      }),
    ).toBe('Rua Antiga, 10 · Vila Nova · Campinas/SP · 13010-000');
  });

  it('formats contact payloads for phone, email, or both', () => {
    expect(formatPortalRequestContact({ phone: '11999990000' }, translate)).toBe(
      'Telefone: 11999990000',
    );
    expect(formatPortalRequestContact({ email: 'ana@example.com' }, translate)).toBe(
      'E-mail: ana@example.com',
    );
    expect(
      formatPortalRequestContact({ phone: '11999990000', email: 'ana@example.com' }, translate),
    ).toBe('Telefone: 11999990000 · E-mail: ana@example.com');
    expect(formatPortalRequestContact({}, translate)).toBe('—');
  });

  it('normalizes both camelCase and DB-style request rows including JSON string payloads', () => {
    const addressRow = normalizePortalRequestRow(
      {
        IsrUUID: 'req-1',
        IspSubscriptionIsbUUID: 'sub-1',
        IsbID: 'SUB-100',
        CustomerName: 'Maria Silva',
        IsrKind: 'address',
        IsrStatus: 'pending',
        PprCode: 'PRT-2026-001',
        IsrPayload: JSON.stringify({
          street: 'Rua Nova',
          number: '42',
          district: 'Centro',
          city: 'Belo Horizonte',
          state: 'MG',
          zip: '30110000',
        }),
        IsrDateCreated: '2026-12-15T10:00:00Z',
      },
      translate,
    );

    expect(addressRow.requestUUID).toBe('req-1');
    expect(addressRow.subscriptionUUID).toBe('sub-1');
    expect(addressRow.subscriptionID).toBe('SUB-100');
    expect(addressRow.customerName).toBe('Maria Silva');
    expect(addressRow.kind).toBe('address');
    expect(addressRow.status).toBe('pending');
    expect(addressRow.protocolCode).toBe('PRT-2026-001');
    expect(addressRow.requestedSummary).toBe('Rua Nova, 42 · Centro · Belo Horizonte/MG · 30110-000');

    const contactRow = normalizePortalRequestRow(
      {
        requestUUID: 'req-2',
        subscriptionUUID: 'sub-2',
        subscriptionID: 'SUB-200',
        customerName: 'João Souza',
        kind: 'contact',
        status: 'rejected',
        protocolCode: 'PRT-2026-002',
        requested: { email: 'joao@example.com' },
        decisionNote: 'E-mail inválido',
        dateCreated: '2026-12-15T11:00:00Z',
      },
      translate,
    );

    expect(contactRow.kind).toBe('contact');
    expect(contactRow.status).toBe('rejected');
    expect(contactRow.requestedSummary).toBe('E-mail: joao@example.com');
    expect(contactRow.decisionNote).toBe('E-mail inválido');
  });

  it('maps request statuses to chip classes', () => {
    expect(portalRequestStatusChipClass('pending')).toBe('chip-warning');
    expect(portalRequestStatusChipClass('approved')).toBe('chip-success');
    expect(portalRequestStatusChipClass('rejected')).toBe('chip-failed');
    expect(portalRequestStatusChipClass('other')).toBe('chip-skipped');
  });

  it('builds decision payloads omitting blank notes and trimming non-empty notes', () => {
    expect(buildPortalRequestDecisionPayload('approve', '')).toEqual({ decision: 'approve' });
    expect(buildPortalRequestDecisionPayload('reject', '   ')).toEqual({ decision: 'reject' });
    expect(buildPortalRequestDecisionPayload('reject', '  Endereço fora de cobertura  ')).toEqual({
      decision: 'reject',
      note: 'Endereço fora de cobertura',
    });
  });
});

describe('PortalRequestsDialogComponent', () => {
  let http: HttpTestingController;
  let openSpy: jasmine.Spy;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<PortalRequestsDialogComponent>>;

  function setup(permissions: string[] = ['tenant.isp.subscriptions.read', 'tenant.isp.subscriptions.write']) {
    dialogRefSpy = jasmine.createSpyObj<MatDialogRef<PortalRequestsDialogComponent>>('MatDialogRef', [
      'close',
    ]);

    TestBed.configureTestingModule({
      imports: [
        PortalRequestsDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            user: signal({
              uuid: 'user-1',
              EnvironmentUUID: TEST_ENV_UUID,
              permissions,
            }),
            sessionGeneration: signal(1),
            isLoggedIn: () => true,
          },
        },
        {
          provide: SnackbarService,
          useValue: {
            success: jasmine.createSpy('success'),
            error: jasmine.createSpy('error'),
            warning: jasmine.createSpy('warning'),
          },
        },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        {
          provide: MAT_DIALOG_DATA,
          useFactory: () => ({ api: TestBed.inject(ApiService) }),
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PortalRequestsDialogComponent);
    openSpy = spyOn(fixture.debugElement.injector.get(MatDialog), 'open');
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    drainBackgroundRequests(http);
    http.verify();
  });

  it('loads pending requests on init and updates rows', async () => {
    const fixture = setup();
    const req = http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending'));
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        items: [
          {
            requestUUID: 'req-1',
            subscriptionUUID: 'sub-1',
            subscriptionID: 'SUB-100',
            customerName: 'Maria Silva',
            kind: 'address',
            status: 'pending',
            protocolCode: 'PRT-2026-001',
            requested: {
              street: 'Rua Nova',
              number: '42',
              district: 'Centro',
              city: 'Belo Horizonte',
              state: 'MG',
              zip: '30110000',
            },
            dateCreated: '2026-12-15T10:00:00Z',
          },
        ],
      },
    });
    await flushMicrotasks();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.loading()).toBeFalse();
    expect(component.pendingCount()).toBe(1);
    expect(component.rows().length).toBe(1);
    expect(component.rows()[0].protocolCode).toBe('PRT-2026-001');
  });

  it('filters by status and omits status param when All is selected', async () => {
    const fixture = setup();
    http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending')).flush({
      data: { items: [] },
    });
    await flushMicrotasks();

    const component = fixture.componentInstance;
    component.onStatusChange('approved');
    const approvedReq = http.expectOne(resolveApiUrl('isp/subscription-requests?status=approved'));
    expect(approvedReq.request.method).toBe('GET');
    approvedReq.flush({ data: { items: [] } });
    await flushMicrotasks();

    component.onStatusChange('');
    const allReq = http.expectOne(resolveApiUrl('isp/subscription-requests'));
    expect(allReq.request.method).toBe('GET');
    allReq.flush({ data: { items: [] } });
    await flushMicrotasks();
  });

  it('opens decision dialog for pending rows and reloads when a decision is saved', async () => {
    const fixture = setup();
    const pendingRow = {
      requestUUID: 'req-1',
      subscriptionUUID: 'sub-1',
      subscriptionID: 'SUB-100',
      customerName: 'Maria Silva',
      kind: 'address',
      status: 'pending',
      protocolCode: 'PRT-2026-001',
      requested: { street: 'Rua Nova', number: '42' },
    };
    http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending')).flush({
      data: { items: [pendingRow] },
    });
    await flushMicrotasks();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const approveAction = component.requestsTable.rowActions?.find((a) => a.key === 'approve');
    const rejectAction = component.requestsTable.rowActions?.find((a) => a.key === 'reject');
    expect(approveAction?.visible?.(component.rows()[0])).toBeTrue();
    expect(approveAction?.visible?.({ ...component.rows()[0], status: 'approved' })).toBeFalse();
    expect(rejectAction?.visible?.({ ...component.rows()[0], status: 'rejected' })).toBeFalse();

    const closed$ = new Subject<boolean>();
    openSpy.and.returnValue({
      afterClosed: () => closed$.asObservable(),
      keydownEvents: () => EMPTY,
    } as unknown as MatDialogRef<unknown>);

    approveAction?.run?.(component.rows()[0]);
    expect(openSpy).toHaveBeenCalledWith(
      PortalRequestDecisionDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({
          request: component.rows()[0],
          decision: 'approve',
        }),
      }),
    );

    closed$.next(true);
    closed$.complete();
    expect(component.changed()).toBeTrue();

    const reloadReq = http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending'));
    reloadReq.flush({ data: { items: [] } });
    await flushMicrotasks();
  });

  it('hides approve and reject actions when user lacks write permission', async () => {
    const fixture = setup(['tenant.isp.subscriptions.read']);
    http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending')).flush({
      data: {
        items: [
          {
            requestUUID: 'req-1',
            subscriptionUUID: 'sub-1',
            subscriptionID: 'SUB-100',
            customerName: 'Maria Silva',
            kind: 'address',
            status: 'pending',
            protocolCode: 'PRT-2026-001',
            requested: { street: 'Rua Nova', number: '42' },
          },
        ],
      },
    });
    await flushMicrotasks();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const approveAction = component.requestsTable.rowActions?.find((a) => a.key === 'approve');
    const rejectAction = component.requestsTable.rowActions?.find((a) => a.key === 'reject');
    expect(approveAction?.visible?.(component.rows()[0])).toBeFalse();
    expect(rejectAction?.visible?.(component.rows()[0])).toBeFalse();
  });
});

describe('PortalRequestDecisionDialogComponent', () => {
  let http: HttpTestingController;
  let snackSpy: jasmine.SpyObj<SnackbarService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<PortalRequestDecisionDialogComponent>>;

  const addressRequest: PortalRequestRow = {
    requestUUID: 'req-addr-1',
    subscriptionUUID: 'sub-addr-1',
    subscriptionID: 'SUB-101',
    customerName: 'Maria Silva',
    kind: 'address',
    status: 'pending',
    protocolCode: 'PRT-2026-010',
    requested: {
      street: 'Rua Nova',
      number: '42',
      district: 'Centro',
      city: 'Belo Horizonte',
      state: 'MG',
      zip: '30110000',
    },
    requestedSummary: 'Rua Nova, 42 · Centro · Belo Horizonte/MG · 30110-000',
    decisionNote: '',
    dateCreated: '2026-12-15T10:00:00Z',
    dateDecided: '',
  };

  const contactRequest: PortalRequestRow = {
    requestUUID: 'req-cnt-1',
    subscriptionUUID: 'sub-cnt-1',
    subscriptionID: 'SUB-102',
    customerName: 'João Souza',
    kind: 'contact',
    status: 'pending',
    protocolCode: 'PRT-2026-011',
    requested: { phone: '11988887777', email: 'joao@example.com' },
    requestedSummary: '11988887777 · joao@example.com',
    decisionNote: '',
    dateCreated: '2026-12-15T11:00:00Z',
    dateDecided: '',
  };

  function setup(request: PortalRequestRow, decision: 'approve' | 'reject') {
    snackSpy = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);
    dialogRefSpy = jasmine.createSpyObj<MatDialogRef<PortalRequestDecisionDialogComponent>>(
      'MatDialogRef',
      ['close'],
    );

    TestBed.configureTestingModule({
      imports: [
        PortalRequestDecisionDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            user: signal({
              uuid: 'user-1',
              EnvironmentUUID: TEST_ENV_UUID,
              permissions: ['tenant.isp.subscriptions.read', 'tenant.isp.subscriptions.write'],
            }),
            sessionGeneration: signal(1),
            isLoggedIn: () => true,
          },
        },
        { provide: SnackbarService, useValue: snackSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        {
          provide: MAT_DIALOG_DATA,
          useFactory: () => ({
            api: TestBed.inject(ApiService),
            request,
            decision,
          }),
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PortalRequestDecisionDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    drainBackgroundRequests(http);
    http.verify();
  });

  it('loads current subscription address for address approval and submits approve decision', async () => {
    const fixture = setup(addressRequest, 'approve');
    expect(fixture.componentInstance.loadingCurrentAddress()).toBeTrue();

    const subReq = http.expectOne(resolveApiUrl('isp/subscriptions/sub-addr-1'));
    expect(subReq.request.method).toBe('GET');
    subReq.flush({
      data: {
        item: {
          IsbAddressStreet: 'Rua Antiga',
          IsbAddressNumber: '10',
          IsbAddressDistrict: 'Savassi',
          IsbAddressCity: 'Belo Horizonte',
          IsbAddressState: 'MG',
          IsbAddressZip: '30130000',
        },
      },
    });
    await flushMicrotasks();
    fixture.detectChanges();

    expect(fixture.componentInstance.loadingCurrentAddress()).toBeFalse();
    expect(fixture.componentInstance.currentAddress()).toBe(
      'Rua Antiga, 10 · Savassi · Belo Horizonte/MG · 30130-000',
    );
    const values = Array.from(
      fixture.nativeElement.querySelectorAll('.address-box-value') as NodeListOf<HTMLElement>,
    ).map((el) => el.textContent?.trim());
    expect(values).toEqual([
      'Rua Antiga, 10 · Savassi · Belo Horizonte/MG · 30130-000',
      'Rua Nova, 42 · Centro · Belo Horizonte/MG · 30110-000',
    ]);

    const confirmPromise = fixture.componentInstance.confirm();
    await flushMicrotasks();
    const decisionReq = http.expectOne(
      resolveApiUrl('isp/subscription-requests/req-addr-1/decision'),
    );
    expect(decisionReq.request.method).toBe('POST');
    expect(decisionReq.request.body).toEqual({ decision: 'approve' });
    decisionReq.flush({ status: 'success' });
    await confirmPromise;

    expect(snackSpy.success).toHaveBeenCalled();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(true);
  });

  it('approves contact requests without loading current address', async () => {
    const fixture = setup(contactRequest, 'approve');
    expect(fixture.componentInstance.loadingCurrentAddress()).toBeFalse();
    http.expectNone(resolveApiUrl('isp/subscriptions/sub-cnt-1'));

    const confirmPromise = fixture.componentInstance.confirm();
    await flushMicrotasks();
    const decisionReq = http.expectOne(
      resolveApiUrl('isp/subscription-requests/req-cnt-1/decision'),
    );
    expect(decisionReq.request.method).toBe('POST');
    expect(decisionReq.request.body).toEqual({ decision: 'approve' });
    decisionReq.flush({ status: 'success' });
    await confirmPromise;

    expect(dialogRefSpy.close).toHaveBeenCalledWith(true);
  });

  it('submits reject decision with trimmed optional note', async () => {
    const fixture = setup(addressRequest, 'reject');
    http.expectNone(resolveApiUrl('isp/subscriptions/sub-addr-1'));

    fixture.componentInstance.note.set('  Endereço fora da área de cobertura  ');
    const confirmPromise = fixture.componentInstance.confirm();
    await flushMicrotasks();
    const decisionReq = http.expectOne(
      resolveApiUrl('isp/subscription-requests/req-addr-1/decision'),
    );
    expect(decisionReq.request.method).toBe('POST');
    expect(decisionReq.request.body).toEqual({
      decision: 'reject',
      note: 'Endereço fora da área de cobertura',
    });
    decisionReq.flush({ status: 'success' });
    await confirmPromise;

    expect(snackSpy.success).toHaveBeenCalled();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(true);
  });
});

describe('IspSubscriptionsPage portal requests toolbar action and badge', () => {
  let http: HttpTestingController;
  let dialogSpy: jasmine.SpyObj<MatDialog>;

  function createPage(permissions: string[]) {
    dialogSpy = jasmine.createSpyObj<MatDialog>('MatDialog', ['open', 'closeAll']);

    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: signal({
              uuid: 'user-1',
              EnvironmentUUID: TEST_ENV_UUID,
              permissions,
            }),
            sessionGeneration: signal(1),
            isLoggedIn: () => true,
          },
        },
        {
          provide: SnackbarService,
          useValue: {
            success: jasmine.createSpy('success'),
            error: jasmine.createSpy('error'),
            warning: jasmine.createSpy('warning'),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    return TestBed.runInInjectionContext(() => new IspSubscriptionsPage());
  }

  afterEach(() => {
    drainBackgroundRequests(http);
    http.verify();
  });

  it('hides the portal requests toolbar action when user lacks read permission', () => {
    const page = createPage([]);
    expect(page.filterActions().some((action) => action.key === 'portal-requests')).toBeFalse();
    http.expectNone(resolveApiUrl('isp/subscription-requests?status=pending'));
  });

  it('shows the portal requests toolbar action with pending badge when read-permitted and opens dialog with write gate', async () => {
    const page = createPage(['tenant.isp.subscriptions.read', 'tenant.isp.subscriptions.write']);
    const action = page.filterActions().find((item) => item.key === 'portal-requests');
    expect(action).toBeDefined();

    const countReq = http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending'));
    expect(countReq.request.method).toBe('GET');
    countReq.flush({ data: { total: 3, items: [] } });
    await flushMicrotasks();

    expect(action?.badge?.()).toBe(3);

    dialogSpy.open.and.returnValue({
      afterClosed: () => of(true),
      keydownEvents: () => EMPTY,
    } as unknown as MatDialogRef<unknown>);

    spyOn(page, 'refreshList');
    page.handleFilterAction(action!);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      PortalRequestsDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ canDecide: true }),
      }),
    );
    await flushMicrotasks();

    const refreshCountReq = http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending'));
    refreshCountReq.flush({ data: { total: 2, items: [] } });
    await flushMicrotasks();

    expect(action?.badge?.()).toBe(2);
    expect(page.refreshList).toHaveBeenCalled();
  });

  it('opens the portal requests dialog read-only when user has read without write permission', async () => {
    const page = createPage(['tenant.isp.subscriptions.read']);
    const action = page.filterActions().find((item) => item.key === 'portal-requests');
    expect(action).toBeDefined();

    http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending')).flush({
      data: { total: 1, items: [] },
    });
    await flushMicrotasks();

    dialogSpy.open.and.returnValue({
      afterClosed: () => of(false),
      keydownEvents: () => EMPTY,
    } as unknown as MatDialogRef<unknown>);

    page.handleFilterAction(action!);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      PortalRequestsDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ canDecide: false }),
      }),
    );
    await flushMicrotasks();

    http.expectOne(resolveApiUrl('isp/subscription-requests?status=pending')).flush({
      data: { total: 1, items: [] },
    });
    await flushMicrotasks();
  });
});
