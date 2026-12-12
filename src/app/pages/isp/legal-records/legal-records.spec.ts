import {
  LegalRecordQueryResult,
  legalRecordEvidenceKey,
  legalRecordTitleKey,
} from './legal-records';

function result(partial: Partial<LegalRecordQueryResult>): LegalRecordQueryResult {
  return {
    found: false,
    resolvedIpType: 'public_direct',
    targetPublicIp: '203.0.113.10',
    targetPort: 2048,
    targetTimestamp: '2026-11-01 11:00:00',
    audit: {
      uuid: 'a',
      queriedAt: '2026-11-02',
      courtDocumentNumber: 'OF-1',
      reason: 'r',
      exportHash: 'h',
    },
    ...partial,
  };
}

describe('legal record result helpers', () => {
  it('titles identified, ambiguous and not found results', () => {
    expect(legalRecordTitleKey(result({ found: true }))).toBe('isp.legalRecords.foundTitle');
    expect(legalRecordTitleKey(result({ ambiguous: true, candidateCount: 2 }))).toBe(
      'isp.legalRecords.ambiguousTitle',
    );
    expect(legalRecordTitleKey(result({}))).toBe('isp.legalRecords.notFoundTitle');
  });

  it('labels session and static evidence and hides missing evidence', () => {
    expect(legalRecordEvidenceKey(result({ evidence: { kind: 'session', sessions: [] } }))).toBe(
      'isp.legalRecords.evidenceSession',
    );
    expect(
      legalRecordEvidenceKey(
        result({ evidence: { kind: 'current_static_assignment', sessions: [] } }),
      ),
    ).toBe('isp.legalRecords.evidenceStatic');
    expect(legalRecordEvidenceKey(result({ evidence: null }))).toBeNull();
  });
});
