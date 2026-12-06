import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ConfigurableCrudField } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import { CyberSecurityFileProtectionPoliciesPage, policyUrl } from './file-protection-policies';

describe('File protection policy URLs', () => {
  it('addresses the global policy and module overrides', () => {
    expect(policyUrl(null)).toBe('cyber-security/platform/file-protection/policies');
    expect(policyUrl('')).toBe('cyber-security/platform/file-protection/policies');
    expect(policyUrl('ged')).toBe('cyber-security/platform/file-protection/policies/ged');
  });
});

describe('File protection policy form', () => {
  async function render() {
    const api = jasmine.createSpyObj('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snackbar = jasmine.createSpyObj('SnackbarService', ['success', 'warning', 'error']);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: CyberSecurityFileProtectionPoliciesPage,
        api,
        snackbar,
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
        ],
      }),
    ).compileComponents();
    const fixture = TestBed.createComponent(CyberSecurityFileProtectionPoliciesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.componentInstance as unknown as {
      formValues: { set(v: Record<string, unknown>): void };
      config: { fields: ConfigurableCrudField[] };
      isFieldRequired(f: ConfigurableCrudField): boolean;
      isFieldVisible(f: ConfigurableCrudField): boolean;
      createEndpoint(): string;
      augmentPayload(p: Record<string, unknown>): Record<string, unknown>;
    };
  }

  const base = { antivirusMode: 'required', maxBytes: 100, onInfected: 'reject', scanInbound: 1 };

  it('lets the global row be created without a module', async () => {
    const page = await render();
    const field = (key: string) => page.config.fields.find((f) => f.key === key)!;
    page.formValues.set({ ...base, scope: 'global', module: 'conversations' });
    expect(page.isFieldVisible(field('module'))).toBeFalse();
    expect(page.isFieldRequired(field('module'))).toBeFalse();
    expect(page.createEndpoint()).toBe('cyber-security/platform/file-protection/policies');
    expect(page.augmentPayload({ ...base, scope: 'global', module: 'ged' })).toEqual(
      jasmine.objectContaining({ scope: 'global', module: null }),
    );
  });

  it('requires the module only for the module scope', async () => {
    const page = await render();
    const field = (key: string) => page.config.fields.find((f) => f.key === key)!;
    page.formValues.set({ ...base, scope: 'module', module: 'ged' });
    expect(page.isFieldVisible(field('module'))).toBeTrue();
    expect(page.isFieldRequired(field('module'))).toBeTrue();
    expect(page.createEndpoint()).toBe('cyber-security/platform/file-protection/policies/ged');
    expect(page.augmentPayload({ ...base, scope: 'module', module: 'ged' })).toEqual(
      jasmine.objectContaining({ scope: 'module', module: 'ged' }),
    );
  });
});
