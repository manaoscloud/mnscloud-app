import { tenantBindingForm } from './tenant-ai-features';

describe('tenant AI binding form', () => {
  it('creates a tenant binding and clears voice settings for text', () => {
    const config = tenantBindingForm({ code: 'support.triage', capability: 'text' });
    expect(config.endpoint).toBe('ai/feature-bindings');
    expect(config.createMethod).toBe('post');
    const payload = config.payload!(
      {
        AiTenantProviderAtpUUID: 'own-provider',
        voice: 'coral',
        voiceInstructions: 'ignored',
        promptCache: 'auto',
        promptCacheTtl: '5m',
      },
      false,
    );
    expect(payload['providerUUID']).toBe('own-provider');
    expect(payload['model']).toBeNull();
    expect(payload['voice']).toBeNull();
    expect(payload['voiceInstructions']).toBeNull();
  });
  it('updates with the displayed revision and requires model and voice for speech', () => {
    const config = tenantBindingForm({
      code: 'speech.feature',
      capability: 'speech',
      binding: { uuid: 'binding-uuid', revision: 7, providerUUID: 'own-provider' },
    });
    expect(config.endpoint).toBe('ai/feature-bindings/binding-uuid');
    expect(config.createMethod).toBe('put');
    expect(config.fields.find((field) => field.key === 'voice')?.required).toBeTrue();
    expect(config.fields.find((field) => field.key === 'model')?.required).toBeTrue();
    const payload = config.payload!(
      {
        AiTenantProviderAtpUUID: 'own-provider',
        model: 'speech-model',
        voice: 'coral',
        voiceInstructions: 'Calm',
        maxCallsPerHour: '25',
      },
      false,
    );
    expect(payload['expectedRevision']).toBe(7);
    expect(payload['voice']).toBe('coral');
    expect(payload['maxCallsPerHour']).toBe(25);
  });
});
