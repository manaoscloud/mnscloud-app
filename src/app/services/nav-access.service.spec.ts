import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { ContextModeService } from './context-mode.service';
import { NavAccessService } from './nav-access.service';

// The App check must give the answer of the API gate (`FuncBillingEntitlementMatches` in
// `ProcBillingEntitlementAssert`), or the menu shows modules that then answer 402.
describe('NavAccessService.hasCommercialEntitlement', () => {
  const master = signal(false);
  let access: NavAccessService;

  beforeEach(() => {
    master.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: () => ({ permissions: [] }) } },
        {
          provide: ContextModeService,
          useValue: { isMasterUser: () => master(), effectiveMode: () => 'master' },
        },
      ],
    });
    access = TestBed.inject(NavAccessService);
  });

  function entitled(grants: string[], required?: string) {
    access.commercialEntitlements.set(grants);
    return access.hasCommercialEntitlement(required);
  }

  it('never lets a resource grant stand for its module (cyber-security 402 case)', () => {
    expect(entitled(['module.cyber-security.secret-accounts'], 'module.cyber-security.*')).toBe(
      false,
    );
    expect(entitled(['module.hosting.vps.ip'], 'module.hosting.*')).toBe(false);
  });

  it('accepts the module grant for the module and for its resources', () => {
    expect(entitled(['module.cyber-security.*'], 'module.cyber-security.*')).toBe(true);
    expect(entitled(['module.hosting.*'], 'module.hosting.vps.ip')).toBe(true);
  });

  it('accepts the exact resource grant for that resource only', () => {
    expect(entitled(['module.logs.account'], 'module.logs.account')).toBe(true);
    expect(entitled(['module.logs.account'], 'module.logs.source')).toBe(false);
  });

  it('does not match another module that shares the prefix', () => {
    expect(entitled(['module.hosting.*'], 'module.hosting-extra.*')).toBe(false);
    expect(entitled(['module.voip.*'], 'module.voipx.account')).toBe(false);
  });

  it('only treats a trailing star as a wildcard', () => {
    expect(entitled(['module.*.account'], 'module.logs.account')).toBe(false);
  });

  it('needs no grant when nothing is required, and lets the master context through', () => {
    expect(entitled([], undefined)).toBe(true);
    master.set(true);
    expect(entitled([], 'module.cyber-security.*')).toBe(true);
  });
});
