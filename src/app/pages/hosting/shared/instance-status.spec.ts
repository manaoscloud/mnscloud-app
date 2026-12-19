import { instanceStatus } from './instance-status';

describe('Hosting instance status', () => {
  it('shows the customer collection hold over the provider state', () => {
    expect(instanceStatus('running', null, 'STOP_PENDING').label).toBe(
      'hostingInstanceStatus.customerStopping',
    );
    expect(instanceStatus('off', null, 'STOPPED').label).toBe(
      'hostingInstanceStatus.customerStopped',
    );
    expect(instanceStatus('off', null, 'START_PENDING').label).toBe(
      'hostingInstanceStatus.customerStarting',
    );
  });

  it('keeps the platform collection hold first', () => {
    expect(instanceStatus('off', 'STOPPED', 'STOPPED').label).toBe(
      'hostingInstanceStatus.billingStopped',
    );
  });

  it('falls back to the provider state without a hold', () => {
    expect(instanceStatus('active', null, null).label).toBe('hostingInstanceStatus.running');
  });

  it('labels resize states as an in-progress plan change', () => {
    expect(instanceStatus('resizing').label).toBe('hostingInstanceStatus.resizing');
    expect(instanceStatus('resize_queued').chipClass).toBe('chip-running');
  });
});
