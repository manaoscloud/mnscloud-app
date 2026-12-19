import { TranslocoTestingModule } from '@jsverse/transloco';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { AgentInstallInstructionsDialogComponent, agentsConfig } from './agents';

describe('Monitoring Agents Rust support', () => {
  it('exposes the implementation column and filter', async () => {
    const filter = agentsConfig(false).listFilters?.find((item) => item.key === 'implementation');
    const column = agentsConfig(false).columns.find((item) => item.id === 'implementation');

    expect(filter?.options?.map((item) => item.value)).toEqual(['deno', 'rust']);
    expect(column?.kind).toBe('status');
    expect(column?.options?.map((item) => item.value)).toEqual(['deno', 'rust']);
  });

  describe('install dialog', () => {
    let api: jasmine.SpyObj<ApiService>;
    let fixture: ComponentFixture<AgentInstallInstructionsDialogComponent>;

    beforeEach(async () => {
      api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
      api.get.and.callFake((async (endpoint: string) => ({
        data: {
          os: endpoint.includes('os=macos') ? 'macos' : 'linux',
          version: '1',
          tokenPlaceholder: '__ENROLLMENT_TOKEN__',
          commands: [],
        },
      })) as unknown as ApiService['get']);
      await TestBed.configureTestingModule({
        imports: [
          AgentInstallInstructionsDialogComponent,
          TranslocoTestingModule.forRoot({ langs: { en: {} } }),
        ],
        providers: [
          { provide: ApiService, useValue: api },
          {
            provide: SnackbarService,
            useValue: jasmine.createSpyObj('SnackbarService', ['success', 'error']),
          },
          {
            provide: MAT_DIALOG_DATA,
            useValue: {
              token: "tok'en",
              apiBase: 'https://api.example.test',
              fallbackCommand: () => 'fallback',
            },
          },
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
