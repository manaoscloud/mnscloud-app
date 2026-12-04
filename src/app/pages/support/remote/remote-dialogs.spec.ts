import { provideZonelessChangeDetection, signal, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AppI18nService, AppLanguage } from '../../../services/app-i18n.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { PromptData, SupportRemotePromptDialogComponent } from './remote-dialogs';

describe('remote summary language dialog', () => {
  const language = signal<AppLanguage>('pt-BR');
  let aiSummary: jasmine.Spy;
  let close: jasmine.Spy;
  let data: PromptData;

  beforeEach(() => {
    language.set('pt-BR');
    aiSummary = jasmine.createSpy('aiSummary').and.resolveTo('Rascunho');
    close = jasmine.createSpy('close');
    data = {
      title: 'Title',
      confirm: 'Close',
      text: { label: 'Summary', required: true, max: 4000 },
      aiSummary,
    };
    TestBed.configureTestingModule({
      imports: [
        SupportRemotePromptDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            'pt-BR': {
              'support.remote.ai.summaryLanguageSystem': 'Sistema ({{language}})',
              'support.remote.ai.summaryLanguage': 'Idioma do resumo',
              'support.remote.ai.summaryGeneratedIn':
                'Rascunho gerado pela IA em {{language}}. Revise antes de encerrar.',
              'support.remote.ai.summaryLanguageChanged': 'O resumo atual está em {{from}}.',
              'support.remote.ai.summaryRegenerate': 'Gerar de novo em {{to}}',
            },
          },
          translocoConfig: {
            availableLangs: ['pt-BR'],
            defaultLang: 'pt-BR',
            missingHandler: { logMissingKey: false },
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AppI18nService, useValue: { language } },
        { provide: SnackbarService, useValue: { error: jasmine.createSpy('error') } },
      ],
    });
    // The report button has unrelated service dependencies; keep the dialog's own template intact.
    TestBed.overrideComponent(SupportRemotePromptDialogComponent, {
      remove: { imports: [ReportProblemButtonComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
  });

  async function open() {
    const fixture = TestBed.createComponent(SupportRemotePromptDialogComponent);
    await fixture.whenStable();
    return fixture;
  }

  it('defaults to the app language and returns it without AI', async () => {
    const fixture = await open();
    expect(fixture.nativeElement.querySelector('.summary-language').textContent).toContain(
      'Sistema (Português)',
    );
    await fixture.componentInstance.generate();
    expect(aiSummary).toHaveBeenCalledWith('pt-BR');
    fixture.componentInstance.submit();
    expect(close).toHaveBeenCalledWith({ uuid: '', text: 'Rascunho', language: 'pt-BR' });
    fixture.destroy();
    data.aiSummary = undefined;
    language.set('es-ES');
    const plain = await open();
    expect(plain.nativeElement.querySelector('.summary-language')).toBeNull();
    plain.componentInstance.body.set('Manual');
    plain.componentInstance.submit();
    expect(close).toHaveBeenCalledWith({ uuid: '', text: 'Manual', language: 'es-ES' });
  });

  it('selects a manual language with radio semantics and regenerates a mismatched draft', async () => {
    const fixture = await open();
    await fixture.componentInstance.generate();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('.summary-language').click();
    await fixture.whenStable();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const options = Array.from(
      overlay.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    );
    expect(options[0].getAttribute('aria-checked')).toBe('true');
    options.find((item) => item.textContent?.trim() === 'English')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.body()).toBe('Rascunho');
    expect(fixture.nativeElement.querySelector('.summary-language-manual').textContent).toContain(
      'English',
    );
    const warning = fixture.nativeElement.querySelector('.summary-language-warning');
    expect(warning.textContent).toContain('O resumo atual está em Português.');
    expect(warning.textContent).toContain('Gerar de novo em English');
    aiSummary.and.resolveTo('New draft');
    warning.querySelector('button').click();
    await fixture.whenStable();
    expect(aiSummary).toHaveBeenCalledWith('en-US');
    expect(fixture.componentInstance.body()).toBe('New draft');
    expect(fixture.nativeElement.querySelector('.summary-language-warning')).toBeNull();
    expect(fixture.nativeElement.querySelector('.summary-generated').textContent).toContain(
      'English',
    );
    fixture.componentInstance.submit();
    expect(close).toHaveBeenCalledWith({ uuid: '', text: 'New draft', language: 'en-US' });
    fixture.destroy();
    expect((await open()).componentInstance.languageChoice()).toBe('system');
  });

  it('disables the chip during generation and records the language at request time', async () => {
    let resolve!: (value: string) => void;
    aiSummary.and.returnValue(
      new Promise<string>((done) => {
        resolve = done;
      }),
    );
    const fixture = await open();
    const pending = fixture.componentInstance.generate();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.summary-language').disabled).toBeTrue();
    language.set('es-ES');
    resolve('Rascunho');
    await pending;
    await fixture.whenStable();
    expect(fixture.componentInstance.generatedIn()).toBe('pt-BR');
    expect(fixture.nativeElement.querySelector('.summary-language-warning')).not.toBeNull();
  });
});
