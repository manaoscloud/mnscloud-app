import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { CashFlowChartComponent, type CashFlowPoint } from './cash-flow-chart';

describe('CashFlowChartComponent', () => {
  let fixture: ComponentFixture<CashFlowChartComponent>;

  const points: CashFlowPoint[] = [
    { bucket: '2026-10-01', inAmount: 1000, outAmount: 400, netAmount: 600 },
    { bucket: '2026-11-01', inAmount: 500, outAmount: 800, netAmount: -300 },
    { bucket: '2026-12-01', inAmount: 1500, outAmount: 1000, netAmount: 500 },
  ];

  function render(customPoints = points, granularity: 'day' | 'month' = 'month') {
    fixture.componentRef.setInput('title', 'Cash flow');
    fixture.componentRef.setInput('points', customPoints);
    fixture.componentRef.setInput('granularity', granularity);
    fixture.componentRef.setInput('language', 'en-US');
    fixture.componentRef.setInput('seriesLabels', {
      in: 'Received',
      out: 'Paid',
      net: 'Net',
    });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CashFlowChartComponent, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
    });
    fixture = TestBed.createComponent(CashFlowChartComponent);
  });

  it('renders grouped in/out bars and net polyline with negative yMin support', () => {
    const el = render();
    const component = fixture.componentInstance;

    expect(component.yMax()).toBe(2000);
    expect(component.yMin()).toBe(-500);
    expect(el.querySelectorAll('.mns-cashflow-bar-in').length).toBe(3);
    expect(el.querySelectorAll('.mns-cashflow-bar-out').length).toBe(3);
    expect(el.querySelector('polyline.mns-cashflow-net-line')).not.toBeNull();
    expect(el.querySelector('line.mns-cashflow-zero')).not.toBeNull();
    expect(el.querySelectorAll('.mns-trend-sr li').length).toBe(3);
  });

  it('shows tooltip on hover/focus and switches to accessible table alternative', () => {
    const el = render();
    const component = fixture.componentInstance;

    component.activeIndex.set(1);
    fixture.detectChanges();
    const tip = el.querySelector('.mns-trend-tooltip') as HTMLElement;
    expect(tip).not.toBeNull();
    expect(tip.textContent).toContain('-300');

    const toggle = el.querySelector('.mns-cashflow-toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();

    expect(el.querySelector('svg')).toBeNull();
    const table = el.querySelector('[role="table"]');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('[role="row"]').length).toBe(4);
  });

  it('renders horizon buttons and emits horizonChange when clicked', () => {
    fixture.componentRef.setInput('horizons', [30, 60, 90]);
    fixture.componentRef.setInput('horizon', 30);
    const el = render(points, 'day');

    const spy = jasmine.createSpy('horizonChange');
    fixture.componentInstance.horizonChange.subscribe(spy);

    const buttons = Array.from(el.querySelectorAll('.mns-cashflow-seg button')) as HTMLButtonElement[];
    expect(buttons.length).toBe(3);
    buttons[2].click();
    expect(spy).toHaveBeenCalledWith(90);
  });
});
