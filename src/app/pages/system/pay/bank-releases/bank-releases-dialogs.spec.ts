import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { BillingService } from '../../../billing/shared/billing.service';
import {
  BANK_RELEASE_REVOKE_HINT,
  BANK_RELEASE_TENANTS_HELP,
  BankReleaseTenantsDialog,
} from './bank-releases-dialogs';

describe('BankReleaseTenantsDialog', () => {
  const tenantItems = [
    {
      tenantUUID: 'env-1',
      tenantName: 'Tenant One',
      allowed: true,
      reason: 'Homologation pilot',
    },
    {
      tenantUUID: 'env-2',
      tenantName: 'Tenant Two',
      allowed: false,
      reason: 'Revoked after test',
    },
  ];

  let apiSpy: jasmine.SpyObj<ApiService>;
  let billingSpy: jasmine.SpyObj<BillingService>;
  let snackSpy: jasmine.SpyObj<SnackbarService>;

  beforeEach(async () => {
    apiSpy = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'put']);
    apiSpy.get.and.resolveTo({ data: { items: tenantItems } });
    apiSpy.put.and.resolveTo({ data: {} });

    billingSpy = jasmine.createSpyObj<BillingService>('BillingService', ['searchTenants']);
    billingSpy.searchTenants.and.resolveTo([
      { EnvironmentUUID: 'env-1', EnvironmentName: 'Tenant One', TenantEmail: 'one@example.com' },
      { EnvironmentUUID: 'env-2', EnvironmentName: 'Tenant Two', TenantEmail: 'two@example.com' },
    ] as never);

    snackSpy = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['success', 'error']);

    await TestBed.configureTestingModule({
      imports: [
        BankReleaseTenantsDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            'en-US': {
              [BANK_RELEASE_TENANTS_HELP]: BANK_RELEASE_TENANTS_HELP,
              [BANK_RELEASE_REVOKE_HINT]: BANK_RELEASE_REVOKE_HINT,
            },
          },
          translocoConfig: {
            availableLangs: ['en-US'],
            defaultLang: 'en-US',
          },
        }),
      ],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { provider: 'inter_business', state: 'homologation', checklistRef: 'CHK-1' },
        },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
        { provide: ApiService, useValue: apiSpy },
        { provide: BillingService, useValue: billingSpy },
        { provide: SnackbarService, useValue: snackSpy },
      ],
    }).compileComponents();
  });

  it('renders the corrected explanation text and a span-1 tenant search-select field with a wide option panel', async () => {
    const fixture = TestBed.createComponent(BankReleaseTenantsDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const headerText = el.querySelector('.dialog-header p')?.textContent?.trim();
    expect(headerText).toBe(BANK_RELEASE_TENANTS_HELP);

    const tenantField = el.querySelector('mns-search-select-field');
    expect(tenantField).toBeTruthy();
    expect(tenantField?.classList.contains('span-1')).toBeTrue();
  });

  it('prefills tenant, access and reason on Edit and submits via PUT', async () => {
    const fixture = TestBed.createComponent(BankReleaseTenantsDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.editException({
      tenantUUID: 'env-1',
      allowed: true,
      reason: 'Homologation pilot',
    });
    fixture.detectChanges();

    expect(component.tenant()).toBe('env-1');
    expect(component.allowed()).toBeTrue();
    expect(component.reason()).toBe('Homologation pilot');

    component.reason.set('Updated pilot reason');
    await component.apply();

    expect(apiSpy.put).toHaveBeenCalledWith(
      'system/pay/bank-partner-releases/inter_business/tenants',
      {
        tenantUUID: 'env-1',
        allowed: true,
        reason: 'Updated pilot reason',
      },
    );
  });

  it('prefills allowed=false, clears and focuses reason, and shows hint on Revoke', async () => {
    const fixture = TestBed.createComponent(BankReleaseTenantsDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const textarea = el.querySelector('textarea') as HTMLTextAreaElement;
    const focusSpy = spyOn(textarea, 'focus');

    const component = fixture.componentInstance;
    component.revokeException({
      tenantUUID: 'env-1',
      allowed: true,
      reason: 'Homologation pilot',
    });
    fixture.detectChanges();

    expect(component.tenant()).toBe('env-1');
    expect(component.allowed()).toBeFalse();
    expect(component.reason()).toBe('');
    expect(focusSpy).toHaveBeenCalled();

    const alertText = el.querySelector('.crud-dialog-alert')?.textContent?.trim();
    expect(alertText).toContain(BANK_RELEASE_REVOKE_HINT);

    // Requires a reason before calling PUT.
    await component.apply();
    expect(apiSpy.put).not.toHaveBeenCalled();

    component.reason.set('Pilot ended');
    await component.apply();
    expect(apiSpy.put).toHaveBeenCalledWith(
      'system/pay/bank-partner-releases/inter_business/tenants',
      {
        tenantUUID: 'env-1',
        allowed: false,
        reason: 'Pilot ended',
      },
    );
  });
});
