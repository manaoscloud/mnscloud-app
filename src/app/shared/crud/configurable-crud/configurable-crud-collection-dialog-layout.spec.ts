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
import { configurableCrudTestingModule } from './configurable-crud-testing';
import { ApiService } from '../../../services/api.service';
import { defineCrud } from './define-crud';

const collectionConfig: ConfigurableCrudConfig = {
  ...defineCrud({
    endpoint: 'test/collection-dialog',
    uuidField: 'uuid',
    pageTitle: 'Examples',
    pageDescription: 'Examples listed in a dialog.',
    statusFilter: false,
    initialValues: {},
    columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
    fields: [],
  }),
  collectionDialog: true,
  formOnly: false,
};

@Component({
  selector: 'app-collection-dialog-layout-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class CollectionDialogLayoutTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  static config = collectionConfig;

  constructor() {
    super(CollectionDialogLayoutTestPage.config);
  }
}

describe('Configurable CRUD collection dialog layout', () => {
  async function render(config: ConfigurableCrudConfig): Promise<HTMLElement> {
    CollectionDialogLayoutTestPage.config = config;
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
    api.get.and.resolveTo({ data: { items: [{ uuid: 'item-1', name: 'One' }], total: 1 } });
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: CollectionDialogLayoutTestPage,
        api,
        snackbar: {},
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(CollectionDialogLayoutTestPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('offers Report problem once, in the list footer, like the routed CRUD list', async () => {
    const element = await render(collectionConfig);

    expect(element.querySelector('.collection-dialog')).not.toBeNull();
    expect(element.querySelector('.dialog-header mns-report-problem-button')).toBeNull();
    expect(element.querySelectorAll('.crud-list-footer mns-report-problem-button').length).toBe(1);
    expect(element.querySelectorAll('mns-report-problem-button').length).toBe(1);
  });

  it('keeps Report problem in the header of a read-only list, whose footer has none', async () => {
    const element = await render({ ...collectionConfig, readOnly: true });

    expect(element.querySelector('.dialog-header mns-report-problem-button')).not.toBeNull();
    expect(element.querySelectorAll('mns-report-problem-button').length).toBe(1);
  });

  it('keeps list export controls hidden in collection dialogs unless listExportInDialog is true', async () => {
    const withoutOptIn = await render({ ...collectionConfig, listExport: true });

    expect(withoutOptIn.querySelector('.dialog-header [aria-label="Export CSV"]')).toBeNull();
    expect(withoutOptIn.querySelector('.dialog-header [aria-label="Print"]')).toBeNull();

    TestBed.resetTestingModule();
    const withOptIn = await render({
      ...collectionConfig,
      listExport: true,
      listExportInDialog: true,
    });

    expect(withOptIn.querySelector('.dialog-header [aria-label="Export CSV"]')).not.toBeNull();
    expect(withOptIn.querySelector('.dialog-header [aria-label="Print"]')).not.toBeNull();
  });
});
