import type { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { holdBatchesConfig } from './hold-batches';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

const grant =
  (...permissions: string[]) =>
  (permission: string) =>
    permissions.includes(permission);

const batchRow = (overrides: ConfigurableCrudRecord = {}): ConfigurableCrudRecord => ({
  IhbUUID: 'batch-1',
  IhbRevision: 1,
  IhbState: 'pending_approval',
  IhbRequestedByUsrUUID: USER_A,
  ...overrides,
});

function actionByKey(
  key: 'approve' | 'reject' | 'cancel',
  currentUserUUID: string,
  permissions: readonly string[],
) {
  const config = holdBatchesConfig({
    can: grant(...permissions),
    currentUserUUID: () => currentUserUUID,
    openDetail: async () => undefined,
  });
  const action = config.rowActions?.find((item) => item.key === key);
  if (!action) throw new Error(`Missing row action: ${key}`);
  return action;
}

describe('ISP hold batches row action visibility', () => {
  it('hides approve and reject for the requester own pending batch', () => {
    const perms = ['tenant.isp.subscriptions.bulk-approve', 'tenant.isp.subscriptions.bulk-block'];
    const ownBatch = batchRow({ IhbRequestedByUsrUUID: USER_A.toUpperCase() });

    expect(actionByKey('approve', USER_A, perms).visible!(ownBatch)).toBeFalse();
    expect(actionByKey('reject', USER_A, perms).visible!(ownBatch)).toBeFalse();
  });

  it('shows approve and reject for another user pending batch when bulk-approve is granted', () => {
    const perms = ['tenant.isp.subscriptions.bulk-approve'];
    const otherBatch = batchRow({ IhbRequestedByUsrUUID: USER_A });

    expect(actionByKey('approve', USER_B, perms).visible!(otherBatch)).toBeTrue();
    expect(actionByKey('reject', USER_B, perms).visible!(otherBatch)).toBeTrue();

    expect(
      actionByKey('approve', USER_B, ['tenant.isp.subscriptions.bulk-block']).visible!(otherBatch),
    ).toBeFalse();
    expect(
      actionByKey('reject', USER_B, ['tenant.isp.subscriptions.bulk-block']).visible!(otherBatch),
    ).toBeFalse();

    for (const state of ['approved', 'rejected', 'cancelled', 'expired', 'running', 'completed']) {
      const nonPending = batchRow({ IhbRequestedByUsrUUID: USER_A, IhbState: state });
      expect(actionByKey('approve', USER_B, perms).visible!(nonPending)).toBeFalse();
      expect(actionByKey('reject', USER_B, perms).visible!(nonPending)).toBeFalse();
    }
  });

  it('shows cancel on pending batches to the requester or a bulk-approve user even without bulk-block', () => {
    const row = batchRow({ IhbRequestedByUsrUUID: USER_A });

    // Requester can cancel their own pending batch.
    expect(
      actionByKey('cancel', USER_A, ['tenant.isp.subscriptions.bulk-block']).visible!(row),
    ).toBeTrue();
    expect(
      actionByKey('cancel', USER_A, ['tenant.isp.subscriptions.read']).visible!(row),
    ).toBeTrue();

    // Another user with only bulk-block cannot cancel someone else's batch.
    expect(
      actionByKey('cancel', USER_B, ['tenant.isp.subscriptions.bulk-block']).visible!(row),
    ).toBeFalse();

    // Another user with bulk-approve can cancel even without bulk-block.
    expect(
      actionByKey('cancel', USER_B, ['tenant.isp.subscriptions.bulk-approve']).visible!(row),
    ).toBeTrue();

    // Never visible once the batch is no longer pending approval.
    const approved = batchRow({ IhbRequestedByUsrUUID: USER_A, IhbState: 'approved' });
    expect(
      actionByKey('cancel', USER_A, ['tenant.isp.subscriptions.bulk-block']).visible!(approved),
    ).toBeFalse();
    expect(
      actionByKey('cancel', USER_B, ['tenant.isp.subscriptions.bulk-approve']).visible!(approved),
    ).toBeFalse();
  });
});
