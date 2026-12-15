import {
  vexJustificationOptions,
  vexStatementForm,
  vexStatementPreviewBody,
  vexStatementsConfig,
} from './vex-statements';

describe('Cyber Security VEX applicability statements', () => {
  it('uses the canonical statement endpoint and lifecycle actions', () => {
    expect(vexStatementsConfig.endpoint).toBe('cyber-security/vex-statements');
    expect(vexStatementsConfig.columns.map((column) => column.id)).toEqual(
      jasmine.arrayContaining(['code', 'justification', 'validUntil', 'findingCount', 'status']),
    );
    expect(vexStatementsConfig.rowActions?.map((action) => action.key)).toEqual(['approve', 'revoke']);
  });

  it('defines all five contract justifications and bounded evidence/validity', () => {
    expect(vexJustificationOptions.map((option) => option.value)).toEqual([
      'component_not_present',
      'vulnerable_code_not_present',
      'vulnerable_code_not_in_execute_path',
      'vulnerable_code_cannot_be_controlled_by_adversary',
      'inline_mitigations_already_exist',
    ]);
    const form = vexStatementForm();
    expect(form.fields.find((field) => field.key === 'evidence')?.minLength).toBe(20);
    expect(form.fields.find((field) => field.key === 'validUntil')?.maxTodayDays).toBe(180);
  });

  it('prefills the finding identity and omits empty optional scope', () => {
    expect(vexStatementPreviewBody({ code: 'CVE-2092-VEX-1', package: '', osId: 'debian' })).toEqual({
      code: 'CVE-2092-VEX-1',
      osId: 'debian',
      osVersionId: undefined,
      package: undefined,
      installedVersion: undefined,
      cyberAccountUUID: undefined,
    });
  });

  it('does not show approval to the creator', () => {
    const approve = vexStatementsConfig.rowActions?.find((action) => action.key === 'approve');
    expect(approve?.visible?.({ status: 'pending_approval', createdByUUID: 'u1', currentUserUUID: 'u1' })).toBeFalse();
    expect(approve?.visible?.({ status: 'pending_approval', createdByUUID: 'u1', currentUserUUID: 'u2' })).toBeTrue();
  });
});
