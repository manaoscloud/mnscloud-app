import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { CyberSecurityNotificationsPage } from './notifications';

describe('Cyber Security notifications page', () => {
  const member = {
    memberUUID: 'member-1',
    name: 'Ana',
    email: 'ana@example.test',
    isOwner: true,
    isSelf: true,
    urgent: true,
    protection: true,
    patches: true,
    resolved: true,
    digest: false,
    editableCategories: ['patches', 'resolved', 'digest'],
  };

  async function render(get = jasmine.createSpy('get'), put = jasmine.createSpy('put')) {
    get.and.callFake((endpoint: string) =>
      endpoint.includes('/events')
        ? Promise.resolve({ data: { items: [] } })
        : Promise.resolve({ data: { canManage: false, items: [member] } }),
    );
    const api = { get, put };
    const snack = jasmine.createSpyObj('SnackbarService', ['success', 'error']);
    await TestBed.configureTestingModule({
      imports: [
        CyberSecurityNotificationsPage,
        TranslocoTestingModule.forRoot({
          langs: {
            'pt-BR': {
              cyberSecurity: {
                notifications: {
                  title: 'Notificações',
                  description: 'Descrição',
                  name: 'Nome',
                  email: 'E-mail',
                  urgent: 'Urgentes',
                  protection: 'Proteção e Agent',
                  patches: 'Atualizações',
                  resolved: 'Correções',
                  digest: 'Resumo semanal',
                  digestHint: 'E-mail semanal enviado às segundas-feiras (desativado por padrão).',
                  owner: 'Dono',
                  self: 'Você',
                  emptyMembers: 'Nenhum membro',
                  emptyEvents: 'Nenhuma alteração',
                  date: 'Data',
                  member: 'Membro',
                  change: 'Alteração',
                  category: 'Categoria',
                  changedBy: 'Alterado por',
                  received: 'Recebia',
                  notReceived: 'Não recebia',
                  receives: 'Recebe',
                  doesNotReceive: 'Não recebe',
                  saveSuccess: 'Salvo',
                  saveError: 'Erro',
                  loadError: 'Erro ao carregar',
                  lastRecipient: 'Pelo menos uma pessoa precisa continuar recebendo os avisos urgentes',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['pt-BR'], defaultLang: 'pt-BR' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: SnackbarService, useValue: snack },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CyberSecurityNotificationsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return { page: fixture.componentInstance, api, snack };
  }

  it('loads members and exposes the five notification categories', async () => {
    const { page } = await render();
    expect(page.rows()).toEqual([member]);
    const columns = page.recipientTable.columns.map((column) => column.id);
    expect(columns).toEqual(['name', 'email', 'urgent', 'protection', 'patches', 'resolved', 'digest']);
    const digestColumn = page.recipientTable.columns.find((column) => column.id === 'digest');
    expect(digestColumn?.headerTooltip).toBe('cyberSecurity.notifications.digestHint');
  });

  it('toggles digest and sends PUT with category digest', async () => {
    const put = jasmine.createSpy('put').and.resolveTo({ data: { ...member, digest: true } });
    const { page, snack } = await render(undefined, put);
    const digestColumn = page.recipientTable.columns.find((column) => column.id === 'digest');
    expect(digestColumn?.checkboxDisabled?.(member)).toBeFalse();
    digestColumn?.checkboxChange?.(member, true);
    await Promise.resolve();
    expect(put).toHaveBeenCalledOnceWith(
      'cyber-security/notification-recipients/member-1',
      { category: 'digest', email: true },
      { handledErrors: true },
    );
    expect(page.rows()[0]['digest']).toBeTrue();
    expect(snack.success).toHaveBeenCalledOnceWith('cyberSecurity.notifications.saveSuccess');
  });

  it('disables digest when editableCategories does not include digest', async () => {
    const { page } = await render();
    const digestColumn = page.recipientTable.columns.find((column) => column.id === 'digest');
    expect(digestColumn?.checkboxDisabled?.({ ...member, editableCategories: ['patches', 'resolved'] })).toBeTrue();
  });

  it('translates event categories instead of displaying the API code', async () => {
    const { page } = await render();
    const category = page.eventTable.columns.find((column) => column.id === 'category');
    expect(category?.value?.({ category: 'urgent' }, (key) => key, {})).toBe(
      'cyberSecurity.notifications.category.urgent',
    );
  });

  it('saves a category immediately and shows a success toast', async () => {
    const put = jasmine.createSpy('put').and.resolveTo({ data: { ...member, patches: false } });
    const { page, snack } = await render(undefined, put);
    await (page as unknown as { save: Function }).save(member, 'patches', false);
    expect(put).toHaveBeenCalledOnceWith(
      'cyber-security/notification-recipients/member-1',
      { category: 'patches', email: false },
      { handledErrors: true },
    );
    expect(page.rows()[0]['patches']).toBeFalse();
    expect(snack.success).toHaveBeenCalledOnceWith('cyberSecurity.notifications.saveSuccess');
  });

  it('reverts a last-recipient conflict with the contract message', async () => {
    const put = jasmine
      .createSpy('put')
      .and.rejectWith(new HttpErrorResponse({ status: 409, error: { code: 'CYBER_NOTIFY_LAST_RECIPIENT' } }));
    const { page, snack } = await render(undefined, put);
    await (page as unknown as { save: Function }).save(member, 'urgent', false);
    expect(page.rows()[0]['urgent']).toBeTrue();
    expect(snack.error).toHaveBeenCalledOnceWith(
      'cyberSecurity.notifications.lastRecipient',
    );
  });
});

