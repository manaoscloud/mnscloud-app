import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { configurableCrudTestingModule } from '../../../../shared/crud/configurable-crud/configurable-crud-testing';
import { HostingDnsDomainsPage } from './domains';

describe('HostingDnsDomainsPage', () => {
  let page: HostingDnsDomainsPage;
  let augmentPayload: (payload: Record<string, unknown>) => Record<string, unknown>;

  beforeEach(async () => {
    const api = jasmine.createSpyObj('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snackbar = jasmine.createSpyObj('SnackbarService', ['success', 'warning', 'error']);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: HostingDnsDomainsPage,
        api,
        snackbar,
        providers: [
          {
            provide: ActivatedRoute,
            useValue: { snapshot: { data: { scope: 'tenant' } } },
          },
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    page = TestBed.createComponent(HostingDnsDomainsPage).componentInstance;
    augmentPayload = (page as unknown as {
      augmentPayload(payload: Record<string, unknown>): Record<string, unknown>;
    }).augmentPayload.bind(page);
  });

  it('sends Route 53 adoption for create and omits it for other providers or edits', () => {
    page.formValues.set({ providerPlatform: 'Route53' });
    expect(augmentPayload({ adoptExistingZone: true })).toEqual(
      jasmine.objectContaining({ adoptExistingZone: true }),
    );

    expect(augmentPayload({ adoptExistingZone: 'true' })).toEqual(
      jasmine.objectContaining({ adoptExistingZone: true }),
    );

    expect(augmentPayload({ adoptExistingZone: false })).toEqual(
      jasmine.objectContaining({ adoptExistingZone: false }),
    );

    page.formValues.set({ providerPlatform: 'cPanel' });
    expect(Object.hasOwn(augmentPayload({ adoptExistingZone: true }), 'adoptExistingZone')).toBeFalse();

    page.editingRecord.set({ HddUUID: 'domain-uuid' });
    page.formValues.set({ providerPlatform: 'Route53' });
    expect(Object.hasOwn(augmentPayload({ adoptExistingZone: true }), 'adoptExistingZone')).toBeFalse();
  });
});
