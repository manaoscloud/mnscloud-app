import { riskRuleForm, riskRulePreviewBody, riskRulesConfig } from './risk-rules';

describe('Cyber Security risk acceptance rules', () => {
  it('defines the list, route API and status filters', () => {
    expect(riskRulesConfig.endpoint).toBe('cyber-security/risk-rules');
    expect(riskRulesConfig.columns.map((column) => column.id)).toEqual(
      jasmine.arrayContaining(['id', 'name', 'scope', 'criteria', 'status', 'accepted']),
    );
    expect(riskRulesConfig.columns.map((column) => column.id)).toContain('distroState');
    expect(riskRulesConfig.columns.map((column) => column.id)).toContain('createdVia');
    const createdVia = riskRulesConfig.columns.find((column) => column.id === 'createdVia');
    expect(createdVia?.options?.map((option) => option.value)).toEqual(['app', 'portal']);
    expect(riskRulesConfig.statusFilterOptions?.map((option) => option.value)).toEqual(
      jasmine.arrayContaining(['active', 'pending_approval', '']),
    );
  });

  it('bounds validity and requires a compensating control only for that reason', () => {
    const form = riskRuleForm();
    const until = form.fields.find((field) => field.key === 'validUntil');
    const control = form.fields.find((field) => field.key === 'compensatingControl');
    expect(until?.maxTodayDays).toBe(180);
    expect(control?.requiredWhen?.({ values: { reasonCode: 'compensating_control' }, editing: false })).toBeTrue();
    expect(control?.requiredWhen?.({ values: { reasonCode: 'risk_accepted' }, editing: false })).toBeFalse();
  });

  it('builds the preview body without empty criteria', () => {
    expect(riskRulePreviewBody({ reasonCode: 'no_vendor_fix', package: '', maxCvss: '' })).toEqual({
      reasonCode: 'no_vendor_fix',
      accountUUID: undefined,
      agentUUID: undefined,
      vulnCode: undefined,
      package: undefined,
      osId: undefined,
      osVersionId: undefined,
      maxCvss: undefined,
      compensatingControl: undefined,
      distroState: undefined,
    });
  });

  it('includes distro state in the optional form field and preview body', () => {
    const form = riskRuleForm();
    const field = form.fields.find((candidate) => candidate.key === 'distroState');
    expect(field?.type).toBe('select');
    const body = riskRulePreviewBody({ reasonCode: 'no_vendor_fix', distroState: 'end_of_life' });
    expect(body['distroState']).toBe('end_of_life');
  });

  it('shows approve only for pending rules and revoke for pending or active rules', () => {
    const actions = riskRulesConfig.rowActions ?? [];
    const approve = actions.find((action) => action.key === 'approve')!;
    const revoke = actions.find((action) => action.key === 'revoke')!;
    expect(approve.visible?.({ status: 'pending_approval' })).toBeTrue();
    expect(approve.visible?.({ status: 'active' })).toBeFalse();
    expect(revoke.visible?.({ status: 'pending_approval' })).toBeTrue();
    expect(revoke.visible?.({ status: 'active' })).toBeTrue();
    expect(revoke.visible?.({ status: 'expired' })).toBeFalse();
  });

  it('prefills the rule form from initial values without changing other defaults', () => {
    const form = riskRuleForm({ name: 'AI draft', reasonCode: 'risk_accepted', package: 'lib' });
    expect(form.initialValues?.['name']).toBe('AI draft');
    expect(form.initialValues?.['reasonCode']).toBe('risk_accepted');
    expect(form.initialValues?.['package']).toBe('lib');
    expect(form.initialValues?.['validUntil']).toBeTruthy();
    expect(riskRuleForm().initialValues?.['reasonCode']).toBe('no_vendor_fix');
  });
});
