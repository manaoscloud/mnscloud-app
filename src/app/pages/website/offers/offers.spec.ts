import {
  WEBSITE_OFFER_KIND_OPTIONS,
  websiteOfferPayload,
  websiteOfferPlanDescription,
  websiteOfferRow,
} from './offers';

describe('Website offers mapping', () => {
  it('flattens texts per locale and keeps a display name', () => {
    const row = websiteOfferRow({
      offerUUID: 'u-1',
      slug: 'vps-basica',
      texts: { 'en-US': { name: 'Basic VPS', summary: 'Start', features: ['1 vCPU', 'SSD'] } },
    });
    expect(row['nameEn']).toBe('Basic VPS');
    expect(row['featuresEn']).toBe('1 vCPU\nSSD');
    expect(row['namePt']).toBe('');
    expect(row['displayName']).toBe('Basic VPS');
  });

  it('builds the API body, skipping locales without a name and empty highlight lines', () => {
    const body = websiteOfferPayload(
      {
        slug: ' VPS-Basica ',
        kind: 'vps',
        planUUID: 'p-1',
        price: '99.9',
        setupFee: '',
        cycle: 'yearly',
        trialDays: '7',
        commitmentMonths: 0,
        approvalRequired: true,
        sortOrder: 2,
        namePt: 'VPS Básica',
        summaryPt: ' Para começar ',
        featuresPt: '1 vCPU\n\n SSD ',
        nameEn: '',
        summaryEn: 'ignored',
        revision: 4,
      },
      true,
    );
    expect(body['slug']).toBe('vps-basica');
    expect(body['price']).toBe(99.9);
    expect(body['setupFee']).toBe(0);
    expect(body['trialDays']).toBe(7);
    expect(body['approvalRequired']).toBeTrue();
    expect(body['revision']).toBe(4);
    expect(body['texts']).toEqual({
      'pt-BR': { name: 'VPS Básica', summary: 'Para começar', features: ['1 vCPU', 'SSD'] },
    });
  });

  it('omits the revision on create', () => {
    expect(websiteOfferPayload({ slug: 'a', revision: 3 }, false)['revision']).toBeUndefined();
  });

  it('includes pabx in offer kinds and formats plan extensions summary', () => {
    expect(WEBSITE_OFFER_KIND_OPTIONS.map((o) => o.value)).toContain('pabx');
    const body = websiteOfferPayload({ slug: 'pabx-10', kind: 'pabx', planUUID: 'pk-1' }, false);
    expect(body['kind']).toBe('pabx');
    expect(
      websiteOfferPlanDescription(
        { serverName: 'PABX SP', extensionsLimit: 20 },
        (key) => (key === 'website.offerExtensionsIncluded' ? 'extensions included' : key),
      ),
    ).toBe('PABX SP · 20 extensions included');
  });

  it('builds site offers without a plan and with the selected segment', () => {
    expect(WEBSITE_OFFER_KIND_OPTIONS.map((o) => o.value)).toContain('site');
    const body = websiteOfferPayload(
      { slug: 'site-generic', kind: 'site', planUUID: 'stale-plan', siteSegment: 'generic' },
      false,
    );
    expect(body['planUUID']).toBeUndefined();
    expect(body['siteSegment']).toBe('generic');
  });

  it('does not send a site segment for plan-backed offers', () => {
    const body = websiteOfferPayload(
      { slug: 'vps-basic', kind: 'vps', planUUID: 'plan-1', siteSegment: 'gasstation' },
      false,
    );
    expect(body['planUUID']).toBe('plan-1');
    expect(body['siteSegment']).toBeUndefined();
  });
});
