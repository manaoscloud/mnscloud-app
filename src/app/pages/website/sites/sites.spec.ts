import {
  websiteSiteResaleActions,
  websiteSitePayload,
  websiteSitesConfig,
} from './sites';

describe('Website sites resale UI', () => {
  it('keeps internal creation unchanged and adds customer data only when selected', () => {
    const values = {
      name: 'Store',
      defaultLocale: 'pt-BR',
      locales: ['pt-BR'],
      segment: 'generic',
      themeDomainUUID: '',
      customerUUID: '',
      notes: 'internal note',
    };
    expect(websiteSitePayload(values, false)).not.toEqual(
      jasmine.objectContaining({ customerUUID: jasmine.anything(), notes: jasmine.anything() }),
    );
    expect(websiteSitePayload({ ...values, customerUUID: 'c-1', notes: 'sale' }, false)).toEqual(
      jasmine.objectContaining({ customerUUID: 'c-1', notes: 'sale' }),
    );
  });

  it('exposes kind and customer columns and revision-aware resale actions', () => {
    const config = websiteSitesConfig();
    expect(config.columns.map((column) => column.id)).toEqual(
      jasmine.arrayContaining(['kind', 'customer']),
    );
    const actions = websiteSiteResaleActions({
      siteUUID: 's-1',
      revision: 7,
      kind: 'customer',
      portalEnabled: 1,
      customerUUID: 'c-1',
    });
    expect(actions.map((action) => action.key)).toEqual(['customer', 'portal', 'notes']);
    expect(actions[1].form?.({})?.initialValues).toEqual({ enabled: true, revision: 7 });
    expect(actions[0].form?.({})?.initialValues).toEqual({
      customerUUID: 'c-1',
      revision: 7,
    });
    expect(actions[2].form?.({})?.initialValues).toEqual({ notes: '', revision: 7 });
  });

  it('filters the resale account tab to customer sites at its dedicated route', () => {
    const resale = websiteSitesConfig(true);
    expect(resale.listQuery).toEqual({ kind: 'customer' });
  });
});
