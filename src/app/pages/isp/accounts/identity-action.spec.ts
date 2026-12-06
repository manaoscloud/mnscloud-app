import { ispAccountIdentityAction } from './identity-action';

const row = {
  IanUUID: 'A1',
  IanKind: 'customer',
  IanRevision: '7',
  IanAnatelGrant: '123',
  IanHqIbgeCode: '2927408',
  RegCustomerRcuUUID: 'C1',
  RegWorkspaceRwkUUID: 'W1',
  companyUUID: 'CO1',
  companyName: 'Provider SA',
  authenticationAccountUUID: 'AA1',
  authenticationAccountName: 'Provider auth',
};

describe('ISP account identity action', () => {
  const scoped: string[] = [];
  const action = ispAccountIdentityAction(
    () => true,
    (workspace) => {
      scoped.push(workspace);
      return {} as never;
    },
  );
  const form = action.form!(row);

  it('is offered only for customer accounts', () => {
    expect(action.visible?.(row)).toBe(true);
    expect(action.visible?.({ ...row, IanKind: 'internal' })).toBe(false);
    expect(ispAccountIdentityAction(() => false, () => ({}) as never).visible?.(row)).toBe(false);
  });

  it('targets the identity endpoint with the account workspace scope', () => {
    expect(form.endpoint).toBe('isp/accounts/A1/identity');
    expect(form.createMethod).toBe('put');
    expect(scoped).toEqual(['W1']);
  });

  it('submits the contract body with a string revision', () => {
    expect(form.initialValues).toEqual(jasmine.objectContaining({ companyUUID: 'CO1', revision: '7' }));
    expect(
      form.payload!(
        { ...form.initialValues, anatelGrant: ' 99 ', hqIbgeCode: '' },
        false,
      ),
    ).toEqual({
      revision: '7',
      companyUUID: 'CO1',
      authenticationAccountUUID: 'AA1',
      anatelGrant: '99',
      hqIbgeCode: null,
    });
  });

  it('offers only customer Authentication accounts of the provider', () => {
    const lookup = form.fields.find((f) => f.key === 'authenticationAccountUUID')!.remoteLookup!;
    expect(lookup.accept!({ AacKind: 'customer', RegCustomerRcuUUID: 'C1' })).toBe(true);
    expect(lookup.accept!({ AacKind: 'customer', RegCustomerRcuUUID: 'C2' })).toBe(false);
    expect(lookup.accept!({ AacKind: 'internal', RegCustomerRcuUUID: 'C1' })).toBe(false);
  });
});
