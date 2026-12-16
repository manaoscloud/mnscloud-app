import { RESALE_ACCOUNT_MODULES, resaleAccountsRoute } from './resale-account-modules';

describe('resale account modules', () => {
  it('registers Website in the resale tab and route', () => {
    const website = RESALE_ACCOUNT_MODULES.find((module) => module.code === 'website');
    expect(website).toEqual(
      jasmine.objectContaining({
        code: 'website',
        label: 'nav.website',
        entitlementCode: 'module.website.*',
      }),
    );
    expect(resaleAccountsRoute('website')).toBe('/resale/accounts/website');
  });
});
