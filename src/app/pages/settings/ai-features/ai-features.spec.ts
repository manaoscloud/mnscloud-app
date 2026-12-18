import {
  AI_FEATURE_OPTIONS,
  OPENAI_VOICE_OPTIONS,
  aiFeatureLabel,
  featureCapability,
  isSpeechFeature,
  isTranscriptionFeature,
} from './ai-features';

describe('AI feature catalog', () => {
  it('lists the text and speech features of the API catalog', () => {
    expect(AI_FEATURE_OPTIONS.map((option) => option.value)).toEqual([
      'crm.prospect_summary',
      'crm.next_action',
      'registry.documents.assist',
      'support.triage',
      'help.tutorial.script',
      'help.tutorial.narration',
      'automation.intent.classify',
      'automation.extract',
      'automation.agent.answer',
      'automation.handoff.summary',
      'automation.flow.draft',
      'automation.flow.review',
      'voip.pabx.call_transcription',
      'financial.dashboard_summary',
      'financial.ask',
      'financial.delinquency_risk',
    ]);
    expect(aiFeatureLabel('help.tutorial.narration')).toBe('Tutorial video narration');
    expect(aiFeatureLabel('voip.pabx.call_transcription')).toBe('PABX call transcription');
    expect(aiFeatureLabel('financial.dashboard_summary')).toBe(
      'financial.ai.feature.dashboardSummary',
    );
    expect(aiFeatureLabel('financial.ask')).toBe('financial.ai.feature.ask');
    expect(aiFeatureLabel('financial.delinquency_risk')).toBe(
      'financial.ai.feature.delinquencyRisk',
    );
  });

  it('marks only narration as a speech feature and call transcription as transcription', () => {
    expect(isSpeechFeature('help.tutorial.narration')).toBeTrue();
    expect(isSpeechFeature('help.tutorial.script')).toBeFalse();
    expect(isSpeechFeature('support.triage')).toBeFalse();
    expect(isSpeechFeature(null)).toBeFalse();
    expect(isTranscriptionFeature('voip.pabx.call_transcription')).toBeTrue();
    expect(isTranscriptionFeature('support.triage')).toBeFalse();
    expect(featureCapability('help.tutorial.narration')).toBe('speech');
    expect(featureCapability('voip.pabx.call_transcription')).toBe('transcription');
    expect(featureCapability('support.triage')).toBe('text');
  });

  it('offers the OpenAI voices with readable labels', () => {
    expect(OPENAI_VOICE_OPTIONS.find((option) => option.value === 'coral')?.label).toBe('Coral');
    expect(OPENAI_VOICE_OPTIONS.every((option) => /^[a-z]+$/.test(option.value))).toBeTrue();
  });
});
