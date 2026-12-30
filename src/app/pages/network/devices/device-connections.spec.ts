import { ApiService } from '../../../services/api.service';
import {
  CONNECTION_REASON_OPTIONS,
  ConnectionViewerDeps,
  accessTestCredentialBlock,
  connectionReasonKey,
  runAccessTest,
} from './device-connections';

function deps(api: Partial<ApiService>): ConnectionViewerDeps {
  return {
    api: api as ApiService,
    dialog: null as never,
    base: 'network',
    canReadRecordings: false,
  };
}

describe('device access test helpers', () => {
  it('maps every known failure code to a reason key and leaves unknown codes raw', () => {
    expect(CONNECTION_REASON_OPTIONS.length).toBe(10);
    expect(connectionReasonKey('connect_timeout')).toBe(
      'network.connection.reason.connect_timeout',
    );
    expect(connectionReasonKey('something_new')).toBe('');
    expect(connectionReasonKey(null)).toBe('');
  });

  it('asks for handled errors so only the translated toast appears', async () => {
    const post = jasmine.createSpy('post').and.resolveTo({});
    await runAccessTest(deps({ post } as never), 'D1');
    expect(post).toHaveBeenCalledWith(
      'network/devices/D1/access-test',
      {},
      { handledErrors: true },
    );
  });

  describe('credential pre-check', () => {
    const block = (items: unknown[] | Error) =>
      accessTestCredentialBlock(
        deps({
          get: () =>
            items instanceof Error ? Promise.reject(items) : Promise.resolve({ data: { items } }),
        } as never),
        'D1',
      );

    it('lets the test run with a stored credential', async () => {
      expect(await block([{ NwcState: 'stored', OperationState: 'success' }])).toBeNull();
    });

    it('waits while the vault worker still owns the value', async () => {
      expect(await block([{ NwcState: 'pending', OperationState: 'queued' }])).toEqual({
        key: 'network.accessTest.credentialPending',
      });
    });

    it('names the code of a failed write', async () => {
      expect(
        await block([{ NwcState: 'failed', OperationState: 'failed', OperationErrorCode: 'X1' }]),
      ).toEqual({ key: 'network.accessTest.credentialFailed', params: { code: 'X1' } });
    });

    it('asks for a credential when there is none', async () => {
      expect(await block([])).toEqual({ key: 'network.console.error.credentialRequired' });
    });

    it('runs the test as before when the list cannot be read', async () => {
      expect(await block(new Error('down'))).toBeNull();
    });
  });
});
