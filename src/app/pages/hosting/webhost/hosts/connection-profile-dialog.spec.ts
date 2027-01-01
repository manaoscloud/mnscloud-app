import { TranslocoTestingModule } from '@jsverse/transloco';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import {
  WebhostConnectionProfile,
  WebhostConnectionProfileDialog,
  connectionProfileHost,
} from './connection-profile-dialog';

const profile = (host: string | null): WebhostConnectionProfile => ({
  hostUuid: 'host-1', domain: 'example.com', mode: 'server', aliasStatus: 'disabled', serviceDomain: null,
  username: null,
  incoming: { imap: { host, port: 993, security: 'ssl' }, pop3: { host, port: 995, security: 'ssl' } },
  outgoing: { smtp: { host, port: 465, security: 'ssl' }, smtpFallback: { host, port: 587, security: 'starttls' }, auth: 'same-as-incoming' },
  webmailUrl: 'https://mail.example.com:2096',
  site: { domain: 'example.com', temporaryUrl: 'https://temporary.example.com' },
  files: { protocol: null, host: null, port: null, available: false }, limits: { mailboxQuotaMb: 2048, maxMailboxes: 25 },
});

describe('webhost connection profile dialog', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<WebhostConnectionProfileDialog>;

  async function create(response: WebhostConnectionProfile) {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get']);
    api.get.and.resolveTo({ data: response });
    await TestBed.configureTestingModule({
      imports: [WebhostConnectionProfileDialog, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: SnackbarService, useValue: jasmine.createSpyObj('SnackbarService', ['error']) },
        { provide: MAT_DIALOG_DATA, useValue: { hostUuid: 'host-1' } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WebhostConnectionProfileDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads and renders values, copy buttons, guides, and Gmail notice', async () => {
    await create(profile('mail.example.com'));
    expect(api.get).toHaveBeenCalledWith('hosting/webhost/hosts/host-1/connection-profile');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('example.com');
    expect(text).toContain('https://temporary.example.com');
    expect(text).toContain('webhost.connection.filesSoon');
    expect(text).toContain('2048');
    expect(text).toContain('webhost.connection.guide.outlookClassic');
    expect(text).toContain('webhost.connection.gmailWebNotice');
    const copyButtons = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).filter(
      (button) => button.querySelector('mat-icon')?.textContent?.trim() === 'content_copy',
    );
    expect(copyButtons.length).toBeGreaterThan(5);
  });

  it('renders the translated not-configured key when a host is null', async () => {
    await create(profile(null));
    expect(fixture.nativeElement.textContent).toContain('webhost.connection.notConfigured');
    expect(connectionProfileHost(null)).toBe('webhost.connection.notConfigured');
  });

  it('keeps a configured hostname available for copying', async () => {
    await create(profile('mail.example.com'));
    expect(connectionProfileHost('mail.example.com')).toBe('mail.example.com');
    expect(fixture.componentInstance.copyValue('mail.example.com', 993, 'ssl')).toBe('mail.example.com:993 (ssl)');
  });
});
