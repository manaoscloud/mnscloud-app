import { EnvironmentInjector, createComponent } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { CyberSecuritySecretAccountsPage } from '../../../pages/cyber-security/secrets/secret-accounts';
import { ApiService } from '../../../services/api.service';
import {
  ConfigurableCrudQuickCreateHostComponent,
  ConfigurableCrudQuickCreateHostData,
  openQuickCreate,
} from './configurable-crud-quick-create-host';
import { configurableCrudTestingModule } from './configurable-crud-testing';

function routeWith(data: Record<string, unknown>): ActivatedRoute {
  return {
    snapshot: { data, queryParamMap: convertToParamMap({}), paramMap: convertToParamMap({}) },
    data: of(data),
  } as unknown as ActivatedRoute;
}

describe('Configurable CRUD quick-create scope', () => {
  beforeEach(async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } } as never);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: ConfigurableCrudQuickCreateHostComponent,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [{ provide: MatDialogRef, useValue: { close: () => undefined } }],
      }),
    ).compileComponents();
  });

  /** Builds the quick-create host for the request and the page it would render, without rendering. */
  function quickCreatePage(data: Omit<ConfigurableCrudQuickCreateHostData, 'component'>) {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {
      useValue: { component: CyberSecuritySecretAccountsPage, ...data },
    });
    const host = TestBed.createComponent(ConfigurableCrudQuickCreateHostComponent).componentInstance;
    const page = createComponent(CyberSecuritySecretAccountsPage, {
      environmentInjector: TestBed.inject(EnvironmentInjector),
      elementInjector: host.injector,
    });
    return {
      route: host.injector.get(ActivatedRoute),
      platformScope: () =>
        (page.instance as unknown as { platformScope: () => boolean }).platformScope(),
    };
  }

  it('opens the secret accounts page in platform scope from a master route', () => {
    const quickCreate = quickCreatePage({ route: routeWith({ scope: 'master' }) });

    expect(quickCreate.platformScope()).toBeTrue();
  });

  it('keeps the secret accounts page in tenant scope from a tenant route', () => {
    const quickCreate = quickCreatePage({ route: routeWith({ scope: 'tenant' }) });

    expect(quickCreate.platformScope()).toBeFalse();
  });

  it('merges registry route data over the requesting route', () => {
    const quickCreate = quickCreatePage({
      route: routeWith({ scope: 'master', context: 'system' }),
      routeData: { scope: 'tenant' },
    });

    expect(quickCreate.route.snapshot.data).toEqual({ scope: 'tenant', context: 'system' });
    expect(quickCreate.platformScope()).toBeFalse();
  });

  it('hands the requesting route to the quick-create dialog', async () => {
    const route = routeWith({ scope: 'master' });
    const dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValue({ afterClosed: () => of(undefined) } as never);

    await openQuickCreate(dialog, { component: CyberSecuritySecretAccountsPage, route });

    const config = dialog.open.calls.mostRecent().args[1];
    expect((config?.data as ConfigurableCrudQuickCreateHostData).route).toBe(route);
  });
});
