import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { isWebClientReturnUrl, openReturnUrl, safeReturnUrl, signinUrlTree } from './return-url';

describe('return url', () => {
  it('accepts App paths with query strings', () => {
    expect(safeReturnUrl('/support/requests?ticket=1A217AE0219448048EE025FC6BECDEFB')).toBe(
      '/support/requests?ticket=1A217AE0219448048EE025FC6BECDEFB',
    );
    expect(safeReturnUrl('/system/hosting')).toBe('/system/hosting');
  });

  it('rejects anything that could leave the App or loop on sign-in', () => {
    for (const value of [
      null,
      '',
      'https://evil.example/x',
      '//evil.example/x',
      '/\\evil.example',
      'support/requests',
      '/javascript:alert(1)',
      '/signin',
      '/signin?returnUrl=/x',
      '/support\n/requests',
      '/' + 'a'.repeat(2001),
    ]) {
      expect(safeReturnUrl(value)).withContext(String(value)).toBeNull();
    }
  });

  it('builds the sign-in tree with the return url only when safe', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(signinUrlTree(router, '/support/requests?ticket=AB'))).toBe(
      '/signin?returnUrl=%2Fsupport%2Frequests%3Fticket%3DAB',
    );
    expect(router.serializeUrl(signinUrlTree(router, '//evil.example'))).toBe('/signin');
  });

  it('recognises web-client return urls only under the allowlist', () => {
    expect(isWebClientReturnUrl('/conversations-app/')).toBeTrue();
    expect(isWebClientReturnUrl('/conversations-app/inbox?x=1')).toBeTrue();
    for (const value of [
      '/conversations-app',
      '/conversations-app-evil/',
      '/support/requests',
      '//conversations-app/',
      'https://evil.example/conversations-app/',
      '/\\conversations-app/',
      null,
    ]) {
      expect(isWebClientReturnUrl(value)).withContext(String(value)).toBeFalse();
    }
  });

  it('opens web clients with a full page load and leaves App routes to the router', () => {
    const assign = jasmine.createSpy('assign');
    expect(openReturnUrl('/conversations-app/', assign)).toBeTrue();
    expect(assign).toHaveBeenCalledOnceWith('/conversations-app/');
    assign.calls.reset();
    expect(openReturnUrl('/support/requests', assign)).toBeFalse();
    expect(openReturnUrl('https://evil.example/conversations-app/', assign)).toBeFalse();
    expect(assign).not.toHaveBeenCalled();
  });
});
