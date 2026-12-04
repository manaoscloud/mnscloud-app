import { remoteLookupParameters } from './remote-lookup-parameters';

describe('Remote lookup parameter mapping', () => {
  it('keeps ordinary parent bindings unchanged', () => {
    expect(remoteLookupParameters({ vendorUUID: 'vendor' }, { vendor: 'a&b' })).toEqual({
      ready: true,
      query: 'vendorUUID=a%26b',
    });
  });

  it('waits for a mapped parent and encodes each mapped parameter', () => {
    const map = (parameter: string, value: unknown) => (value ? `${parameter}:${value}` : '');
    expect(remoteLookupParameters({ id: 'parent' }, {}, map).ready).toBeFalse();
    expect(remoteLookupParameters({ id: 'parent' }, { parent: 'uuid' }, map)).toEqual({
      ready: true,
      query: 'id=id%3Auuid',
    });
  });
});
