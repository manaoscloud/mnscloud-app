import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HorizontalBarChartComponent, type HorizontalBarItem } from './horizontal-bar-chart';

describe('HorizontalBarChartComponent', () => {
  let fixture: ComponentFixture<HorizontalBarChartComponent>;

  function render(items: HorizontalBarItem[], emptyRoute: string | null = null) {
    fixture.componentRef.setInput('title', 'Receivables aging');
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('emptyLabel', 'No overdue titles.');
    fixture.componentRef.setInput('emptyRoute', emptyRoute);
    fixture.componentRef.setInput('emptyActionLabel', emptyRoute ? 'View receivables' : '');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HorizontalBarChartComponent, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(HorizontalBarChartComponent);
  });

  it('scales bars relative to the largest value and renders links when route is set', () => {
    const el = render([
      {
        key: '1-15',
        label: '1–15 days',
        translateLabel: false,
        value: 500,
        formattedValue: 'R$ 500,00',
        count: 2,
        formattedCount: '2',
        route: '/financial/receivables',
        queryParams: { status: 'overdue', aging: '1-15' },
        tone: 'chart-1',
      },
      {
        key: '31-60',
        label: '31–60 days',
        translateLabel: false,
        value: 1000,
        formattedValue: 'R$ 1.000,00',
        count: 1,
        formattedCount: '1',
        route: '/financial/receivables',
        queryParams: { status: 'overdue', aging: '31-60' },
        tone: 'danger',
      },
    ]);

    const rows = el.querySelectorAll('a.mns-hbar-row');
    expect(rows.length).toBe(2);
    expect((el.querySelectorAll('.mns-hbar-fill')[0] as HTMLElement).style.width).toBe('50%');
    expect((el.querySelectorAll('.mns-hbar-fill')[1] as HTMLElement).style.width).toBe('100%');
    expect(rows[1].getAttribute('href')).toContain('/financial/receivables');
    expect(rows[1].getAttribute('href')).toContain('aging=31-60');
  });

  it('shows empty state with optional link when all values are zero', () => {
    const el = render(
      [
        {
          key: '1-15',
          label: '1–15 days',
          translateLabel: false,
          value: 0,
          formattedValue: 'R$ 0,00',
          count: 0,
          formattedCount: '0',
        },
      ],
      '/financial/receivables',
    );
    expect(el.querySelector('.mns-hbar-list')).toBeNull();
    const emptyLink = el.querySelector('.empty-state a');
    expect(emptyLink?.getAttribute('href')).toBe('/financial/receivables');
  });
});
