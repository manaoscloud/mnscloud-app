import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { logsPlatformGuard } from './permission.guard';

describe('logsPlatformGuard', () => {
  it('allows the Logs platform hint and masters', async () => {
    const auth = {
      user: () => ({ resourceAccess: { logsPlatform: true } }),
      loadMeFromApi: async () => true,
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: AuthService, useValue: auth },
        { provide: ApiService, useValue: {} },
        { provide: Router, useValue: { parseUrl: (url: string) => url } },
      ],
    });
    expect(
      await TestBed.runInInjectionContext(() => logsPlatformGuard({} as never, {} as never)),
    ).toBeTrue();
  });

  it('redirects when the API does not grant Logs platform access', async () => {
    const auth = {
      user: () => ({ resourceAccess: { logsPlatform: false }, permissions: [] }),
      loadMeFromApi: async () => true,
    };
    const router: Pick<Router, 'parseUrl'> = {
      parseUrl: (url: string) => url as unknown as ReturnType<Router['parseUrl']>,
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: AuthService, useValue: auth },
        { provide: ApiService, useValue: {} },
        { provide: Router, useValue: router },
      ],
    });
    expect(
      String(
        await TestBed.runInInjectionContext(() => logsPlatformGuard({} as never, {} as never)),
      ),
    ).toBe('/dashboard');
  });
});
