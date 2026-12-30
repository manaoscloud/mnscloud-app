import { BreakpointObserver } from '@angular/cdk/layout';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { CONFIGURABLE_CRUD_EMBEDDED } from '../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { configurableCrudTestingModule } from '../../../shared/crud/configurable-crud/configurable-crud-testing';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { credentialCollectionConfig } from '../network-credentials';
import {
  CREDENTIAL_WATCH_DELAYS_MS,
  NetworkDeviceCredentialsCollection,
} from './device-credentials';

const ENDPOINT = 'network/devices/D1/credentials';

class Lifetime implements DestroyRef {
  private callbacks = new Set<() => void>();
  destroyed = false;
  onDestroy(callback: () => void): () => void {
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }
  destroy(): void {
    this.destroyed = true;
    for (const callback of this.callbacks) callback();
  }
}

async function advance(ms: number): Promise<void> {
  jasmine.clock().tick(ms);
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

describe('Device credentials vault operation watch', () => {
  let api: jasmine.SpyObj<ApiService>;
  let changed: jasmine.Spy;
  let snack: jasmine.SpyObj<SnackbarService>;
  let lifetime: Lifetime;
  let states: string[];

  beforeEach(async () => {
    states = [];
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.callFake(async (endpoint: string) =>
      endpoint.includes('/operations/')
        ? ({ data: { operationState: states.shift() ?? 'success' } } as never)
        : ({ data: { items: [], total: 0 } } as never),
    );
    changed = jasmine.createSpy('changed');
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['info', 'success', 'error']);
    lifetime = new Lifetime();
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({
        page: NetworkDeviceCredentialsCollection,
        api,
        snackbar: snack,
        providers: [
          { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false }) } },
          {
            provide: CONFIGURABLE_CRUD_EMBEDDED,
            useValue: {
              config: credentialCollectionConfig(ENDPOINT, true),
              options: () => [],
              label: () => '',
              loading: () => false,
              deleteUrl: () => '',
              rowAdded: async () => undefined,
              changed,
              attach: () => () => undefined,
              lifetime,
            },
          },
        ],
      }),
    ).compileComponents();
    jasmine.clock().install();
  });

  afterEach(() => jasmine.clock().uninstall());

  function collection(): NetworkDeviceCredentialsCollection {
    return TestBed.createComponent(NetworkDeviceCredentialsCollection).componentInstance;
  }

  const receipt = { data: { credentialUUID: 'C1', operationUUID: 'O1', operationState: 'queued' } };

  it('reports the change to the device once the vault worker ends the operation', async () => {
    states = ['queued', 'running', 'success'];
    collection()['watchOperation'](receipt);
    await advance(2000);
    await advance(3000);
    expect(changed).not.toHaveBeenCalled();
    await advance(5000);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith(`${ENDPOINT}/C1/operations/O1`, { silent: true });
  });

  it('still reports after the credentials tab was destroyed', async () => {
    const fixture = TestBed.createComponent(NetworkDeviceCredentialsCollection);
    fixture.componentInstance['watchOperation'](receipt);
    fixture.destroy();
    await advance(2000);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('stops when the device page is gone', async () => {
    collection()['watchOperation'](receipt);
    lifetime.destroy();
    for (const delay of CREDENTIAL_WATCH_DELAYS_MS) await advance(delay);
    expect(changed).not.toHaveBeenCalled();
  });

  it('does not watch a receipt without a queued operation', async () => {
    collection()['watchOperation']({ data: { credentialUUID: 'C1', operationState: 'success' } });
    for (const delay of CREDENTIAL_WATCH_DELAYS_MS) await advance(delay);
    expect(api.get).not.toHaveBeenCalledWith(
      jasmine.stringMatching('/operations/'),
      jasmine.anything(),
    );
    expect(changed).not.toHaveBeenCalled();
  });

  it('refreshes the list once and warns when the watch gives up', async () => {
    states = Array(CREDENTIAL_WATCH_DELAYS_MS.length + 2).fill('running');
    collection()['watchOperation'](receipt);
    for (const delay of CREDENTIAL_WATCH_DELAYS_MS) await advance(delay);
    expect(changed).not.toHaveBeenCalled();
    expect(snack.info).toHaveBeenCalledTimes(1);
    expect(snack.info).toHaveBeenCalledWith(
      jasmine.stringMatching('network.credentialStillPending'),
    );
  });

  it('does not warn when the operation ends in time', async () => {
    states = ['success'];
    collection()['watchOperation'](receipt);
    await advance(2000);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(snack.info).not.toHaveBeenCalled();
  });
});
