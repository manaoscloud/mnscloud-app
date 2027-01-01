import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';

export type WebhostConnectionProfile = {
  hostUuid: string;
  domain: string;
  mode: 'server' | 'alias';
  aliasStatus: 'disabled' | 'active';
  serviceDomain: string | null;
  username: string | null;
  incoming: {
    imap: { host: string | null; port: number; security: string };
    pop3: { host: string | null; port: number; security: string };
  };
  outgoing: {
    smtp: { host: string | null; port: number; security: string };
    smtpFallback: { host: string | null; port: number; security: string };
    auth: string;
  };
  webmailUrl: string | null;
  site: { domain: string; temporaryUrl: string | null };
  files: { protocol: string | null; host: string | null; port: number | null; available: false };
  limits: { mailboxQuotaMb: number | null; maxMailboxes: number | null };
};

export type WebhostConnectionProfileDialogData = { hostUuid: string };

export function connectionProfileHost(value: string | null): string {
  return value || 'webhost.connection.notConfigured';
}

@Component({
  selector: 'mns-webhost-connection-profile-dialog',
  standalone: true,
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog connection-profile-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'webhost.connection.title' | transloco }}</h2>
          <p>{{ 'webhost.connection.description' | transloco }}</p>
        </div>
        <div class="header-actions"><mns-report-problem-button /></div>
      </header>
      <mat-dialog-content class="dialog-content">
        @if (loading()) {
          <p>{{ 'Loading...' | transloco }}</p>
        } @else if (profile(); as item) {
          <p class="domain"><strong>{{ item.domain }}</strong></p>
          <section>
            <h3>{{ 'webhost.connection.email' | transloco }}</h3>
            <div class="profile-grid">
              <div class="profile-row"><span>{{ 'webhost.connection.username' | transloco }}</span><code>{{ (item.username || 'webhost.connection.fullAddress') | transloco }}</code>@if (item.username) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.username" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>IMAP</span><code>{{ displayHost(item.incoming.imap.host) | transloco }}:{{ item.incoming.imap.port }} ({{ item.incoming.imap.security }})</code>@if (item.incoming.imap.host) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.incoming.imap.host" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button><button mat-icon-button type="button" [cdkCopyToClipboard]="copyValue(item.incoming.imap.host, item.incoming.imap.port, item.incoming.imap.security)" [attr.aria-label]="'webhost.connection.copyAll' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>POP3</span><code>{{ displayHost(item.incoming.pop3.host) | transloco }}:{{ item.incoming.pop3.port }} ({{ item.incoming.pop3.security }})</code>@if (item.incoming.pop3.host) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.incoming.pop3.host" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button><button mat-icon-button type="button" [cdkCopyToClipboard]="copyValue(item.incoming.pop3.host, item.incoming.pop3.port, item.incoming.pop3.security)" [attr.aria-label]="'webhost.connection.copyAll' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>SMTP</span><code>{{ displayHost(item.outgoing.smtp.host) | transloco }}:{{ item.outgoing.smtp.port }} ({{ item.outgoing.smtp.security }})</code>@if (item.outgoing.smtp.host) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.outgoing.smtp.host" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button><button mat-icon-button type="button" [cdkCopyToClipboard]="copyValue(item.outgoing.smtp.host, item.outgoing.smtp.port, item.outgoing.smtp.security)" [attr.aria-label]="'webhost.connection.copyAll' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>{{ 'webhost.connection.smtpFallback' | transloco }}</span><code>{{ displayHost(item.outgoing.smtpFallback.host) | transloco }}:{{ item.outgoing.smtpFallback.port }} ({{ item.outgoing.smtpFallback.security }})</code>@if (item.outgoing.smtpFallback.host) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.outgoing.smtpFallback.host" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button><button mat-icon-button type="button" [cdkCopyToClipboard]="copyValue(item.outgoing.smtpFallback.host, item.outgoing.smtpFallback.port, item.outgoing.smtpFallback.security)" [attr.aria-label]="'webhost.connection.copyAll' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>{{ 'webhost.connection.webmail' | transloco }}</span><code>{{ item.webmailUrl || ('webhost.connection.notConfigured' | transloco) }}</code>@if (item.webmailUrl) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.webmailUrl" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
            </div>
          </section>
          <section>
            <h3>{{ 'webhost.connection.site' | transloco }}</h3>
            <div class="profile-grid">
              <div class="profile-row"><span>{{ 'webhost.connection.siteDomain' | transloco }}</span><code>{{ item.site.domain }}</code><button mat-icon-button type="button" [cdkCopyToClipboard]="item.site.domain" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button></div>
              <div class="profile-row"><span>{{ 'webhost.connection.temporaryUrl' | transloco }}</span><code>{{ item.site.temporaryUrl || ('webhost.connection.notConfigured' | transloco) }}</code>@if (item.site.temporaryUrl) {<button mat-icon-button type="button" [cdkCopyToClipboard]="item.site.temporaryUrl" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
            </div>
          </section>
          <section>
            <h3>{{ 'webhost.connection.files' | transloco }}</h3>
            @if (item.files.available) {
              <div class="profile-grid">
                <div class="profile-row"><span>{{ 'webhost.connection.protocol' | transloco }}</span><code>{{ item.files.protocol }}</code><button mat-icon-button type="button" [cdkCopyToClipboard]="item.files.protocol || ''" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button></div>
                <div class="profile-row"><span>{{ 'webhost.connection.host' | transloco }}</span><code>{{ item.files.host }}</code><button mat-icon-button type="button" [cdkCopyToClipboard]="item.files.host || ''" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button></div>
                <div class="profile-row"><span>{{ 'webhost.connection.port' | transloco }}</span><code>{{ item.files.port }}</code><button mat-icon-button type="button" [cdkCopyToClipboard]="copyScalar(item.files.port)" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button></div>
              </div>
            } @else {
              <p>{{ 'webhost.connection.filesSoon' | transloco }}</p>
            }
          </section>
          <section>
            <h3>{{ 'webhost.connection.limits' | transloco }}</h3>
            <div class="profile-grid">
              <div class="profile-row"><span>{{ 'webhost.connection.mailboxQuotaMb' | transloco }}</span><code>{{ displayValue(item.limits.mailboxQuotaMb) | transloco }}</code>@if (item.limits.mailboxQuotaMb !== null) {<button mat-icon-button type="button" [cdkCopyToClipboard]="copyScalar(item.limits.mailboxQuotaMb)" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
              <div class="profile-row"><span>{{ 'webhost.connection.maxMailboxes' | transloco }}</span><code>{{ displayValue(item.limits.maxMailboxes) | transloco }}</code>@if (item.limits.maxMailboxes !== null) {<button mat-icon-button type="button" [cdkCopyToClipboard]="copyScalar(item.limits.maxMailboxes)" [attr.aria-label]="'webhost.connection.copy' | transloco"><mat-icon>content_copy</mat-icon></button>}</div>
            </div>
          </section>
          <section>
            <h3>{{ 'webhost.connection.guides' | transloco }}</h3>
            @for (guide of guides; track guide.title) {
              <details><summary>{{ guide.title | transloco }}</summary><p>{{ guide.body | transloco }}</p></details>
            }
          </section>
          <aside class="notice"><strong>{{ 'webhost.connection.gmailWeb' | transloco }}</strong><p>{{ 'webhost.connection.gmailWebNotice' | transloco }}</p></aside>
        } @else {
          <p>{{ 'webhost.connection.failed' | transloco }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions class="form-actions"><button mat-stroked-button type="button" mat-dialog-close>{{ 'Close' | transloco }}</button></mat-dialog-actions>
    </div>
  `,
  styles: [`
    .connection-profile-dialog { min-width: min(760px, 80vw); }
    .dialog-header { display: flex; justify-content: space-between; gap: 1rem; }
    .dialog-header h2, .dialog-header p, .domain { margin: 0; }
    .dialog-header p { margin-top: .25rem; }
    .profile-grid { display: grid; gap: .35rem; }
    .profile-row { display: grid; grid-template-columns: 8rem minmax(0, 1fr) auto; align-items: center; gap: .5rem; }
    code { overflow-wrap: anywhere; }
    details { padding: .45rem 0; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .notice { margin-top: 1rem; padding: .75rem; background: var(--mat-sys-surface-container); }
  `],
})
export class WebhostConnectionProfileDialog {
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly data = inject<WebhostConnectionProfileDialogData>(MAT_DIALOG_DATA);
  readonly profile = signal<WebhostConnectionProfile | null>(null);
  readonly loading = signal(true);
  readonly guides = [
    { title: 'webhost.connection.guide.outlookClassic', body: 'webhost.connection.guide.outlookClassicBody' },
    { title: 'webhost.connection.guide.outlookNew', body: 'webhost.connection.guide.outlookNewBody' },
    { title: 'webhost.connection.guide.thunderbird', body: 'webhost.connection.guide.thunderbirdBody' },
    { title: 'webhost.connection.guide.appleMail', body: 'webhost.connection.guide.appleMailBody' },
    { title: 'webhost.connection.guide.gmailApp', body: 'webhost.connection.guide.gmailAppBody' },
    { title: 'webhost.connection.guide.samsung', body: 'webhost.connection.guide.samsungBody' },
  ] as const;

  constructor() {
    void this.load();
  }

  displayHost(host: string | null): string {
    return host ? host : 'webhost.connection.notConfigured';
  }

  displayValue(value: string | number | null): string {
    return value === null || value === '' ? 'webhost.connection.notConfigured' : String(value);
  }

  copyScalar(value: string | number | null): string {
    return value === null ? '' : String(value);
  }

  copyValue(host: string | null, port: number, security?: string): string {
    return host ? `${host}:${port}${security ? ` (${security})` : ''}` : '';
  }

  private async load(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: WebhostConnectionProfile }>(
        `hosting/webhost/hosts/${this.data.hostUuid}/connection-profile`,
      );
      this.profile.set(response?.data ?? null);
    } catch (error) {
      this.snack.error(error instanceof Error ? error.message : 'Unable to load connection profile.');
    } finally {
      this.loading.set(false);
    }
  }
}
