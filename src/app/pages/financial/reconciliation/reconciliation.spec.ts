import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { FinancialReconciliationPage } from './reconciliation';

describe('FinancialReconciliationPage', () => {
  async function setup() {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    const dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);

    api.get.and.callFake((async (url: string) => {
      if (url.startsWith('financial/accounts')) {
        return {
          data: {
            items: [
              { FacUUID: 'acc-1', FacName: 'Banco Principal', FacIsDefault: 1 },
              { FacUUID: 'acc-2', FacName: 'Caixa', FacIsDefault: 0 },
            ],
          },
        };
      }
      if (url.startsWith('financial/statement-lines')) {
        return {
          data: {
            items: [
              {
                FslUUID: 'line-1',
                FinAccountFacUUID: 'acc-1',
                FslPostedDate: '2026-12-10',
                FslAmount: 150.0,
                FslMemo: 'PIX RECEBIDO',
                FslType: 'CREDIT',
                FslStatus: 'unmatched',
                SuggestedFstUUID: 'fst-1',
                SuggestedTitleDescription: 'Mensalidade #101',
              },
            ],
          },
        };
      }
      return { data: { items: [] } };
    }) as never);

    api.post.and.callFake((async (url: string) => {
      if (url === 'financial/statements/preview') {
        return {
          data: {
            fileName: 'extrato.ofx',
            periodFrom: '2026-12-01',
            periodTo: '2026-12-15',
            lines: [
              {
                fitId: 'fit-1',
                postedDate: '2026-12-10',
                amount: 150,
                memo: 'PIX RECEBIDO',
                type: 'CREDIT',
              },
            ],
            total: 1,
          },
        };
      }
      return { data: {} };
    }) as never);

    await TestBed.configureTestingModule({
      imports: [
        FinancialReconciliationPage,
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: SnackbarService, useValue: snack },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FinancialReconciliationPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, api, snack, dialog, page: fixture.componentInstance };
  }

  it('loads default account and statement lines on init', async () => {
    const { api, page } = await setup();
    expect(page.selectedAccountUUID()).toBe('acc-1');
    expect(page.lines().length).toBe(1);
    expect(
      api.get.calls
        .allArgs()
        .some(([u]) => String(u).includes('financial/statement-lines?accountUUID=acc-1')),
    ).toBeTrue();
  });

  it('previews OFX file, opens preview dialog, and reloads lines after import', async () => {
    const { api, dialog, snack, page } = await setup();
    dialog.open.and.returnValue({
      afterClosed: () =>
        of({
          FsiUUID: 'fsi-1',
          FsiLineCount: 1,
          FsiDuplicateCount: 0,
          FsiPeriodFrom: '2026-12-01',
          FsiPeriodTo: '2026-12-15',
        }),
    } as MatDialogRef<unknown, unknown>);

    const file = new File(['<OFX></OFX>'], 'extrato.ofx', { type: 'application/x-ofx' });
    await page.previewAndImportFile(file);

    expect(
      api.post.calls.allArgs().some(([u]) => u === 'financial/statements/preview'),
    ).toBeTrue();
    expect(dialog.open).toHaveBeenCalled();
    expect(snack.success).toHaveBeenCalled();
  });

  it('matches suggested settlement, unmatches, and ignores lines', async () => {
    const { api, page } = await setup();
    const line = page.lines()[0];

    await page.matchSuggested(line);
    expect(api.post).toHaveBeenCalledWith('financial/statement-lines/line-1/match', {
      settlementUUID: 'fst-1',
    });

    await page.unmatchLine(line);
    expect(api.post).toHaveBeenCalledWith('financial/statement-lines/line-1/unmatch', {});

    await page.setIgnored(line, 1);
    expect(api.post).toHaveBeenCalledWith('financial/statement-lines/line-1/ignore', {
      ignored: 1,
    });
  });
});
