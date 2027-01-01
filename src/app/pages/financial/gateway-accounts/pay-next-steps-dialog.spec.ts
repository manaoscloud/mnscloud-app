import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ApiService } from '../../../services/api.service';
import {
  PayNextStepsDialogComponent,
  PayNextStepsDialogData,
  resolvePayNextStepsStatus,
} from './pay-next-steps-dialog';

async function setupDialog(data: PayNextStepsDialogData, apiGetResponse?: unknown) {
  const api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
  api.get.and.resolveTo(apiGetResponse ?? { data: { item: null } });
  const dialogRef = jasmine.createSpyObj<MatDialogRef<PayNextStepsDialogComponent>>('MatDialogRef', [
    'close',
  ]);

  await TestBed.configureTestingModule({
    imports: [
      PayNextStepsDialogComponent,
      TranslocoTestingModule.forRoot({ langs: { en: {} } }),
    ],
    providers: [
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: dialogRef },
      { provide: ApiService, useValue: api },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(PayNextStepsDialogComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    fixture,
    component: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    api,
    dialogRef,
  };
}

describe('PayNextStepsDialogComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('maps KYC statuses to translated labels', () => {
    expect(resolvePayNextStepsStatus('APPROVED').labelKey).toBe('Approved');
    expect(resolvePayNextStepsStatus('AWAITING_APPROVAL').labelKey).toBe('Pending analysis');
    expect(resolvePayNextStepsStatus('PENDING').labelKey).toBe('Documents pending');
    expect(resolvePayNextStepsStatus('AWAITING_APPROVAL', 'PENDING').labelKey).toBe(
      'Documents pending',
    );
    expect(resolvePayNextStepsStatus('REJECTED').labelKey).toBe('Rejected');
  });

  it('renders the title, status, three numbered steps, and genuine bank box', async () => {
    const { el, api } = await setupDialog({
      generalStatus: 'AWAITING_APPROVAL',
      documentationStatus: 'APPROVED',
    });

    expect(api.get).not.toHaveBeenCalled();
    expect(el.querySelector('h2')?.textContent).toContain('MNSCloud Pay: next steps');
    expect(el.querySelector('.status-chip')?.textContent?.trim()).toBe('enUS.Pending analysis');
    const steps = el.querySelectorAll('.next-steps-list li');
    expect(steps.length).toBe(3);
    expect(el.querySelector('.genuine-bank-box')?.textContent).toContain(
      'How to recognize the genuine bank',
    );
    expect(el.querySelector('mns-report-problem-button')).not.toBeNull();
  });

  it('loads subaccount status when opened without preloaded status', async () => {
    const { el, api } = await setupDialog(
      {},
      { data: { item: { PtsKycGeneralStatus: 'APPROVED', PtsKycDocumentationStatus: 'APPROVED' } } },
    );

    expect(api.get).toHaveBeenCalledOnceWith('financial/gateway-accounts/mnscloud-pay/subaccount');
    expect(el.querySelector('.status-chip')?.textContent?.trim()).toBe('enUS.Approved');
  });
});
