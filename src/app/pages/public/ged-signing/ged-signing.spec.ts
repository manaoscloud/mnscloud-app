import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  captureGedSigningToken,
  gedSigningToken,
  resetGedSigningTokenForTests,
} from '../../../shared/ged/signing-token';
import { redactDiagnosticText } from '../../../services/client-diagnostics.service';
import { GedSigningPage, GedSigningView } from './ged-signing';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
const TOKEN = 'T'.repeat(43);
const VIEW: GedSigningView = {
  request: 'ABC123',
  state: 'sent',
  message: null,
  dueDate: null,
  title: 'Contract',
  typeName: null,
  tenantName: 'Tenant',
  signer: {
    uuid: 'u',
    name: 'Ana',
    email: 'a@x.com',
    state: 'pending',
    viewedAt: null,
    signedAt: null,
    declinedAt: null,
    expiresAt: null,
  },
  signers: [],
  document: { sha256: 'a'.repeat(64), pageCount: 1, sizeBytes: 3 },
};

describe('GED signing token', () => {
  const original = window.location.href;
  afterEach(() => {
    window.history.replaceState(null, '', original);
    resetGedSigningTokenForTests();
  });

  it('is taken from the fragment and removed from the address bar', () => {
    window.history.replaceState(null, '', `/sign/ged#${TOKEN}`);
    captureGedSigningToken();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/sign/ged');
    expect(gedSigningToken()).toBe(TOKEN);
  });

  it('survives a malformed escape and ignores other paths', () => {
    window.history.replaceState(null, '', '/sign/ged#%E0%A4%A');
    expect(gedSigningToken()).toBe('%E0%A4%A');
    resetGedSigningTokenForTests();
    window.history.replaceState(null, '', `/other#${TOKEN}`);
    expect(gedSigningToken()).toBe('');
  });

  it('is redacted from diagnostics text', () => {
    expect(redactDiagnosticText(`at /sign/ged#${TOKEN} failed`)).not.toContain(TOKEN);
  });
});

describe('GedSigningPage', () => {
  let http: HttpTestingController;

  async function create(token = TOKEN) {
    window.history.replaceState(null, '', '/sign/ged#' + token);
    resetGedSigningTokenForTests();
    await TestBed.configureTestingModule({
      imports: [
        GedSigningPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GedSigningPage);
    await tick();
    return fixture.componentInstance;
  }

  beforeEach(() => spyOn(HTMLAnchorElement.prototype, 'click').and.stub());
  afterEach(() => {
    http.verify();
    window.history.replaceState(null, '', '/');
    resetGedSigningTokenForTests();
  });

  it('sends the token only as a header and loads the view', async () => {
    const page = await create();
    const request = http.expectOne((r) => r.url.endsWith('/public/ged/signatures/session'));
    expect(request.request.headers.get('X-GED-Signature-Token')).toBe(TOKEN);
    expect(request.request.url).not.toContain(TOKEN);
    request.flush({ data: VIEW });
    await tick();
    expect(page.token()).toBe(TOKEN);
  });

  it('shows an invalid link without calling the API when the token is empty', async () => {
    const page = await create('');
    http.expectNone((r) => r.url.includes('/session'));
    await tick();
    expect(page.loadErrorKey()).toBe('ged.public.sign.error.invalid');
  });

  it('blocks signing until the document hash exists, then sends it and handles a 409', async () => {
    const page = await create();
    http.expectOne((r) => r.url.endsWith('/session')).flush({ data: VIEW });
    await tick();
    page.agreed.set(true);

    await page.act('sign', VIEW);
    http.expectNone((r) => r.url.endsWith('/session/action'));

    const opening = page.openDocument(VIEW);
    http
      .expectOne((r) => r.url.endsWith('/session/document'))
      .flush(new Blob(['abc']), { status: 200, statusText: 'OK' });
    await opening;
    const sha = page.opened()?.sha256;
    expect(sha).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const signing = page.act('sign', VIEW);
    const action = http.expectOne((r) => r.url.endsWith('/session/action'));
    expect(action.request.body).toEqual({ action: 'sign', seenSha256: sha });
    action.flush(
      { code: 'GED_SIGNATURE_DOCUMENT_CHANGED' },
      { status: 409, statusText: 'Conflict' },
    );
    await signing;
    expect(page.errorKey()).toBe('ged.public.sign.error.changed');
    expect(page.opened()).toBeNull();
    expect(page.agreed()).toBeFalse();
  });
});
