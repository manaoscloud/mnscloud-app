import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  ConfigurableCrudConfig,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { CyberSecuritySecretAccountsPage } from './secret-accounts';

type PageInternals = {
  config: ConfigurableCrudConfig;
  augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord;
};

describe('Cyber Security secret accounts scope', () => {
  let api: jasmine.SpyObj<ApiService>;

  async function page(scope: 'master' | 'tenant'): Promise<PageInternals> {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } } as never);
    const data = { scope };
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: CyberSecuritySecretAccountsPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
        providers: [
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: { data, queryParamMap: convertToParamMap({}), paramMap: convertToParamMap({}) },
              data: of(data),
            },
          },
        ],
      }),
    ).compileComponents();
    const instance = TestBed.createComponent(CyberSecuritySecretAccountsPage).componentInstance;
    await Promise.resolve();
    return instance as unknown as PageInternals;
  }

  it('offers no customer on a platform secret account', async () => {
    const master = await page('master');

    expect(master.config.fields.map((field) => field.key)).not.toContain('customerUUID');
    expect(master.config.columns.map((column) => column.id)).not.toContain('customer');
    expect(master.config.listFilters?.map((filter) => filter.key)).not.toContain('customerUUID');
    expect(master.config.initialValues).not.toEqual(jasmine.objectContaining({ customerUUID: '' }));
    expect(api.get.calls.allArgs().map(([url]) => url)).not.toContain(
      jasmine.stringMatching(/^registry\/customers/),
    );
  });

  it('sends no customer when saving a platform secret account', async () => {
    const master = await page('master');

    const payload = master.augmentPayload({
      name: 'VAULT',
      serverUUID: 's1',
      customerUUID: 'c1',
      status: 1,
      notes: '',
    });

    expect(payload).toEqual({ name: 'VAULT', serverUUID: 's1', status: 1, notes: '' });
  });

  it('keeps the Cyber Security account owner on a tenant secret account', async () => {
    const tenant = await page('tenant');

    expect(tenant.config.fields.map((field) => field.key)).toContain('cyberAccountUUID');
    expect(
      tenant.augmentPayload({ name: 'VAULT', serverUUID: 's1', cyberAccountUUID: 'a1', status: 1 }),
    ).toEqual(jasmine.objectContaining({ cyberAccountUUID: 'a1' }));
  });
});
