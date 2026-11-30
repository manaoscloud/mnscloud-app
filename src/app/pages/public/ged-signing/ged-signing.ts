import { DatePipe } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';
import { gedPublicSignatureActionBody, gedPublicSignatureErrorKey } from '../../ged/signature-helpers';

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

/** Reads the token from the URL fragment and strips it from the address bar. */
export function takeGedSigningToken(): string {
  const token = decodeURIComponent(window.location.hash.replace(/^#\/?/, '')).trim();
  if (token) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  return token;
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
  template: `
    <div class="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div class="sm:mx-auto sm:w-full sm:max-w-3xl">
        <div class="text-center mb-8">
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">
            {{ 'ged.public.sign.title' | transloco }}
          </h1>
        </div>

        <div class="bg-white py-8 px-6 shadow sm:rounded-lg sm:px-10 border border-slate-200">
          @if (view.isLoading()) {
            <div class="flex flex-col items-center justify-center py-12">
              <mat-spinner diameter="48"></mat-spinner>
              <p class="mt-4 text-slate-600 font-medium">
                {{ 'ged.public.sign.loading' | transloco }}
              </p>
            </div>
          } @else if (view.error()) {
            <div class="rounded-md bg-red-50 p-6 text-center" role="alert">
              <mat-icon class="text-red-500 text-4xl mb-2">error_outline</mat-icon>
              <p class="mt-2 text-sm text-red-700">{{ loadErrorKey() | transloco }}</p>
            </div>
          } @else if (done(); as result) {
            <div class="rounded-md bg-emerald-50 p-6 text-center" role="status">
              <mat-icon class="text-emerald-500 text-5xl mb-2">
                {{ result.signer.state === 'declined' ? 'info' : 'check_circle' }}
              </mat-icon>
              <h3 class="text-xl font-bold text-emerald-900">
                {{
                  (result.signer.state === 'declined'
                    ? 'ged.public.sign.declinedDone'
                    : 'ged.public.sign.signedDone'
                  ) | transloco
                }}
              </h3>
              <p class="mt-2 text-sm text-emerald-800">
                {{ 'ged.public.sign.verificationCode' | transloco }}:
                <span class="font-mono font-semibold">{{ result.request }}</span>
              </p>
              <a
                mat-stroked-button
                class="mt-4"
                [routerLink]="['/verify', 'ged', result.request]"
              >
                {{ 'ged.public.sign.verifyLink' | transloco }}
              </a>
            </div>
          } @else if (view.value(); as data) {
            <div class="space-y-6">
              <div class="border-b border-slate-200 pb-4">
                <p class="text-sm text-slate-600">
                  {{ 'ged.public.sign.requestedBy' | transloco }}
                  <strong>{{ data.tenantName }}</strong>
                </p>
                <h2 class="text-2xl font-bold text-slate-800 mt-2">{{ data.title }}</h2>
                <div class="mt-2 text-sm text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                  <p class="mt-3 text-sm text-slate-700 whitespace-pre-line">{{ data.message }}</p>
                }
              </div>

              @if (documentUrl(); as url) {
                <iframe
                  class="w-full border border-slate-200 rounded-md"
                  style="height: 70vh"
                  [src]="url"
                  [title]="data.title"
                ></iframe>
              } @else if (documentFailed()) {
                <p class="text-sm text-red-700" role="alert">
                  {{ 'ged.public.sign.documentFailed' | transloco }}
                </p>
              } @else {
                <mat-spinner diameter="32"></mat-spinner>
              }

              <div class="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <h3 class="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  {{ 'ged.public.sign.you' | transloco }}
                </h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-800">
                  <div>
                    <strong>{{ 'Name' | transloco }}:</strong> {{ data.signer.name }}
                  </div>
                  <div>
                    <strong>{{ 'Email' | transloco }}:</strong> {{ data.signer.email }}
                  </div>
                </div>
              </div>

              <div>
                <h3 class="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  {{ 'ged.signature.signers' | transloco }}
                </h3>
                <ul class="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  @for (item of data.signers; track $index) {
                    <li class="py-2.5 px-4 flex items-center justify-between text-sm">
                      <span class="font-medium text-slate-900">{{ item.name }}</span>
                      <span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">
                        {{ signerStateKey(item.state) | transloco }}
                      </span>
                    </li>
                  }
                </ul>
              </div>

              @if (data.signer.state !== 'pending' || data.state !== 'sent') {
                <div class="p-4 bg-slate-100 rounded text-center text-slate-800 font-medium">
                  {{ closedKey(data) | transloco }}
                </div>
              } @else {
                <div class="pt-4 border-t border-slate-200 space-y-4">
                  @if (errorKey(); as key) {
                    <p class="text-sm text-red-700" role="alert">{{ key | transloco }}</p>
                  }
                  @if (declining()) {
                    <label class="block text-sm font-medium text-slate-700" for="ged-decline-reason">
                      {{ 'ged.public.sign.reason' | transloco }}
                    </label>
                    <textarea
                      id="ged-decline-reason"
                      class="w-full border border-slate-300 rounded-md p-2 text-sm"
                      rows="4"
                      maxlength="500"
                      [ngModel]="reason()"
                      (ngModelChange)="reason.set($event)"
                    ></textarea>
                    <div class="flex flex-col sm:flex-row gap-3 justify-end">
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
                      <span class="text-xs text-slate-700 leading-normal">
                        {{ 'ged.public.sign.agree' | transloco }}
                      </span>
                    </mat-checkbox>
                    <div class="flex flex-col sm:flex-row gap-3 justify-end pt-2">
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
                        [disabled]="!agreed() || submitting() || !documentUrl()"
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
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * The link is `/sign/ged#<token>`: the fragment never reaches server or edge logs. It is read once,
   * removed from the address bar and kept in memory only.
   */
  readonly token = signal(takeGedSigningToken());
  readonly agreed = signal(false);
  readonly declining = signal(false);
  readonly reason = signal('');
  readonly submitting = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly done = signal<GedSigningView | null>(null);
  readonly documentUrl = signal<SafeResourceUrl | null>(null);
  readonly documentFailed = signal(false);
  private objectUrl: string | null = null;

  readonly view = resource({
    params: () => ({ token: this.token() }),
    loader: async ({ params }) => {
      if (!params.token) throw { status: 404 };
      const response = await firstValueFrom(
        this.http.get<{ data: GedSigningView }>(resolveApiUrl('public/ged/signatures/session'), {
          headers: tokenHeaders(params.token),
        }),
      );
      return response.data;
    },
  });

  /** The PDF is fetched as a blob: the edge CSP lets the page frame only itself and `blob:`. */
  private readonly documentBlob = resource({
    params: () => (this.view.value() ? { token: this.token(), sha: this.view.value()?.document.sha256 } : undefined),
    loader: async ({ params }) =>
      firstValueFrom(
        this.http.get(resolveApiUrl('public/ged/signatures/session/document'), {
          headers: tokenHeaders(params.token),
          responseType: 'blob',
        }),
      ),
  });

  constructor() {
    effect(() => {
      this.revoke();
      const blob = this.documentBlob.value();
      this.documentFailed.set(Boolean(this.documentBlob.error()));
      if (!blob) {
        this.documentUrl.set(null);
        return;
      }
      this.objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      this.documentUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
    });
    this.destroyRef.onDestroy(() => this.revoke());
  }

  loadErrorKey(): string {
    return gedPublicSignatureErrorKey(this.view.error());
  }

  signerStateKey(state: string): string {
    return state === 'signed' || state === 'declined'
      ? `ged.signature.signerState.${state}`
      : 'ged.signature.signerState.pending';
  }

  closedKey(data: GedSigningView): string {
    if (data.signer.state === 'signed') return 'ged.public.sign.alreadySigned';
    if (data.signer.state === 'declined') return 'ged.public.sign.alreadyDeclined';
    return 'ged.public.sign.closed';
  }

  async act(action: 'sign' | 'decline', data: GedSigningView): Promise<void> {
    if (this.submitting() || (action === 'sign' && (!this.agreed() || !this.documentUrl()))) return;
    this.submitting.set(true);
    this.errorKey.set(null);
    try {
      const body = gedPublicSignatureActionBody(action, data.document.sha256, this.reason());
      const response = await firstValueFrom(
        this.http.post<{ data: GedSigningView }>(
          resolveApiUrl('public/ged/signatures/session/action'),
          body,
          { headers: tokenHeaders(this.token()) },
        ),
      );
      this.done.set(response.data);
    } catch (error) {
      this.errorKey.set(gedPublicSignatureErrorKey(error));
      if ((error as { status?: number })?.status === 409) {
        this.agreed.set(false);
        this.view.reload();
      }
    } finally {
      this.submitting.set(false);
    }
  }

  private revoke(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
