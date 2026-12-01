import { secretRevealView } from './secret-reveal-view';

describe('secretRevealView', () => {
  it('lists database fields with the password masked', () => {
    const view = secretRevealView(
      JSON.stringify({
        schemaVersion: 1,
        type: 'database',
        fields: {
          engine: 'mariadb',
          host: 'db.example.internal',
          port: 3306,
          password: 'example-only',
        },
      }),
      1,
    );
    expect(view.typeLabel).toBe('Database');
    const details = view.sections[0].details ?? [];
    expect(details.map((detail) => detail.label)).toEqual([
      'Database engine',
      'Host',
      'Port',
      'Password',
    ]);
    expect(details.find((detail) => detail.label === 'Password')?.secret).toBeTrue();
    expect(details.find((detail) => detail.label === 'Host')?.secret).toBeFalse();
    expect(details.some((detail) => detail.copy)).toBeFalse();
  });

  it('shows name/value pairs masked', () => {
    const entryName = 'API_KEY';
    const view = secretRevealView(
      JSON.stringify({
        type: 'runtime_env',
        fields: { entries: [{ name: entryName, value: 'x' }] },
      }),
      1,
    );
    expect(view.sections[1].details?.[0]).toEqual(
      jasmine.objectContaining({ label: entryName, value: 'x', secret: true }),
    );
  });

  it('keeps legacy content as one masked value', () => {
    const view = secretRevealView('plain-legacy-value', 0);
    expect(view.typeLabel).toBe('');
    expect(view.sections[0].details?.[0]).toEqual(
      jasmine.objectContaining({ value: 'plain-legacy-value', secret: true }),
    );
  });
});
