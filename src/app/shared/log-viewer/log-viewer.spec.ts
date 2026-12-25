import { appendSearchPage, histogramToTrendPoints, LOG_ROW_CAP } from './log-viewer';
import { clampPageIndex } from '../crud/configurable-crud/configurable-crud-page-base';

describe('log viewer helpers', () => {
  it('maps histogram buckets to local-time trend labels', () => {
    const points = histogramToTrendPoints(
      [{ time: '2026-12-18T14:30:00.000Z', count: 3 }],
      '2026-12-18T10:00:00.000Z',
      '2026-12-18T11:00:00.000Z',
    );
    const date = new Date('2026-12-18T14:30:00.000Z');
    const expected = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    expect(points).toEqual([{ day: '2026-12-18', label: expected, values: { events: 3 } }]);
  });

  it('stops cursor accumulation when the API has no next cursor', () => {
    const result = appendSearchPage([{ id: 1 }], { items: [{ id: 2 }], nextCursor: null });
    expect(result.rows).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.nextCursor).toBeNull();
  });

  it('stops cursor accumulation at the 1000-row cap', () => {
    const result = appendSearchPage(
      Array.from({ length: LOG_ROW_CAP - 1 }, (_, id) => ({ id })),
      { items: [{ id: LOG_ROW_CAP }], nextCursor: 'next' },
    );
    expect(result.rows.length).toBe(LOG_ROW_CAP);
    expect(result.nextCursor).toBeNull();
  });

  it('resets a stale page when a new one-row search result arrives', () => {
    const rows = [{ id: 'new-search-event' }];
    const pageIndex = clampPageIndex(1, rows.length, 5);

    expect(pageIndex).toBe(0);
    expect(rows.slice(pageIndex * 5, pageIndex * 5 + 5)).toEqual(rows);
  });
});
