import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  AgentInstallInstructionsDialogComponent,
  agentsConfig,
} from './agents';

@Component({
  selector: 'app-monitoring-agents-test-page',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
})
class MonitoringAgentsTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(agentsConfig(false));
  }

  protected override async fetchItems() {
    return [
      { uuid: 'deno-1', implementation: 'deno' },
      { uuid: 'rust-1', implementation: 'rust' },
    ];
  }
}

describe('Monitoring Agents Rust support', () => {
  it('exposes the implementation column and client-side implementation filter', async () => {
    const filter = agentsConfig(false).listFilters?.find((item) => item.key === 'implementation');
    const column = agentsConfig(false).columns.find((item) => item.id === 'implementation');

    expect(filter?.options?.map((item) => item.value)).toEqual(['deno', 'rust']);
    expect(column?.kind).toBe('status');
    expect(column?.options?.map((item) => item.value)).toEqual(['deno', 'rust']);

    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [] } });
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: MonitoringAgentsTestPage,
        api,
        snackbar: jasmine.createSpyObj<SnackbarService>('SnackbarService', [
          'success',
          'error',
          'warning',
          'info',
        ]),
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(MonitoringAgentsTestPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    page.onListFilterChange(page.listFilters()[2], 'rust');
    expect(page.filteredRows().map((row) => row['uuid'])).toEqual(['rust-1']);
  });

  describe('install dialog', () => {
    let api: jasmine.SpyObj<ApiService>;
    let fixture: ComponentFixture<AgentInstallInstructionsDialogComponent>;

    beforeEach(async () => {
      api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
      api.get.and.callFake(async (endpoint: string) => ({
        data: { os: endpoint.includes('os=macos') ? 'macos' : 'linux', version: '1', tokenPlaceholder: '__ENROLLMENT_TOKEN__', commands: [] },
      }));
      await TestBed.configureTestingModule({
        imports: [AgentInstallInstructionsDialogComponent],
        providers: [
          { provide: ApiService, useValue: api },
          { provide: SnackbarService, useValue: jasmine.createSpyObj('SnackbarService', ['success', 'error']) },
          { provide: MAT_DIALOG_DATA, useValue: { token: "tok'en", apiBase: 'https://api.example.test', fallbackCommand: () => 'fallback' } },
        ],
      }).compileComponents();
      fixture = TestBed.createComponent(AgentInstallInstructionsDialogComponent);
      fixture.detectChanges();
      await fixture.whenStable();
    });

    it('shows Agent only for Linux and requests/cache-separates implementation', async () => {
      const dialog = fixture.componentInstance;
      expect(api.get.calls.mostRecent().args[0]).toContain('os=linux&implementation=deno');
      expect(fixture.nativeElement.textContent).toContain('agents.implementation.deno');

      dialog.selectImplementation('rust');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(api.get.calls.mostRecent().args[0]).toContain('os=linux&implementation=rust');

      dialog.selectImplementation('deno');
      await fixture.whenStable();
      expect(api.get.calls.count()).toBe(2);

      dialog.selectOs('macos');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(dialog.selectedImplementation()).toBe('deno');
      expect(fixture.nativeElement.textContent).not.toContain('agents.implementation.rust');

      dialog.selectOs('linux');
      await fixture.whenStable();
      expect(api.get.calls.count()).toBe(3);
    });
  });
});
