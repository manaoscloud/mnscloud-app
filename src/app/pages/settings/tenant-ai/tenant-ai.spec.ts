import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { TenantAiPage } from './tenant-ai';
import { PLATFORM_POLICY, TenantAiService } from './tenant-ai.service';

describe('tenant AI policy page', () => {
  let service: jasmine.SpyObj<TenantAiService>;
  let page: TenantAiPage;
  beforeEach(async () => {
    service = jasmine.createSpyObj('TenantAiService', ['policy', 'features', 'savePolicy']);
    service.policy.and.resolveTo({ ...PLATFORM_POLICY });
    service.features.and.resolveTo([{ byokEntitled: true }]);
    service.savePolicy.and.callFake(async (policy) => policy);
    TestBed.configureTestingModule({
      providers: [
        { provide: TenantAiService, useValue: service },
        { provide: ApiService, useValue: { get: async () => ({ data: { items: [] } }) } },
        { provide: AppI18nService, useValue: { t: (key: string) => key } },
        { provide: SnackbarService, useValue: { warning: jasmine.createSpy('warning') } },
        { provide: MatDialog, useValue: {} },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      ],
    });
    page = TestBed.runInInjectionContext(() => new TenantAiPage());
    await page.reload();
  });
  it('restores the saved policy on cancel', () => {
    page.model.update((policy) => ({ ...policy, mode: 'own_only' }));
    expect(page.dirty()).toBeTrue();
    page.cancel();
    expect(page.model()).toEqual(PLATFORM_POLICY);
    expect(page.dirty()).toBeFalse();
  });
  it('saves the policy and resets dirty state', async () => {
    page.model.update((policy) => ({
      ...policy,
      mode: 'own_with_fallback',
      fallbackOnError: true,
    }));
    await page.save();
    expect(service.savePolicy).toHaveBeenCalled();
    expect(page.dirty()).toBeFalse();
    expect(page.saving()).toBeFalse();
  });
  it('keeps platform mode read-only when BYOK is not contracted', async () => {
    service.features.and.resolveTo([{ byokEntitled: false }]);
    service.policy.and.resolveTo({ ...PLATFORM_POLICY, mode: 'own_only' });
    await page.reload();
    expect(page.entitled()).toBeFalse();
    expect(page.model().mode).toBe('platform');
    await page.save();
    expect(service.savePolicy).not.toHaveBeenCalled();
  });
  it('handles entitlement loss while saving without retaining own-only mode', async () => {
    service.savePolicy.and.rejectWith({ error: { error: 'AI tenant keys are not contracted' } });
    page.model.update((policy) => ({ ...policy, mode: 'own_only' }));
    await page.save();
    expect(page.entitled()).toBeFalse();
    expect(page.model().mode).toBe('platform');
    expect(page.error()).toBe('tenantAi.notContracted');
  });
  it('does not overwrite unsaved changes on refresh', async () => {
    service.policy.calls.reset();
    page.model.update((policy) => ({ ...policy, mode: 'own_only' }));
    await page.reload();
    expect(service.policy).not.toHaveBeenCalled();
    expect(page.dirty()).toBeTrue();
  });
  it('switches sections and loads usage only when selected', async () => {
    const api = TestBed.inject(ApiService) as jasmine.SpyObj<ApiService>;
    const get = api.get as jasmine.Spy;
    get.calls.reset();

    expect(page.selectedSection()).toBe('policy');
    page.selectSection('providers');
    expect(page.selectedSection()).toBe('providers');
    expect(get).not.toHaveBeenCalledWith('ai/usage/summary?days=30');

    page.selectSection('usage');
    await Promise.resolve();
    expect(page.selectedSection()).toBe('usage');
    expect(get).toHaveBeenCalledWith('ai/usage/summary?days=30');
  });
});
