import {
  diagnoseErrorKey,
  downCauseLabel,
  parseAccessDiagnosis,
  parseSignalHistory,
} from './access-service-assurance';

describe('ISP access assurance helpers', () => {
  describe('diagnoseErrorKey', () => {
    it('maps out-of-budget gateway codes', () => {
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_NO_CREDIT' } })).toBe(
        'isp.access.diagnoseOutOfBudget',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_BILLING_UNAVAILABLE' } })).toBe(
        'isp.access.diagnoseOutOfBudget',
      );
    });

    it('maps disabled/not-configured gateway codes', () => {
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_NOT_ENTITLED' } })).toBe(
        'isp.access.diagnoseDisabled',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_NOT_CONFIGURED' } })).toBe(
        'isp.access.diagnoseDisabled',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_TENANT_NOT_CONFIGURED' } })).toBe(
        'isp.access.diagnoseDisabled',
      );
    });

    it('maps rate-limit gateway codes', () => {
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_RATE_LIMIT' } })).toBe(
        'isp.access.diagnoseRateLimited',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_TENANT_RATE_LIMIT' } })).toBe(
        'isp.access.diagnoseRateLimited',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_TENANT_TEST_LIMIT' } })).toBe(
        'isp.access.diagnoseRateLimited',
      );
    });

    it('maps rejected/invalid-output gateway codes', () => {
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_OUTPUT_REJECTED' } })).toBe(
        'isp.access.diagnoseRejected',
      );
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_INVALID_OUTPUT' } })).toBe(
        'isp.access.diagnoseRejected',
      );
    });

    it('falls back to Unavailable for unknown or missing codes and ignores raw status/text', () => {
      expect(diagnoseErrorKey({ status: 409, error: { code: 'AI_SOMETHING_ELSE' } })).toBe(
        'isp.access.diagnoseUnavailable',
      );
      expect(
        diagnoseErrorKey({
          status: 402,
          error: { error: 'out of credit', detail: 'quota exceeded', message: 'rate limit' },
        }),
      ).toBe('isp.access.diagnoseUnavailable');
      expect(diagnoseErrorKey(null)).toBe('isp.access.diagnoseUnavailable');
    });
  });

  describe('parseSignalHistory', () => {
    it('reads data.item.buckets and data.item.downEvents and multiplies onlineRatio by 100', () => {
      const parsed = parseSignalHistory({
        data: {
          item: {
            buckets: [
              {
                bucketEpoch: 1700000000,
                rxAvg: -21.5,
                rxMin: -22.1,
                rxMax: -20.8,
                txAvg: 2.3,
                onlineRatio: 0.955,
              },
              {
                bucketEpoch: 1700003600,
                rxAvg: null,
                rxMin: null,
                rxMax: null,
                txAvg: null,
                onlineRatio: 0,
              },
              {
                bucketEpoch: 1700007200,
                rxAvg: -19.0,
                rxMin: -19.0,
                rxMax: -19.0,
                txAvg: 2.1,
                onlineRatio: 1,
              },
            ],
            downEvents: [
              { observedAt: '2026-12-07T01:00:00Z', downCause: 'los' },
              { observedAt: '2026-12-07T02:00:00Z', downCause: 'rogue_onu' },
            ],
          },
        },
      });

      expect(parsed.points.filter((p) => p.metricKey === 'isp.signal.rx_power')).toEqual([
        jasmine.objectContaining({
          bucketEpoch: 1700000000,
          average: -21.5,
          minimum: -22.1,
          maximum: -20.8,
          unit: 'dBm',
        }),
        jasmine.objectContaining({
          bucketEpoch: 1700007200,
          average: -19,
          minimum: -19,
          maximum: -19,
          unit: 'dBm',
        }),
      ]);

      expect(parsed.points.filter((p) => p.metricKey === 'isp.signal.tx_power')).toEqual([
        jasmine.objectContaining({ bucketEpoch: 1700000000, average: 2.3, unit: 'dBm' }),
        jasmine.objectContaining({ bucketEpoch: 1700007200, average: 2.1, unit: 'dBm' }),
      ]);

      expect(parsed.points.filter((p) => p.metricKey === 'isp.signal.online_ratio')).toEqual([
        jasmine.objectContaining({ bucketEpoch: 1700000000, average: 95.5, unit: 'percent' }),
        jasmine.objectContaining({ bucketEpoch: 1700003600, average: 0, unit: 'percent' }),
        jasmine.objectContaining({ bucketEpoch: 1700007200, average: 100, unit: 'percent' }),
      ]);

      expect(parsed.downEvents).toEqual([
        {
          key: '2026-12-07T01:00:00Z:los:0',
          observedAt: '2026-12-07T01:00:00Z',
          downCause: 'los',
        },
        {
          key: '2026-12-07T02:00:00Z:rogue_onu:1',
          observedAt: '2026-12-07T02:00:00Z',
          downCause: 'rogue_onu',
        },
      ]);
    });

    it('returns empty arrays when the response does not match the pinned data.item shape', () => {
      const parsed = parseSignalHistory({
        data: {
          buckets: [{ bucketEpoch: 1700000000, rxAvg: -20, onlineRatio: 1 }],
          downEvents: [{ observedAt: '2026-12-07T01:00:00Z', downCause: 'los' }],
        },
      });
      expect(parsed).toEqual({ points: [], downEvents: [] });
    });
  });

  describe('parseAccessDiagnosis', () => {
    it('reads the pinned data.item shape and normalizes fields', () => {
      expect(
        parseAccessDiagnosis({
          data: {
            item: {
              summary: 'ONU sem sinal óptico.',
              likelyCause: 'no_signal',
              steps: ['1', '2', '3', '4', '5', '6'],
              confidence: 'high',
            },
          },
        }),
      ).toEqual({
        summary: 'ONU sem sinal óptico.',
        likelyCause: 'no_signal',
        steps: ['1', '2', '3', '4', '5'],
        confidence: 'high',
      });
    });

    it('defaults unknown causes and confidences safely', () => {
      expect(
        parseAccessDiagnosis({
          data: { item: { summary: ' ', likelyCause: 'invented', confidence: 'certain', steps: [] } },
        }),
      ).toEqual({
        summary: '',
        likelyCause: 'unknown',
        steps: [],
        confidence: 'low',
      });
    });
  });

  describe('downCauseLabel', () => {
    const dict: Record<string, string> = {
      'isp.access.downCause.los': 'LOS (perda de sinal)',
      'isp.access.downCause.dying_gasp': 'Queda de energia (dying gasp)',
      'isp.access.downCause.offline': 'Offline',
      'isp.access.downCause.other': 'Outra causa',
    };
    const t = (key: string) => dict[key] ?? key;

    it('translates known down causes and formats unknown codes with the translated prefix', () => {
      expect(downCauseLabel('LOS', t)).toBe('LOS (perda de sinal)');
      expect(downCauseLabel('dying_gasp', t)).toBe('Queda de energia (dying gasp)');
      expect(downCauseLabel('power_off', t)).toBe('Queda de energia (dying gasp)');
      expect(downCauseLabel('offline', t)).toBe('Offline');
      expect(downCauseLabel('rogue_onu', t)).toBe('Outra causa (rogue_onu)');
      expect(downCauseLabel('', t)).toBe('-');
      expect(downCauseLabel(null, t)).toBe('-');
    });
  });
});
