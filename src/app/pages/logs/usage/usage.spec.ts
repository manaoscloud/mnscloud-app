import { costModelHasRate, fillUsageTrend, hasResourceError, normalizeCostModel } from './usage';
import { isoToLocalDateTime, localDateTimeToIso } from './rates';

describe('Logs usage trend', () => {
  it('fills missing days with zero values', () => {
    const points = fillUsageTrend(
      [{ day: '2027-01-01', tier: '30d', bytes: 2_000_000_000, events: 4 }],
      '2027-01-01',
      '2027-01-03',
      false,
    );

    expect(points.map((point) => point.day)).toEqual(['2027-01-01', '2027-01-02', '2027-01-03']);
    expect(points.map((point) => point.values['total'])).toEqual([2, 0, 0]);
  });

  it('keeps total and per-tier series separate when requested', () => {
    const points = fillUsageTrend(
      [
        { day: '2027-01-01', tier: '7d', bytes: 1_000_000_000, events: 1 },
        { day: '2027-01-01', tier: '30d', bytes: 2_000_000_000, events: 2 },
      ],
      '2027-01-01',
      '2027-01-01',
      true,
    );

    expect(points[0].values).toEqual({ total: 3, '7d': 1, '30d': 2 });
  });
});

describe('Logs cost model', () => {
  it('maps the API array into one row per retention tier', () => {
    const rows = normalizeCostModel([
      {
        tier: '30d',
        cpuSecondsPerGB: 2.5,
        physicalBytesPerGB: 3,
        costPerGB: 0.12,
        windowStart: '2026-12-01T00:00:00Z',
        windowEnd: '2026-12-31T00:00:00Z',
      },
      { tier: '90d', cpuSecondsPerGB: 4, physicalBytesPerGB: 5, costPerGB: null },
    ]);

    expect(rows).toEqual([
      jasmine.objectContaining({ tier: '30d', cpuSecondsPerGB: 2.5, costPerGB: 0.12 }),
      jasmine.objectContaining({ tier: '90d', physicalBytesPerGB: 5, costPerGB: null }),
    ]);
  });

  it('shows no-rate state for an empty model or rows with null cost fields', () => {
    expect(costModelHasRate(normalizeCostModel([]))).toBeFalse();
    expect(
      costModelHasRate(normalizeCostModel([{ tier: '7d', cpuSecondsPerGB: 1, costPerGB: null }])),
    ).toBeFalse();
    expect(
      costModelHasRate(normalizeCostModel([{ tier: '7d', costPerGB: 0.1, currency: 'BRL' }])),
    ).toBeTrue();
  });

  it('keeps request failures distinct from the no-rate state', () => {
    expect(hasResourceError(new Error('request failed'))).toBeTrue();
    expect(hasResourceError(null)).toBeFalse();
    expect(costModelHasRate([])).toBeFalse();
  });
});

describe('Logs cost rates', () => {
  it('converts API UTC instants to local datetime-local values and back to ISO', () => {
    const local = isoToLocalDateTime('2027-01-01T12:34:56.000Z');
    expect(local).toMatch(/^2027-01-01T\d{2}:34$/);
    expect(localDateTimeToIso(local)).toMatch(/^2027-01-01T\d{2}:34:00\.000Z$/);
  });

  it('maps empty datetime-local values to nullable API fields', () => {
    expect(localDateTimeToIso('')).toBeNull();
    expect(isoToLocalDateTime(null)).toBe('');
  });
});
