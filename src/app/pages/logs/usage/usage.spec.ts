import { fillUsageTrend } from './usage';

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
