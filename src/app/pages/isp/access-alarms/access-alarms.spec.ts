import { parseAlarmSummary } from './access-alarms';

describe('ISP access alarms summary parser', () => {
  it('sums active critical and warning counts from data.item.counts', () => {
    expect(
      parseAlarmSummary({
        data: {
          item: { counts: [
            { kind: 'los', severity: 'critical', count: 3 },
            { kind: 'missing_onu', severity: 'critical', count: 2 },
            { kind: 'low_signal', severity: 'critical', count: 1 },
            { kind: 'dying_gasp', severity: 'warning', count: 4 },
            { kind: 'orphan_onu', severity: 'warning', count: 2 },
          ] },
        },
      }),
    ).toEqual({ critical: 6, warning: 6 });
  });

  it('returns zeros when data.item.counts is empty or absent and ignores unpinned shapes', () => {
    expect(parseAlarmSummary({ data: { item: { counts: [] } } })).toEqual({ critical: 0, warning: 0 });
    expect(parseAlarmSummary({ data: { openCritical: 5, openWarning: 3 } })).toEqual({
      critical: 0,
      warning: 0,
    });
    expect(parseAlarmSummary({ data: { bySeverity: { critical: 4, warning: 2 } } })).toEqual({
      critical: 0,
      warning: 0,
    });
    expect(parseAlarmSummary(null)).toEqual({ critical: 0, warning: 0 });
  });
});
