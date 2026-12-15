import {
  aiFailureKey,
  apiErrorText,
  aiLanguage,
  digestView,
  explanationView,
  exposureView,
  narrativeForm,
  narrativeMonth,
  suggestionsView,
  triageView,
} from './cyber-ai';

const t = (key: string) => `t:${key}`;

describe('Cyber Security AI views', () => {
  it('maps AI refusals to their messages and keeps other errors generic', () => {
    expect(aiFailureKey({ status: 503 })).toBe('cyberSecurity.ai.unavailable');
    expect(aiFailureKey({ status: 402 })).toBe('cyberSecurity.ai.noCredit');
    expect(aiFailureKey({ status: 429 })).toBe('cyberSecurity.ai.rateLimited');
    expect(aiFailureKey({ status: 502 })).toBe('cyberSecurity.ai.rejected');
    expect(aiFailureKey({ status: 403 })).toBeNull();
    expect(aiFailureKey(null)).toBeNull();
    expect(aiLanguage('es-ES')).toBe('es-ES');
    expect(aiLanguage('fr')).toBe('pt-BR');
  });

  it('reads the API text of a failure and never the raw HTTP line', () => {
    expect(apiErrorText({ error: { error: 'Invalid vulnerability code.' } })).toBe(
      'Invalid vulnerability code.',
    );
    expect(apiErrorText({ error: { title: 'Forbidden', detail: 'No access.' } })).toBe(
      'No access.',
    );
    expect(apiErrorText({ message: 'Http failure response for /x: 503 OK', error: {} })).toBeNull();
    expect(apiErrorText(null)).toBeNull();
  });

  it('shows the rule-based command beside the AI explanation', () => {
    const view = explanationView(
      { code: 'CVE-2023-4863', agentName: 'web-01' },
      {
        explanation: {
          summary: 'Heap overflow.',
          risk: 'High.',
          steps: ['Update', 'Restart'],
          warning: '',
        },
        remediation: { action: 'update', command: 'sudo apt-get install --only-upgrade libwebp7' },
      },
      t,
    );
    expect(view.sections?.map((s) => s.title)).toEqual([
      'cyberSecurity.ai.whatIsIt',
      'cyberSecurity.ai.risk',
      'cyberSecurity.ai.steps',
      'cyberSecurity.vuln.updateCommand',
    ]);
    expect(view.sections?.[2].message).toBe('1. Update\n2. Restart');
    expect(view.sections?.[3].code?.value).toBe('sudo apt-get install --only-upgrade libwebp7');
  });

  it('lists the digest and the triage groups with the rule data', () => {
    const digest = digestView(
      {
        digest: { headline: 'One urgent.', highlights: ['a'], actions: ['b'] },
        summary: { p0: 1 },
        items: [{ code: 'CVE-1' }],
      },
      t,
    );
    expect(digest.description).toContain('One urgent.');
    expect(digest.sections?.[2].table?.rows.length).toBe(1);
    const triage = triageView(
      {
        summary: 'S',
        groups: [
          {
            category: 'brute_force',
            title: 'SSH',
            explanation: 'E',
            suggestion: 'Keep',
            alerts: [
              { uuid: 'a', enforcementStatus: 'active' },
              { uuid: 'b', enforcementStatus: 'not_blocked' },
            ],
          },
        ],
      },
      t,
    );
    expect(triage.sections?.[0].title).toBe('t:cyberSecurity.ai.category.brute_force · SSH');
    expect(triage.sections?.[0].table?.rows.map((row) => row['blocked'])).toEqual(['Yes', 'No']);
  });

  it('shows the platform exposure without AI when the answer is missing', () => {
    const view = exposureView('CVE-1', { totals: { servers: 2 }, items: [{ tenantName: 'A' }] }, t);
    expect(view.description).toBe('CVE-1 · t:cyberSecurity.ai.withoutAi');
    expect(view.sections?.length).toBe(1);
    const withAi = exposureView(
      'CVE-1',
      { totals: {}, items: [], watch: { summary: 'x', actions: [] } },
      t,
    );
    expect(withAi.sections?.length).toBe(3);
  });

  it('opens the report text for the previous month with revision and source in the query', () => {
    expect(narrativeMonth(new Date(2026, 0, 15))).toBe('2025-12');
    expect(narrativeMonth(new Date(2026, 10, 9))).toBe('2026-10');
    const edit = narrativeForm(
      'acc',
      '2026-10',
      { text: 'Saved', status: 'published', revision: 3 },
      null,
    );
    expect(edit.endpoint).toBe(
      'cyber-security/accounts/acc/vulnerability-report/narrative?month=2026-10&source=manual&revision=3',
    );
    expect(edit.initialValues).toEqual({ text: 'Saved', publication: 'published' });
    const draft = narrativeForm('acc', '2026-10', null, 'AI text');
    expect(draft.endpoint).toContain('source=ai');
    expect(draft.endpoint).not.toContain('revision');
    expect(draft.initialValues).toEqual({ text: 'AI text', publication: 'draft' });
  });

  it('lists risk rule suggestions with a per-item action that never saves', () => {
    const used: unknown[] = [];
    const first = {
      name: 'Rule one',
      reasonCode: 'risk_accepted',
      reason: 'No vendor fix.',
      compensatingControl: '',
      validUntil: '2027-01-10',
      rationale: 'Because.',
      criteria: { package: 'lib', osId: 'debian', osVersionId: '12', distroState: null },
      group: { eligibleCount: 4 },
      preview: { matchedFindings: 3, blockedFindings: 1 },
    };
    const second = { ...first, name: 'Rule two', preview: {} };
    const view = suggestionsView(
      { suggestions: [first, second], controls: ['Isolate it.'], warning: '', groupsConsidered: 2 },
      t,
      (suggestion) => {
        used.push(suggestion);
      },
    );
    const sections = view.sections ?? [];
    expect(sections[0].title).toBe('1. Rule one');
    expect(sections[1].title).toBe('2. Rule two');
    expect(sections[0].action?.label).toBe('cyberSecurity.ai.useSuggestion');
    expect(sections[0].table?.rows[0]).toEqual({ eligible: 3, blocked: 1 });
    expect(sections[1].table?.rows[0]).toEqual({ eligible: 4, blocked: 0 });
    const until = sections[0].details?.find((d) => d.label === 'cyberSecurity.vuln.riskUntil');
    expect(until?.kind).toBe('date');
    sections[1].action?.run();
    expect(used).toEqual([second]);
    expect(sections.some((s) => s.title === 'cyberSecurity.ai.compensatingControls')).toBeTrue();
    expect(suggestionsView({ suggestions: [first] }, t).sections?.[0].action).toBeUndefined();
  });
});
