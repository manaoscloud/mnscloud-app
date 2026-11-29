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

const embeddedConfig: ConfigurableCrudConfig = {
  ...defineCrud({
    endpoint: 'test/embedded-items',
    uuidField: 'uuid',
    pageTitle: 'Items',
    pageDescription: 'Items listed inside a form tab.',
    initialValues: {},
    columns: [{ id: 'name', label: 'Name', field: 'name', kind: 'identity' }],
    fields: [],
  }),
  createLabel: 'Add',
  embedded: true,
};

@Component({
  selector: 'app-embedded-layout-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: './configurable-crud-page.html',
})
class EmbeddedLayoutTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(embeddedConfig);
  }
}

describe('Configurable CRUD embedded collection layout', () => {
  it('puts Refresh and New top right above the filters, without a report button', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
    api.get.and.resolveTo({ data: { items: [{ uuid: 'item-1', name: 'One' }], total: 1 } });
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: EmbeddedLayoutTestPage,
        api,
        snackbar: {},
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(EmbeddedLayoutTestPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const toolbar = element.querySelector('.embedded-collection > .embedded-collection-toolbar');
    expect(toolbar?.nextElementSibling?.classList).toContain('filter-grid');
    expect(toolbar?.querySelector('app-refresh-button')).not.toBeNull();
    expect(toolbar?.textContent).toContain('Add');
    expect(element.querySelector('.filter-actions-start')).toBeNull();
    expect(element.querySelector('.filter-actions-end')?.textContent).toContain('Apply');
    expect(element.querySelector('mns-report-problem-button')).toBeNull();
  });
});
