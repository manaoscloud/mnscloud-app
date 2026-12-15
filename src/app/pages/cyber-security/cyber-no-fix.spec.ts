import { bulkRiskAcceptanceForm, CONFIGS, noFixFindings } from './cyber-security';

describe('Cyber Security no-fix findings and bulk risk acceptance', () => {
  it('filters the vulnerability list by fix state and opens the no-fix list', () => {
    const vulns = CONFIGS.vulnerabilities;
    expect(vulns.listFilters?.map((f) => f.key)).toContain('fixState');
    expect(vulns.filterActions?.map((a) => a.key)).toContain('noFixFindings');
  });

  it('lists only no-fix findings with a bulk action limited to 500', () => {
    const config = noFixFindings();
    expect(config.endpoint).toBe('cyber-security/vulnerability-findings');
    expect(config.listQuery).toEqual({ fixState: 'no_fix' });
    expect(config.listFilters?.map((filter) => filter.key)).toContain('distroState');
    expect(config.uuidField).toBe('findingUUID');
    const bulk = config.bulkActions?.find((a) => a.key === 'acceptRiskSelected');
    expect(bulk?.max).toBe(500);
  });

  it('shows batch revoke only for a finding accepted in a batch', () => {
    const revoke = noFixFindings().rowActions?.find((a) => a.key === 'revokeBatch');
    const visible = revoke?.visible as (row: Record<string, unknown>) => boolean;
    expect(visible({ status: 'accepted_risk', riskBatchUUID: 'b' })).toBeTrue();
    expect(visible({ status: 'accepted_risk', riskBatchUUID: null })).toBeFalse();
    expect(visible({ status: 'open', riskBatchUUID: 'b' })).toBeFalse();
  });

  it('bounds the bulk form to 180 days and requires the control only for compensating control', () => {
    const compactFindingUUIDs = [
      '0A1B2C3D4E5F67890123456789ABCDEF',
      'FEDCBA98765432100123456789ABCDEF',
    ];
    const form = bulkRiskAcceptanceForm(compactFindingUUIDs);
    const until = form.fields.find((f) => f.key === 'until');
    expect(until?.maxTodayDays).toBe(180);
    const control = form.fields.find((f) => f.key === 'compensatingControl');
    const required = control?.requiredWhen as (ctx: { values: Record<string, unknown> }) => boolean;
    expect(required({ values: { reasonCode: 'compensating_control' } })).toBeTrue();
    expect(required({ values: { reasonCode: 'no_vendor_fix' } })).toBeFalse();
    const payload = form.payload as (values: Record<string, unknown>) => Record<string, unknown>;
    expect(
      payload({
        until: '2027-01-01',
        reasonCode: 'no_vendor_fix',
        reason: 'no fix yet',
        compensatingControl: '',
      }),
    ).toEqual(
      jasmine.objectContaining({ findingUUIDs: compactFindingUUIDs, reasonCode: 'no_vendor_fix' }),
    );
    expect(
      payload({
        until: '2027-01-01',
        reasonCode: 'no_vendor_fix',
        reason: 'no fix yet',
        compensatingControl: '',
      })['findingUUIDs'],
    ).toBe(compactFindingUUIDs);
  });
});
