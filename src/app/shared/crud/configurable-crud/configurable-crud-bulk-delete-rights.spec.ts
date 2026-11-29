import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from './configurable-crud-page-base';
import { configurableCrudTestingModule } from './configurable-crud-testing';
import { ApiService } from '../../../services/api.service';
import { defineCrud } from './define-crud';

const rightsConfig = defineCrud({
  endpoint: 'test/bulk-rights',
  uuidField: 'uuid',
  pageTitle: 'Bulk delete rights test',
  pageDescription: 'Bulk delete follows the per-row delete right.',
  statusFilter: false,
  bulkDelete: true,
  canDeleteRow: (row) => Number(row['CanDelete']) === 1,
  initialValues: {},
  columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
  fields: [],
});

const perRowConfig = defineCrud({
  endpoint: 'test/per-row',
  uuidField: 'uuid',
  pageTitle: 'Per-row bulk delete test',
  pageDescription: 'Bulk delete through the single delete request of each row.',
  statusFilter: false,
  bulkDelete: 'per-row',
  deletePayload: (row) => ({ revision: String(row['revision']) }),
  initialValues: {},
  columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
  fields: [],
});

@Component({
  selector: 'app-bulk-rights-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class BulkRightsTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(rightsConfig);
  }
}

@Component({
  selector: 'app-per-row-delete-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class PerRowDeleteTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(perRowConfig);
  }
}

async function render(
  page: Type<ConfigurableCrudPageBase<ConfigurableCrudRecord>>,
  items: ConfigurableCrudRecord[],
) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'delete']);
  api.get.and.resolveTo({ data: { items, total: items.length } });
  api.delete.and.resolveTo({ data: { failed: [] } });
  const snackbar = jasmine.createSpyObj('SnackbarService', ['success', 'warning', 'error']);
  await TestBed.configureTestingModule(
    configurableCrudTestingModule({
      page,
      api,
      snackbar,
      providers: [
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
      ],
    }),
  ).compileComponents();
  const fixture = TestBed.createComponent(page);
  fixture.detectChanges();
  await fixture.whenStable();
  const instance = fixture.componentInstance;
  spyOn(instance as unknown as { confirm: () => Promise<boolean> }, 'confirm').and.resolveTo(true);
  return { page: instance, api, snackbar };
}

describe('Configurable CRUD bulk delete rights', () => {
  it('sends only the rows the server lets the caller delete', async () => {
    const { page, api } = await render(BulkRightsTestPage, [
      { uuid: 'own', name: 'Own', CanDelete: 1 },
      { uuid: 'zone-default', name: 'Zone default', CanDelete: 0 },
    ]);
    page.selectedUUIDs.set(new Set(['own', 'zone-default']));
    await page.deleteSelectedItems();
    expect(api.delete).toHaveBeenCalledTimes(1);
    expect(api.delete.calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({ ids: ['own'] }),
    );
  });

  it('sends nothing and warns when no selected row can be deleted', async () => {
    const { page, api, snackbar } = await render(BulkRightsTestPage, [
      { uuid: 'platform', name: 'Platform default', CanDelete: 0 },
    ]);
    page.selectedUUIDs.set(new Set(['platform']));
    await page.deleteSelectedItems();
    expect(api.delete).not.toHaveBeenCalled();
    expect(snackbar.warning).toHaveBeenCalled();
  });
});

describe('Configurable CRUD per-row bulk delete', () => {
  const items = [
    { uuid: 'a', name: 'A', revision: '3' },
    { uuid: 'b', name: 'B', revision: '7' },
  ];

  it('shows the selection column and deletes each row with its own revision', async () => {
    const { page, api, snackbar } = await render(PerRowDeleteTestPage, items);
    expect(page.selectionEnabled()).toBeTrue();
    expect(page.pageSize()).toBe(5);
    api.delete.and.resolveTo({});
    const afterDelete = spyOn(page as unknown as { afterDelete: () => void }, 'afterDelete');
    page.selectedUUIDs.set(new Set(['a', 'b']));
    await page.deleteSelectedItems();
    expect(api.delete.calls.allArgs()).toEqual([
      ['test/per-row/a', { revision: '3' }],
      ['test/per-row/b', { revision: '7' }],
    ]);
    expect(page.selectedUUIDs().size).toBe(0);
    expect(afterDelete).toHaveBeenCalledTimes(2);
    expect(snackbar.success).toHaveBeenCalled();
  });

  it('keeps failed rows selected and shows the API message', async () => {
    const { page, api, snackbar } = await render(PerRowDeleteTestPage, items);
    api.delete.and.callFake(((url: string) =>
      url.endsWith('/b')
        ? Promise.reject({ error: { message: 'Record in use.' } })
        : Promise.resolve({})) as typeof api.delete);
    page.selectedUUIDs.set(new Set(['a', 'b']));
    await page.deleteSelectedItems();
    expect([...page.selectedUUIDs()]).toEqual(['b']);
    expect(snackbar.warning).toHaveBeenCalled();
    expect(snackbar.success).not.toHaveBeenCalled();
  });
});
