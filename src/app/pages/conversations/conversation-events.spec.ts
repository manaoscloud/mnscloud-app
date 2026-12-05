import { DestroyRef } from '@angular/core';
import { ApiService } from '../../services/api.service';
import { ConversationChange, watchConversationChanges } from './conversation-events';

class FakeDestroyRef implements DestroyRef {
  private callbacks: (() => void)[] = [];
  destroyed = false;
  onDestroy(callback: () => void) {
    this.callbacks.push(callback);
    return () => undefined;
  }
  destroy() {
    this.destroyed = true;
    this.callbacks.forEach((callback) => callback());
  }
}

describe('watchConversationChanges', () => {
  it('starts from the current cursor, reports changes and follows the new cursor', async () => {
    const calls: string[] = [];
    const responses = [
      { data: { cursor: '10', items: [] } },
      { data: { cursor: '12', items: [{ ConversationCnvUUID: 'C1', kind: 'message' }] } },
    ];
    const destroy = new FakeDestroyRef();
    const api = {
      get: (endpoint: string) => {
        calls.push(endpoint);
        const next = responses.shift();
        return next ? Promise.resolve(next) : new Promise(() => undefined);
      },
    } as unknown as ApiService;
    const seen: ConversationChange[][] = [];
    watchConversationChanges(api, destroy, (changes) => seen.push(changes));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls.slice(0, 3)).toEqual([
      'conversations/events',
      'conversations/events?after=10&wait=25',
      'conversations/events?after=12&wait=25',
    ]);
    expect(seen).toEqual([[{ ConversationCnvUUID: 'C1', kind: 'message' }]]);
    destroy.destroy();
  });
  for (const withCallback of [true, false]) {
    it(`follows the resync cursor ${withCallback ? 'with' : 'without'} a callback`, async () => {
      const destroy = new FakeDestroyRef();
      const onResync = jasmine.createSpy('onResync');
      const onChange = jasmine.createSpy('onChange');
      const get = jasmine.createSpy('get').and.returnValues(
        Promise.resolve({ data: { cursor: '10', items: [] } }),
        Promise.resolve({ data: { cursor: '50', items: [], resync: true } }),
        Promise.resolve({ data: { cursor: '51', items: [], resync: false } }),
        new Promise(() => undefined),
      );
      watchConversationChanges(
        { get } as unknown as ApiService,
        destroy,
        onChange,
        withCallback ? onResync : undefined,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onResync).toHaveBeenCalledTimes(withCallback ? 1 : 0);
      expect(onChange).not.toHaveBeenCalled();
      expect(get.calls.allArgs().map(([endpoint]) => endpoint)).toEqual([
        'conversations/events',
        'conversations/events?after=10&wait=25',
        'conversations/events?after=50&wait=25',
        'conversations/events?after=51&wait=25',
      ]);
      destroy.destroy();
    });
  }

  it('ignores a resync response received after destruction', async () => {
    const destroy = new FakeDestroyRef();
    const onResync = jasmine.createSpy('onResync');
    const get = jasmine.createSpy('get').and.resolveTo({
      data: { cursor: '50', items: [], resync: true },
    });
    watchConversationChanges({ get } as unknown as ApiService, destroy, () => {}, onResync);
    destroy.destroy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onResync).not.toHaveBeenCalled();
    expect(get).toHaveBeenCalledTimes(1);
  });

});
