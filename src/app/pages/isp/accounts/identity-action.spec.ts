import type { ApiService } from '../../../services/api.service';
import type { ConfigurableCrudPageBase } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { ispAccountIdentityAction } from './identity-action';

const row = {
  IanUUID: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  IanKind: 'customer',
  IanRevision: '7',
  IanAnatelGrant: '123',
  IanHqIbgeCode: '2927408',
  RegCustomerRcuUUID: 'C1',
  RegWorkspaceRwkUUID: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  companyUUID: 'CO1',
  companyName: 'Provider SA',
  authenticationAccountUUID: 'AA1',
  authenticationAccountName: 'Provider auth',
};

describe('ISP account identity action', () => {
  function setup(
    options: {
      canEdit?: boolean;
      canReadGateways?: boolean;
      gatewaysResponse?: () => Promise<unknown>;
    } = {},
  ) {
    const scoped: Array<[string, string]> = [];
    const opened: Array<[string, string]> = [];
    const get = jasmine.createSpy('get').and.callFake(
      options.gatewaysResponse ??
        (() => Promise.resolve({ data: { items: [{ FgaUUID: 'G1' }], total: 1 } })),
    );
    const action = ispAccountIdentityAction({
      canEdit: () => options.canEdit ?? true,
      canReadGateways: () => options.canReadGateways ?? true,
      scopedApi: (accountUUID, workspaceUUID) => {
        scoped.push([accountUUID, workspaceUUID]);
        return { get } as unknown as ApiService;
      },
      openGatewayAccounts: (accountUUID, workspaceUUID) => {
        opened.push([accountUUID, workspaceUUID]);
      },
    });
    return { action, scoped, opened, get };
  }

  it('is offered only for customer accounts', () => {
    const { action } = setup();
    expect(action.visible?.(row)).toBe(true);
    expect(action.visible?.({ ...row, IanKind: 'internal' })).toBe(false);
    expect(setup({ canEdit: false }).action.visible?.(row)).toBe(false);
  });

  it('targets the identity endpoint with account and workspace scope', () => {
    const { action, scoped } = setup();
    const form = action.form!(row);
    expect(form.endpoint).toBe(`isp/accounts/${row.IanUUID}/identity`);
    expect(form.createMethod).toBe('put');
    expect(scoped).toEqual([[row.IanUUID, row.RegWorkspaceRwkUUID]]);
  });

  it('requires the issuer company for complete provider identity', () => {
    const form = setup().action.form!(row);
    const companyField = form.fields.find((field) => field.key === 'companyUUID');
    expect(companyField?.required).toBe(true);
  });

  it('submits the contract body with a string revision', () => {
    const form = setup().action.form!(row);
    expect(form.initialValues).toEqual(
      jasmine.objectContaining({ companyUUID: 'CO1', revision: '7' }),
    );
    expect(
      form.payload!({ ...form.initialValues, anatelGrant: ' 99 ', hqIbgeCode: '' }, false),
    ).toEqual({
      revision: '7',
      companyUUID: 'CO1',
      authenticationAccountUUID: 'AA1',
      anatelGrant: '99',
      hqIbgeCode: null,
    });
  });

  it('offers only customer Authentication accounts of the provider', () => {
    const form = setup().action.form!(row);
    const lookup = form.fields.find((f) => f.key === 'authenticationAccountUUID')!.remoteLookup!;
    expect(lookup.accept!({ AacKind: 'customer', RegCustomerRcuUUID: 'C1' })).toBe(true);
    expect(lookup.accept!({ AacKind: 'customer', RegCustomerRcuUUID: 'C2' })).toBe(false);
    expect(lookup.accept!({ AacKind: 'internal', RegCustomerRcuUUID: 'C1' })).toBe(false);
  });

  it('warns and links to Gateway accounts when the account workspace has no active gateway', async () => {
    const { action, get, opened } = setup({
      gatewaysResponse: () => Promise.resolve({ data: { items: [], total: 0 } }),
    });
    const form = action.form!(row);
    await Promise.resolve();
    expect(get).toHaveBeenCalledWith('financial/gateway-accounts?status=1&limit=1', {
      silent: true,
    });
    const notice = form.formNotice!();
    expect(notice?.tone).toBe('warning');
    expect(notice?.message).toBe('ispAccount.noGatewayWarning');
    expect(notice?.actionLabel).toBe('ispAccount.openGatewayAccounts');
    const host = {
      closeDialog: jasmine.createSpy('closeDialog'),
    } as unknown as ConfigurableCrudPageBase<any>;
    await notice!.onAction!(host);
    expect(host.closeDialog).toHaveBeenCalled();
    expect(opened).toEqual([[row.IanUUID, row.RegWorkspaceRwkUUID]]);
  });

  it('hides the warning when an active gateway account exists or check fails or lacks permission', async () => {
    const active = setup({
      gatewaysResponse: () => Promise.resolve({ data: { items: [{ FgaUUID: 'G1' }], total: 1 } }),
    });
    const activeForm = active.action.form!(row);
    await Promise.resolve();
    expect(activeForm.formNotice!()).toBeNull();

    const failed = setup({ gatewaysResponse: () => Promise.reject(new Error('network')) });
    const failedForm = failed.action.form!(row);
    await Promise.resolve();
    expect(failedForm.formNotice!()).toBeNull();

    const denied = setup({ canReadGateways: false });
    const deniedForm = denied.action.form!(row);
    await Promise.resolve();
    expect(denied.get).not.toHaveBeenCalled();
    expect(deniedForm.formNotice!()).toBeNull();
  });
});
