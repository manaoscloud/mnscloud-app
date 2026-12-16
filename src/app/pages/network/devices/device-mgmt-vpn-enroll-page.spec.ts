import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import { InstallCommandDialogComponent } from '../../../shared/install-command-dialog/install-command-dialog';
import { BillingService } from '../../billing/shared/billing.service';
import { MgmtVpnEnrollFormDialog } from './device-mgmt-vpn-enroll';
import { NetworkDevicesPage } from './devices';

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Real MatDialog flow: the regression was an undecorated subclass rendering the parent dialog. */
describe('NetworkDevicesPage enroll script with real dialogs', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  it('renders MgmtVpnEnrollFormDialog and opens the script dialog after saving', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    const taxonomy = {
      deviceClasses: [],
      modelTypes: [],
      accessMethods: [],
      lifecycles: [],
      siteKinds: [],
      networkPaths: [],
      adapters: [],
    };
    api.get.and.callFake((async (url: string) =>
      url.endsWith('/devices/taxonomy')
        ? { data: taxonomy }
        : { data: { items: [], total: 0 } }) as unknown as ApiService['get']);
    api.post.and.resolveTo({
      message: 'ok',
      data: {
        protocol: 'wireguard',
        routerOs: 7,
        parts: [{ key: 'check', title: '1. Verificação', script: '{ :put "ok" }' }],
      },
    });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    const billing = jasmine.createSpyObj<BillingService>('BillingService', ['listCatalog']);
    billing.listCatalog.and.resolveTo([]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: NetworkDevicesPage,
        api,
        snackbar: snack,
        providers: [{ provide: BillingService, useValue: billing }],
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(NetworkDevicesPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const openSpy = spyOn(dialog, 'open').and.callThrough();

    const done = page.handleRowAction(
      { key: 'mgmt-vpn-enroll-script', label: 'Generate', icon: 'terminal' },
      {
        NwdUUID: 'DEV-1',
        NwdName: 'RTR-1',
        NwdNetworkPath: 'mgmt_vpn',
        NwdVendorType: 'mikrotik_routeros',
        NwdOsVersion: '',
      },
    );
    for (let i = 0; i < 40 && !dialog.openDialogs.length; i++) await tick(25);
    const form = dialog.openDialogs[0]?.componentInstance;
    expect(form instanceof MgmtVpnEnrollFormDialog).toBeTrue();
    await tick(100);

    const formApi = form as unknown as {
      formValues: { update: (fn: (v: Record<string, unknown>) => Record<string, unknown>) => void };
      saveItem: () => Promise<void>;
    };
    formApi.formValues.update((values) => ({ ...values, routerOs: '7' }));
    await formApi.saveItem();
    await done;

    expect(api.post).toHaveBeenCalledWith(
      'network/devices/DEV-1/mgmt-vpn/enroll-script',
      { routerOs: 7 },
      { handledErrors: true },
    );
    const scriptCall = openSpy.calls
      .allArgs()
      .find(([cmp]) => cmp === InstallCommandDialogComponent);
    expect(scriptCall).withContext('script dialog opened').toBeDefined();
    expect((scriptCall![1] as { data: { parts: unknown[] } }).data.parts).toEqual([
      { title: '1. Verificação', command: '{ :put "ok" }' },
    ]);
  });
});
