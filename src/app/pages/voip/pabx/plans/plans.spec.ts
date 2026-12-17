import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { VoipPabxPlansPage } from './plans';

describe('VoipPabxPlansPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        VoipPabxPlansPage,
        TranslocoTestingModule.forRoot({
          langs: { 'pt-BR': {}, 'en-US': {}, 'es-ES': {} },
          translocoConfig: { availableLangs: ['pt-BR', 'en-US', 'es-ES'], defaultLang: 'en-US' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('configures voip/pabx/plans CRUD fields and columns', () => {
    const fixture = TestBed.createComponent(VoipPabxPlansPage);
    const component = fixture.componentInstance;
    const cfg = (component as unknown as {
      config: {
        endpoint: string;
        uuidField: string;
        editRevisionField?: string;
        fields: { key: string }[];
        columns: { field?: string }[];
      };
    }).config;
    expect(cfg.endpoint).toBe('voip/pabx/plans');
    expect(cfg.uuidField).toBe('VpkUUID');
    expect(cfg.editRevisionField).toBe('revision');
    expect(cfg.columns.map((column) => column.field)).toEqual([
      'VpkName',
      'ServerName',
      'DialPlanName',
      'VpkExtensionsLimit',
      'VpkIsActive',
    ]);
    expect(cfg.fields.map((f) => f.key)).toEqual([
      'isActive',
      'name',
      'serverUUID',
      'dialPlanUUID',
      'extensionsLimit',
      'description',
      'revision',
    ]);
  });

  it('maps the API form fields to the final plan payload', () => {
    const component = TestBed.createComponent(VoipPabxPlansPage).componentInstance;
    const augmentPayload = (component as unknown as {
      augmentPayload(payload: Record<string, unknown>): Record<string, unknown>;
    }).augmentPayload.bind(component);

    expect(
      augmentPayload({
        isActive: 1,
        name: ' Gold ',
        description: ' Included ',
        serverUUID: 'server-uuid',
        dialPlanUUID: 'dial-plan-uuid',
        extensionsLimit: '25',
        revision: 7,
      }),
    ).toEqual({
      isActive: true,
      name: ' Gold ',
      description: 'Included',
      serverUUID: 'server-uuid',
      dialPlanUUID: 'dial-plan-uuid',
      extensionsLimit: 25,
      revision: 7,
    });
  });
});
