import {
  isPlanChangeInProgress,
  isResizeInProgressStatus,
  VPS_RESIZE_STALL_MS,
} from './change-plan-availability';

describe('isPlanChangeInProgress', () => {
  const now = Date.parse('2026-12-18T14:00:00Z');
  const old = new Date(now - VPS_RESIZE_STALL_MS - 1000).toISOString();
  const recent = new Date(now - 60_000).toISOString();

  it('is false when no change runs', () => {
    expect(isPlanChangeInProgress('active', null, now)).toBeFalse();
    expect(isPlanChangeInProgress('resize_failed', { status: 'failed' }, now)).toBeFalse();
  });

  it('blocks a recent running change', () => {
    expect(
      isPlanChangeInProgress('resizing', { status: 'resizing', requestedAt: recent }, now),
    ).toBeTrue();
    expect(
      isPlanChangeInProgress('active', { status: 'queued', requestedAt: recent }, now),
    ).toBeTrue();
  });

  it('recognizes queued and running resize statuses', () => {
    expect(isResizeInProgressStatus('queued')).toBeTrue();
    expect(isResizeInProgressStatus('RESIZING')).toBeTrue();
    expect(isResizeInProgressStatus('failed')).toBeFalse();
  });

  it('offers the action again for a stalled change when no operation identity is available', () => {
    expect(
      isPlanChangeInProgress('resizing', { status: 'resizing', requestedAt: old }, now),
    ).toBeFalse();
    expect(
      isPlanChangeInProgress('RESIZE_QUEUED', { status: 'queued', requestedAt: old }, now),
    ).toBeFalse();
  });

  it('keeps blocking without a valid request time', () => {
    expect(isPlanChangeInProgress('resizing', { status: 'resizing' }, now)).toBeTrue();
    expect(
      isPlanChangeInProgress('resizing', { status: 'resizing', requestedAt: 'x' }, now),
    ).toBeTrue();
  });
});
