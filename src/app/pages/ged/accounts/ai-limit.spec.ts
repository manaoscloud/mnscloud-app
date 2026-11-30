import { gedAccountAiLimitPayload, gedAccountAiMonthText } from './ai-limit';

describe('GED account AI limit', () => {
  it('formats spent and limit, or no limit', () => {
    const t = (key: string) => `[${key}]`;
    expect(gedAccountAiMonthText({ GacAiMonthSpentUsd: 1.5, GacAiMonthlyLimitUsd: 10 }, t)).toBe(
      '1.50 / 10.00',
    );
    expect(gedAccountAiMonthText({ GacAiMonthSpentUsd: null, GacAiMonthlyLimitUsd: null }, t)).toBe(
      '0.00 / [ged.aiLimit.none]',
    );
  });

  it('sends null for an empty limit and a number otherwise', () => {
    expect(gedAccountAiLimitPayload({ revision: 3, limitUsd: '' })).toEqual({
      revision: 3,
      limitUsd: null,
    });
    expect(gedAccountAiLimitPayload({ revision: 3, limitUsd: '25.5' })).toEqual({
      revision: 3,
      limitUsd: 25.5,
    });
    expect(gedAccountAiLimitPayload({ revision: 3, limitUsd: 0 })).toEqual({
      revision: 3,
      limitUsd: 0,
    });
  });
});
