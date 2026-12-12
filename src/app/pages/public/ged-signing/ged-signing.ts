import { DatePipe } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, DestroyRef, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';
import { silentErrorsContext } from '../../../core/interceptors/silent-errors';
import { gedSigningToken } from '../../../shared/ged/signing-token';
import {
  gedPublicSignatureActionBody,
  gedPublicSignatureErrorKey,
  gedSha256Hex,
  gedSignerStateKey,
} from '../../ged/signature-helpers';

export interface GedSigningView {
  request: string;
  state: string;
  message: string | null;
  dueDate: string | null;
  title: string;
  typeName: string | null;
  tenantName: string;
  signer: {
    uuid: string;
    name: string;
    email: string;
    state: string;
    viewedAt: string | null;
    signedAt: string | null;
    declinedAt: string | null;
    expiresAt: string | null;
  };
  signers: { name: string; state: string }[];
  document: { sha256: string; pageCount: number | null; sizeBytes: number | null };
}

const TOKEN_HEADER = 'X-GED-Signature-Token';

function tokenHeaders(token: string): HttpHeaders {
  return new HttpHeaders({ [TOKEN_HEADER]: token });
}

/** Public signing page of the native GED signature (`/sign/ged#<token>`, no sign-in). */
@Component({
  selector: 'app-ged-signing',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
    TranslocoPipe,
  ],
  styleUrl: '../public-document-page.scss',
  template: `
    <div class="pdp-page">
      <div class="pdp-wrap">
        <div class="pdp-header">
          <h1 class="pdp-title">
            {{ 'ged.public.sign.title' | transloco }}
          </h1>
        </div>

        <div class="pdp-card">
          @if (view.isLoading()) {
            <div class="pdp-center">
              <mat-spinner diameter="48"></mat-spinner>
              <p class="pdp-loading-text">
                {{ 'ged.public.sign.loading' | transloco }}
              </p>
            </div>
          } @else if (view.error()) {
            <div class="pdp-alert pdp-alert-error" role="alert">
              <mat-icon class="pdp-big-icon">error_outline</mat-icon>
              <p class="pdp-alert-text">{{ loadErrorKey() | transloco }}</p>
            </div>
          } @else if (done(); as result) {
            <div class="pdp-alert pdp-alert-success" role="status">
              <mat-icon class="pdp-big-icon">
                {{ result.signer.state === 'declined' ? 'info' : 'check_circle' }}
              </mat-icon>
              <h3 class="pdp-alert-title">
                {{
                  (result.signer.state === 'declined'
                    ? 'ged.public.sign.declinedDone'
                    : 'ged.public.sign.signedDone'
                  ) | transloco
                }}
              </h3>
              <p class="pdp-alert-text">
                {{ 'ged.public.sign.verificationCode' | transloco }}:
                <span class="pdp-mono-inline pdp-strong">{{ result.request }}</span>
              </p>
              <a
                mat-stroked-button
                class="pdp-top"
                [routerLink]="['/verify', 'ged', result.request]"
              >
                {{ 'ged.public.sign.verifyLink' | transloco }}
              </a>
            </div>
          } @else if (view.hasValue() && view.value(); as data) {
            <div class="pdp-stack">
              <div class="pdp-section">
                <p class="pdp-meta pdp-flush">
                  {{ 'ged.public.sign.requestedBy' | transloco }}
                  <strong>{{ data.tenantName }}</strong>
                </p>
                <h2 class="pdp-heading">{{ data.title }}</h2>
                <div class="pdp-grid pdp-meta">
                  @if (data.typeName) {
                    <div>
                      <strong>{{ 'ged.public.sign.type' | transloco }}:</strong>
                      {{ data.typeName }}
                    </div>
                  }
                  @if (data.dueDate) {
                    <div>
                      <strong>{{ 'ged.public.sign.dueDate' | transloco }}:</strong>
                      {{ data.dueDate | date: 'shortDate' }}
                    </div>
                  }
                  @if (data.signer.expiresAt) {
                    <div>
                      <strong>{{ 'ged.public.sign.expiresAt' | transloco }}:</strong>
                      {{ data.signer.expiresAt | date: 'short' }}
                    </div>
                  }
                </div>
                @if (data.message) {
                  <p class="pdp-pre-line">{{ data.message }}</p>
                }
              </div>

              <div class="pdp-stack-sm">
                <div class="pdp-actions">
                  <button
                    mat-stroked-button
                    type="button"
                    [disabled]="opening()"
                    (click)="openDocument(data)"
                  >
                    <mat-icon>description</mat-icon>
                    {{ 'ged.public.sign.open' | transloco }}
                  </button>
                  @if (opened(); as doc) {
                    <a
                      class="pdp-link"
                      [href]="doc.url"
                      target="_blank"
                      rel="noopener"
                    >
                      {{ 'ged.public.sign.openAgain' | transloco }}
                    </a>
                  }
                  @if (data.document.pageCount) {
                    <span class="pdp-small pdp-muted">
                      {{ 'ged.public.sign.pages' | transloco }}: {{ data.document.pageCount }}
                    </span>
                  }
                </div>
                @if (!opened() && !documentErrorKey()) {
                  <p class="pdp-small pdp-muted pdp-flush">{{ 'ged.public.sign.openFirst' | transloco }}</p>
                }
                @if (documentErrorKey(); as key) {
                  <p class="pdp-error-text" role="alert">{{ key | transloco }}</p>
                }
              </div>

              <div class="pdp-panel">
                <h3 class="pdp-section-title">
                  {{ 'ged.public.sign.you' | transloco }}
                </h3>
                <div class="pdp-grid">
                  <div>
                    <strong>{{ 'Name' | transloco }}:</strong> {{ data.signer.name }}
                  </div>
                  <div>
                    <strong>{{ 'Email' | transloco }}:</strong> {{ data.signer.email }}
                  </div>
                </div>
              </div>

              <div>
                <h3 class="pdp-section-title">
                  {{ 'ged.signature.signers' | transloco }}
                </h3>
                <ul class="pdp-list">
                  @for (item of data.signers; track $index) {
                    <li class="pdp-list-item">
                      <span class="pdp-strong">{{ item.name }}</span>
                      <span class="pdp-badge">
                        {{ signerStateKey(item.state) | transloco }}
                      </span>
                    </li>
                  }
                </ul>
              </div>

              @if (data.signer.state !== 'pending' || data.state !== 'sent') {
                <div class="pdp-closed">
                  {{ closedKey(data) | transloco }}
                </div>
              } @else {
                <div class="pdp-footer">
                  @if (errorKey(); as key) {
                    <p class="pdp-error-text" role="alert">{{ key | transloco }}</p>
                  }
                  @if (declining()) {
                    <label class="pdp-field-label" for="ged-decline-reason">
                      {{ 'ged.public.sign.reason' | transloco }}
                    </label>
                    <textarea
                      id="ged-decline-reason"
                      class="pdp-textarea"
                      rows="4"
                      maxlength="500"
                      [ngModel]="reason()"
                      (ngModelChange)="reason.set($event)"
                    ></textarea>
                    <div class="pdp-buttons">
                      <button
                        mat-button
                        type="button"
                        [disabled]="submitting()"
                        (click)="declining.set(false)"
                      >
                        {{ 'Cancel' | transloco }}
                      </button>
                      <button
                        mat-flat-button
                        color="warn"
                        type="button"
                        [disabled]="submitting()"
                        (click)="act('decline', data)"
                      >
                        {{ 'ged.public.sign.confirmDecline' | transloco }}
                      </button>
                    </div>
                  } @else {
                    <mat-checkbox
                      color="primary"
                      [ngModel]="agreed()"
                      (ngModelChange)="agreed.set($event)"
                    >
                      <span class="pdp-check-text">
                        {{ 'ged.public.sign.agree' | transloco }}
                      </span>
                    </mat-checkbox>
                    <div class="pdp-buttons">
                      <button
                        mat-button
                        color="warn"
                        type="button"
                        [disabled]="submitting()"
                        (click)="declining.set(true)"
                      >
                        {{ 'ged.public.sign.decline' | transloco }}
                      </button>
                      <button
                        mat-flat-button
                        color="primary"
                        type="button"
                        [disabled]="!agreed() || submitting() || !opened()"
                        (click)="act('sign', data)"
                      >
                        {{ 'ged.public.sign.sign' | transloco }}
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class GedSigningPage {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  /** Captured from the URL fragment before the app started (`main.ts`); memory only. */
  readonly token = signal(gedSigningToken());
  readonly agreed = signal(false);
  readonly declining = signal(false);
  readonly reason = signal('');
  readonly submitting = signal(false);
  readonly opening = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly documentErrorKey = signal<string | null>(null);
  readonly done = signal<GedSigningView | null>(null);
  /** The PDF the browser received: object URL to open again and the SHA-256 of its bytes. */
  readonly opened = signal<{ url: string; sha256: string } | null>(null);
  private objectUrl: string | null = null;

  readonly view = resource({
    params: () => ({ token: this.token() }),
    loader: async ({ params }) => {
      if (!params.token) throw Object.assign(new Error('GED signature link is missing'), { status: 404 });
      const response = await firstValueFrom(
        this.http.get<{ data: GedSigningView }>(resolveApiUrl('public/ged/signatures/session'), {
          headers: tokenHeaders(params.token),
          context: silentErrorsContext(),
        }),
      );
      return response.data;
    },
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revoke());
  }

  loadErrorKey(): string {
    return gedPublicSignatureErrorKey(this.view.error());
  }

  signerStateKey(state: string): string {
    return gedSignerStateKey(state);
  }

  closedKey(data: GedSigningView): string {
    if (data.signer.state === 'signed') return 'ged.public.sign.alreadySigned';
    if (data.signer.state === 'declined') return 'ged.public.sign.alreadyDeclined';
    return 'ged.public.sign.closed';
  }

  /**
   * Downloads the PDF (the API records the opening), hashes the bytes received and offers them
   * for download/open. Assinar needs this hash: it is the `seenSha256` sent back.
   */
  async openDocument(data: GedSigningView): Promise<void> {
    if (this.opening()) return;
    this.opening.set(true);
    this.documentErrorKey.set(null);
    try {
      const blob = await firstValueFrom(
        this.http.get(resolveApiUrl('public/ged/signatures/session/document'), {
          headers: tokenHeaders(this.token()),
          context: silentErrorsContext(),
          responseType: 'blob',
        }),
      );
      const sha256 = await gedSha256Hex(blob);
      this.revoke();
      this.objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      this.opened.set({ url: this.objectUrl, sha256 });
      this.download(this.objectUrl, data.title);
    } catch (error) {
      this.opened.set(null);
      this.documentErrorKey.set(await documentErrorKeyOf(error));
    } finally {
      this.opening.set(false);
    }
  }

  async act(action: 'sign' | 'decline', data: GedSigningView): Promise<void> {
    const seen = this.opened()?.sha256 ?? '';
    if (this.submitting() || (action === 'sign' && (!this.agreed() || !seen))) return;
    this.submitting.set(true);
    this.errorKey.set(null);
    try {
      const body = gedPublicSignatureActionBody(action, seen, this.reason());
      const response = await firstValueFrom(
        this.http.post<{ data: GedSigningView }>(
          resolveApiUrl('public/ged/signatures/session/action'),
          body,
          { headers: tokenHeaders(this.token()), context: silentErrorsContext() },
        ),
      );
      this.done.set(response.data);
    } catch (error) {
      this.errorKey.set(gedPublicSignatureErrorKey(error));
      if ((error as { status?: number })?.status === 409) {
        // The document changed or the request closed: read the current file again before signing.
        this.agreed.set(false);
        this.revoke();
        this.opened.set(null);
      }
    } finally {
      this.submitting.set(false);
    }
  }

  private download(url: string, title: string): void {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100) || 'document'}.pdf`;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  private revoke(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}

/** A failed blob download carries its JSON problem as a Blob: read the API code from it. */
async function documentErrorKeyOf(error: unknown): Promise<string> {
  const failure = error as { status?: number; error?: unknown } | null;
  if (failure?.error instanceof Blob) {
    try {
      const body = JSON.parse(await failure.error.text()) as { code?: unknown };
      return gedPublicSignatureErrorKey({ status: failure.status, error: { code: body.code } });
    } catch {
      /* not a problem document */
    }
  }
  return failure?.status === 404 ? 'ged.public.sign.error.invalid' : 'ged.public.sign.documentFailed';
}
