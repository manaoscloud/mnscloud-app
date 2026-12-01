import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, resource, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { silentErrorsContext } from '../../../core/interceptors/silent-errors';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';
import {
  gedSignatureLevelKey,
  gedSignatureProviderLabel,
  gedSignatureState,
} from '../../ged/signature-helpers';

export interface GedVerificationData {
  GsrState: string;
  GsrProvider: string;
  GsrLevel: string;
  GsrOriginalSha256: string;
  GsrSignedSha256: string | null;
  GsrSentAt: string | null;
  GsrSignedAt: string | null;
  GsrCompletedAt: string | null;
  RdtName: string | null;
}

/** Public verification of a GED signature by its code (`/verify/ged/:code`, no personal data). */
@Component({
  selector: 'app-ged-verify',
  standalone: true,
  imports: [DatePipe, MatIconModule, MatProgressSpinnerModule, TranslocoPipe],
  template: `
    <div class="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div class="sm:mx-auto sm:w-full sm:max-w-3xl">
        <div class="text-center mb-8">
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">
            {{ 'ged.public.verify.title' | transloco }}
          </h1>
          <p class="mt-2 text-sm font-mono text-slate-600">{{ code() }}</p>
        </div>
        <div class="bg-white py-8 px-6 shadow sm:rounded-lg sm:px-10 border border-slate-200">
          @if (verification.isLoading()) {
            <div class="flex justify-center py-12"><mat-spinner diameter="48"></mat-spinner></div>
          } @else if (verification.error()) {
            <div class="rounded-md bg-amber-50 p-6 text-center border border-amber-200" role="alert">
              <mat-icon class="text-amber-500 text-5xl mb-2">warning</mat-icon>
              <h3 class="text-lg font-bold text-amber-900">
                {{ 'ged.public.verify.notFound' | transloco }}
              </h3>
            </div>
          } @else if (verification.hasValue() && verification.value(); as data) {
            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt class="font-semibold">{{ 'Status' | transloco }}</dt>
                <dd>{{ stateKey(data) | transloco }}</dd>
              </div>
              <div>
                <dt class="font-semibold">{{ 'ged.signature.provider' | transloco }}</dt>
                <dd>{{ providerLabel(data) }}</dd>
              </div>
              <div>
                <dt class="font-semibold">{{ 'ged.signature.levelLabel' | transloco }}</dt>
                <dd>{{ levelKey(data) | transloco }}</dd>
              </div>
              @if (data.RdtName) {
                <div>
                  <dt class="font-semibold">{{ 'ged.public.sign.type' | transloco }}</dt>
                  <dd>{{ data.RdtName }}</dd>
                </div>
              }
              <div class="sm:col-span-2">
                <dt class="font-semibold">{{ 'ged.public.verify.originalSha' | transloco }}</dt>
                <dd class="font-mono text-xs break-all">{{ data.GsrOriginalSha256 }}</dd>
              </div>
              @if (data.GsrSignedSha256) {
                <div class="sm:col-span-2">
                  <dt class="font-semibold">{{ 'ged.public.verify.signedSha' | transloco }}</dt>
                  <dd class="font-mono text-xs break-all">{{ data.GsrSignedSha256 }}</dd>
                </div>
              }
              @if (data.GsrSentAt) {
                <div>
                  <dt class="font-semibold">{{ 'ged.signature.sentAt' | transloco }}</dt>
                  <dd>{{ data.GsrSentAt | date: 'medium' }}</dd>
                </div>
              }
              @if (data.GsrSignedAt) {
                <div>
                  <dt class="font-semibold">{{ 'ged.signature.signedAt' | transloco }}</dt>
                  <dd>{{ data.GsrSignedAt | date: 'medium' }}</dd>
                </div>
              }
              @if (data.GsrCompletedAt) {
                <div>
                  <dt class="font-semibold">{{ 'ged.public.verify.completedAt' | transloco }}</dt>
                  <dd>{{ data.GsrCompletedAt | date: 'medium' }}</dd>
                </div>
              }
            </dl>
          }
        </div>
      </div>
    </div>
  `,
})
export class GedVerifyPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly code = signal(this.route.snapshot.paramMap.get('code') ?? '');

  readonly verification = resource({
    params: () => ({ code: this.code() }),
    loader: async ({ params }) => {
      const response = await firstValueFrom(
        this.http.get<{ data: GedVerificationData }>(
          resolveApiUrl(`public/ged/signatures/verify/${encodeURIComponent(params.code)}`),
          { context: silentErrorsContext() },
        ),
      );
      return response.data;
    },
  });

  stateKey(data: GedVerificationData): string {
    return `ged.signature.state.${gedSignatureState({ GsrState: data.GsrState })}`;
  }

  providerLabel(data: GedVerificationData): string {
    return gedSignatureProviderLabel(data.GsrProvider);
  }

  levelKey(data: GedVerificationData): string {
    return gedSignatureLevelKey(data.GsrLevel) || 'ged.signature.level.simple';
  }
}
