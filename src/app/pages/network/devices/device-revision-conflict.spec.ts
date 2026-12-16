import { HttpErrorResponse } from '@angular/common/http';

import { ConnectionActions } from './device-connections';
import { deviceConfig, deviceErrorMessage } from './devices';

describe('Network device revision conflict', () => {
  it('translates the stale device revision of a save', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: {
        error: 'Network device unavailable or revision conflict',
        code: 'NETWORK_REVISION_CONFLICT',
      },
    });
    expect(deviceErrorMessage(error)).toBe('network.deviceRevisionConflict');
  });

  it('reloads the device revision after a credential change in the edit dialog', () => {
    const config = deviceConfig(
      false,
      () => true,
      (key) => key,
      () => undefined,
      {} as ConnectionActions,
      () => false,
      () => undefined,
    );
    expect(config.editRevisionField).toBe('revision');
    expect(
      config.fields.some((field) => field.key === 'revision' && field.source === 'NwdRevision'),
    ).toBeTrue();
  });

  it('leaves other device errors to the generic message', () => {
    const error = new HttpErrorResponse({ status: 409, error: { code: 'NETWORK_DUPLICATE' } });
    expect(deviceErrorMessage(error)).toBeNull();
  });
});
