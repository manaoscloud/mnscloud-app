import {
  OVERRIDE_REASON_MIN,
  buildTrustUnlockPayload,
  isTrustUnlockReasonInvalid,
} from './trust-unlock-dialog';

describe('ISP trust unlock override validation and payload', () => {
  it('allows an empty or short reason when override is not enabled and omits override', () => {
    expect(isTrustUnlockReasonInvalid('', false)).toBeFalse();
    expect(isTrustUnlockReasonInvalid('short', false)).toBeFalse();
    expect(buildTrustUnlockPayload('   ', false)).toEqual({ reason: null });
    expect(buildTrustUnlockPayload('  payment promised  ', false)).toEqual({
      reason: 'payment promised',
    });
  });

  it('requires a trimmed reason of at least 10 characters when override is enabled', () => {
    expect(OVERRIDE_REASON_MIN).toBe(10);
    expect(isTrustUnlockReasonInvalid('', true)).toBeTrue();
    expect(isTrustUnlockReasonInvalid('         ', true)).toBeTrue();
    expect(isTrustUnlockReasonInvalid('123456789', true)).toBeTrue();
    expect(isTrustUnlockReasonInvalid('   123456789   ', true)).toBeTrue();
    expect(isTrustUnlockReasonInvalid('1234567890', true)).toBeFalse();
    expect(isTrustUnlockReasonInvalid('  N2 supervisor exception  ', true)).toBeFalse();
  });

  it('sends override: true and the trimmed reason when override is enabled', () => {
    expect(buildTrustUnlockPayload('  N2 supervisor exception  ', true)).toEqual({
      reason: 'N2 supervisor exception',
      override: true,
    });
  });
});
