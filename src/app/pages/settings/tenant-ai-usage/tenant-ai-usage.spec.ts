import { tenantAiUsageSummaryItems } from './tenant-ai-usage';

describe('tenant AI usage summary', () => {
  it('shows platform calls, own-key calls and failures of GET ai/usage/summary', () => {
    const items = tenantAiUsageSummaryItems({
      days: 30,
      totals: { calls: 12, errors: 2 },
      bySource: { platform: { calls: 9, errors: 1 }, tenant: { calls: 3, errors: 1 } },
    });
    expect(items.map((item) => [item.key, item.value])).toEqual([
      ['platform', 9],
      ['tenant', 3],
      ['errors', 2],
    ]);
    expect(items[2].chipClass).toBe('chip-failed');
  });
  it('shows nothing without a summary', () => {
    expect(tenantAiUsageSummaryItems(null)).toEqual([]);
  });
});
