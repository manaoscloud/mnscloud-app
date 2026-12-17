import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import {
  FinancialForecastEntriesPage,
  financialForecastEntriesConfig,
} from './forecast-entries';

describe('FinancialForecastEntriesPage & config', () => {
  it('shows and requires until only when recurrence is monthly', () => {
    expect(financialForecastEntriesConfig.bulkDelete).toBeTrue();
    const untilField = financialForecastEntriesConfig.fields.find((f) => f.key === 'until')!;

    expect(untilField.hiddenWhen?.({ editing: false, values: { recurrence: 'none' } })).toBeTrue();
    expect(untilField.requiredWhen?.({ editing: false, values: { recurrence: 'none' } })).toBeFalse();
    expect(untilField.hiddenWhen?.({ editing: false, values: { recurrence: 'monthly' } })).toBeFalse();
    expect(untilField.requiredWhen?.({ editing: false, values: { recurrence: 'monthly' } })).toBeTrue();

    const cleared = financialForecastEntriesConfig.fieldChange?.('recurrence', 'none', {
      recurrence: 'none',
      until: '2027-01-01',
    });
    expect(cleared?.['until']).toBeNull();
  });

  it('maps payload with null until when one-time', () => {
    const payload = financialForecastEntriesConfig.payload?.(
      {
        description: 'Aluguel',
        direction: 'out',
        amount: 1500,
        date: '2026-12-05',
        recurrence: 'none',
        until: '2027-12-05',
        categoryUUID: 'cat-1',
        accountUUID: 'acc-1',
        status: 1,
      },
      false,
    );
    expect(payload).toEqual({
      description: 'Aluguel',
      direction: 'out',
      amount: 1500,
      date: '2026-12-05',
      recurrence: 'none',
      until: null,
      categoryUUID: 'cat-1',
      accountUUID: 'acc-1',
      status: 1,
    });
  });

  it('loads financial/forecast-entries on init', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });

    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: FinancialForecastEntriesPage,
        api,
        snackbar: jasmine.createSpyObj('SnackbarService', ['success', 'error', 'warning', 'info']),
      }),
    ).compileComponents();

    const fixture = TestBed.createComponent(FinancialForecastEntriesPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      api.get.calls.allArgs().some(([url]) => String(url).startsWith('financial/forecast-entries')),
    ).toBeTrue();
  });
});
