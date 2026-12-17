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
    const cfg = (component as unknown as { config: { endpoint: string; uuidField: string; fields: { key: string }[] } }).config;
    expect(cfg.endpoint).toBe('voip/pabx/plans');
    expect(cfg.uuidField).toBe('VpkUUID');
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
});
