import { tenantProviderConfig } from './tenant-ai-providers';

describe('tenant provider configuration', () => {
  it('uses tenant endpoints for management and connection tests', () => {
    expect(tenantProviderConfig.endpoint).toBe('ai/providers');
    expect(tenantProviderConfig.uuidField).toBe('AiTenantProviderUUID');
    const action = tenantProviderConfig.rowActions![0];
    const endpoint = action.request!.endpoint;
    expect(
      typeof endpoint === 'function'
        ? endpoint({ AiTenantProviderUUID: 'own-provider' })
        : endpoint,
    ).toBe('ai/providers/own-provider/test');
  });
  it('keeps keys write-only and allows a blank key when editing', () => {
    const key = tenantProviderConfig.fields.find((field) => field.key === 'apiKey')!;
    expect(key.type).toBe('password');
    expect(key.source).toBeUndefined();
    expect(key.requiredWhen!({ editing: true, values: {} })).toBeFalse();
    expect(key.requiredWhen!({ editing: false, values: {} })).toBeTrue();
    expect(
      tenantProviderConfig.payload!(
        { name: 'Own provider', kind: 'openai', defaultModel: 'model', apiKey: '' },
        true,
      )['apiKey'],
    ).toBeNull();
    expect(
      tenantProviderConfig.columns.some((column) => column.field === 'ApiKeySealed'),
    ).toBeFalse();
  });
});
