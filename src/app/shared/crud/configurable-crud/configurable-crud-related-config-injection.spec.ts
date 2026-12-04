import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from './configurable-crud-page-base';
import { CONFIGURABLE_CRUD_EMBEDDED } from './configurable-crud-embedded';
import { configurableCrudTestingModule } from './configurable-crud-testing';
import { ApiService } from '../../../services/api.service';
import { defineCrud } from './define-crud';

const childConfig = defineCrud({
  endpoint: 'test/children',
  uuidField: 'childUUID',
  pageTitle: 'Children',
  pageDescription: 'Children',
  initialValues: {},
  columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
  fields: [],
});

const parentConfig: ConfigurableCrudConfig = {
  ...defineCrud({
    endpoint: 'test/parents',
    uuidField: 'uuid',
    pageTitle: 'Parents',
    pageDescription: 'Parents',
    initialValues: {},
    columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
    fields: [],
  }),
  relatedCollections: [
    {
      key: 'children',
      label: 'Children',
      emptyLabel: 'None',
      uuidField: 'childUUID',
      endpoint: (parent) => `test/parents/${parent}/children`,
      deleteEndpoint: (parent, row) => `test/parents/${parent}/children/${row['childUUID']}`,
      initialValues: {},
      fields: [],
      columns: [],
      // Like the registry documents tab: the factory resolves services with inject().
      config: (parent) => {
        inject(ApiService);
        return { ...childConfig, endpoint: `test/parents/${parent}/children` };
      },
    },
  ],
};

@Component({
  selector: 'app-related-config-injection-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class RelatedConfigInjectionTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(parentConfig);
  }
}

describe('Configurable CRUD related collection config', () => {
  it('runs a config factory that calls inject() when the edit tab is built', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: RelatedConfigInjectionTestPage,
        api,
        snackbar: {},
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    const page = TestBed.createComponent(RelatedConfigInjectionTestPage).componentInstance;
    page.editingRecord.set({ uuid: 'parent-1', name: 'Parent' });
    const collection = page.relatedCollections()[0];
    const injector = page.relatedCollectionInjector(collection);
    const host = injector?.get(CONFIGURABLE_CRUD_EMBEDDED);
    expect(host?.config.endpoint).toBe('test/parents/parent-1/children');
  });
});
