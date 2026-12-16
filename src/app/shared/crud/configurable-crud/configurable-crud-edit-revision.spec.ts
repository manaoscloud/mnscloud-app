import { BreakpointObserver } from '@angular/cdk/layout';
import { Component } from '@angular/core';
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

const parentConfig: ConfigurableCrudConfig = {
  ...defineCrud({
    endpoint: 'test/parents',
    uuidField: 'uuid',
    pageTitle: 'Parents',
    pageDescription: 'Parents',
    initialValues: { name: '', revision: null },
    columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
    fields: [
      { key: 'name', source: 'Name', label: 'Name' },
      { key: 'revision', source: 'Revision', label: 'Revision', hidden: true },
    ],
  }),
  editRevisionField: 'revision',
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
    },
  ],
};

@Component({
  selector: 'app-edit-revision-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class EditRevisionTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(parentConfig);
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('Configurable CRUD edit revision after a related change', () => {
  let api: jasmine.SpyObj<ApiService>;
  let page: EditRevisionTestPage;
  let server: ConfigurableCrudRecord;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
    api.get.and.callFake(async (endpoint: string) =>
      endpoint === 'test/parents/p1'
        ? ({ data: { ...server } } as never)
        : ({ data: { items: [], total: 0 } } as never),
    );
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: EditRevisionTestPage,
        api,
        snackbar: {},
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    page = TestBed.createComponent(EditRevisionTestPage).componentInstance;
    page.editingRecord.set({ uuid: 'p1', Name: 'EDGE', Revision: 4 });
    page.formValues.set({ name: 'EDGE RENAMED', revision: 4 });
  });

  function relatedChanged(): void {
    const injector = page.relatedCollectionInjector(page.relatedCollections()[0]);
    injector?.get(CONFIGURABLE_CRUD_EMBEDDED).changed();
  }

  it('takes the new revision when only a side effect moved it, keeping the draft', async () => {
    server = { uuid: 'p1', Name: 'EDGE', Revision: 5, CredentialRef: 'vault/folder' };
    relatedChanged();
    await settle();
    expect(page.formValues()['revision']).toBe(5);
    expect(page.formValues()['name']).toBe('EDGE RENAMED');
    expect(page.editingRecord()?.['Revision']).toBe(5);
  });

  it('keeps the stale revision when another form field changed on the server', async () => {
    server = { uuid: 'p1', Name: 'CHANGED BY SOMEONE', Revision: 5 };
    relatedChanged();
    await settle();
    expect(page.formValues()['revision']).toBe(4);
    expect(page.editingRecord()?.['Revision']).toBe(4);
  });

  it('accepts a revision the API returns as a string', async () => {
    server = { uuid: 'p1', Name: 'EDGE', Revision: '5' };
    relatedChanged();
    await settle();
    expect(page.formValues()['revision']).toBe('5');
  });

  it('never steps back when an older reload answers last', async () => {
    let answer!: (value: unknown) => void;
    api.get.and.callFake((endpoint: string) =>
      endpoint === 'test/parents/p1'
        ? (new Promise((resolve) => (answer = resolve)) as never)
        : (Promise.resolve({ data: { items: [], total: 0 } }) as never),
    );
    relatedChanged();
    const older = answer;
    relatedChanged();
    answer({ data: { uuid: 'p1', Name: 'EDGE', Revision: 6 } });
    await settle();
    older({ data: { uuid: 'p1', Name: 'EDGE', Revision: 5 } });
    await settle();
    expect(page.formValues()['revision']).toBe(6);
  });

  it('drops the reload when another record is open meanwhile', async () => {
    server = { uuid: 'p1', Name: 'EDGE', Revision: 5 };
    relatedChanged();
    page.editingRecord.set({ uuid: 'p2', Name: 'OTHER', Revision: 1 });
    page.formValues.set({ name: 'OTHER', revision: 1 });
    await settle();
    expect(page.formValues()['revision']).toBe(1);
  });

  it('keeps background watches on the parent lifetime', () => {
    const injector = page.relatedCollectionInjector(page.relatedCollections()[0]);
    expect(injector?.get(CONFIGURABLE_CRUD_EMBEDDED).lifetime).toBeDefined();
  });

  it('ignores a failed reload', async () => {
    api.get.and.rejectWith(new Error('offline'));
    relatedChanged();
    await settle();
    expect(page.formValues()['revision']).toBe(4);
  });
});
