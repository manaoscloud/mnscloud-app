import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ResolveFn, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { NavAccessService } from '../../../services/nav-access.service';
import { ResaleAccountsPage } from './resale-accounts';

@Component({ template: 'tab' })
class TabStub {}

/** Stands in for the menu access checks; `revision` changes like the user does on each resolve. */
class FakeNavAccess {
  readonly commercialEntitlements = signal<string[]>([]);
  readonly revision = signal(0);
  hasCommercialEntitlement(code?: string) {
    this.revision();
    return !code || this.commercialEntitlements().includes(code);
  }
  hasPermissions() {
    this.revision();
    return true;
  }
}

describe('ResaleAccountsPage', () => {
  let access: FakeNavAccess;
  let resolves: number;

  // Like userResolver: every navigation reloads the user in two steps, recomputing the tabs while
  // the navigation is still running.
  const reloadUser: ResolveFn<boolean> = async () => {
    resolves++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    access.revision.update((value) => value + 1); // profile loaded
    await new Promise((resolve) => setTimeout(resolve, 5)); // then GET /user/me
    access.revision.update((value) => value + 1);
    return true;
  };

  beforeEach(() => {
    access = new FakeNavAccess();
    resolves = 0;
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: NavAccessService, useValue: access },
        provideRouter([
          {
            path: '',
            resolve: { user: reloadUser },
            runGuardsAndResolvers: 'always',
            children: [
              {
                path: 'resale/accounts',
                component: ResaleAccountsPage,
                children: [
                  { path: 'contracts', component: TabStub },
                  { path: 'isp', component: TabStub },
                ],
              },
            ],
          },
        ]),
      ],
    });
  });

  async function settle(harness: RouterTestingHarness) {
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      harness.detectChanges();
      await harness.fixture.whenStable();
    }
  }

  it('opens the first visible module once, even though each navigation recomputes the tabs', async () => {
    access.commercialEntitlements.set(['module.contracts.*', 'module.isp.*']);
    const harness = await RouterTestingHarness.create('/resale/accounts');
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/resale/accounts/contracts');
    expect(resolves).toBeLessThanOrEqual(3);
  });

  it('redirects when the entitlements arrive after the page opened', async () => {
    const harness = await RouterTestingHarness.create('/resale/accounts');
    await settle(harness);
    expect(TestBed.inject(Router).url).toBe('/resale/accounts');

    access.commercialEntitlements.set(['module.isp.*']);
    await settle(harness);
    expect(TestBed.inject(Router).url).toBe('/resale/accounts/isp');
  });

  it('keeps the chosen tab and shows the empty state without modules', async () => {
    access.commercialEntitlements.set(['module.contracts.*', 'module.isp.*']);
    const harness = await RouterTestingHarness.create('/resale/accounts/isp');
    await settle(harness);
    expect(TestBed.inject(Router).url).toBe('/resale/accounts/isp');

    access.commercialEntitlements.set([]);
    await harness.navigateByUrl('/resale/accounts');
    await settle(harness);
    expect(TestBed.inject(Router).url).toBe('/resale/accounts');
    expect(
      harness.routeNativeElement?.ownerDocument.querySelector('.resale-account-empty'),
    ).toBeTruthy();
  });
});
