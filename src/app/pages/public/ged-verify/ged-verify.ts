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
  styleUrl: '../public-document-page.scss',
  template: `
    <div class="pdp-page">
      <div class="pdp-wrap">
        <div class="pdp-header">
          <h1 class="pdp-title">
            {{ 'ged.public.verify.title' | transloco }}
          </h1>
          <p class="pdp-code">{{ code() }}</p>
        </div>
        <div class="pdp-card">
          @if (verification.isLoading()) {
            <div class="pdp-center"><mat-spinner diameter="48"></mat-spinner></div>
          } @else if (verification.error()) {
            <div class="pdp-alert pdp-alert-warn" role="alert">
              <mat-icon class="pdp-big-icon">warning</mat-icon>
              <h3 class="pdp-alert-title">
                {{ 'ged.public.verify.notFound' | transloco }}
              </h3>
            </div>
          } @else if (verification.hasValue() && verification.value(); as data) {
            <dl class="pdp-grid">
              <div>
                <dt>{{ 'Status' | transloco }}</dt>
                <dd>{{ stateKey(data) | transloco }}</dd>
              </div>
              <div>
                <dt>{{ 'ged.signature.provider' | transloco }}</dt>
                <dd>{{ providerLabel(data) }}</dd>
              </div>
              <div>
                <dt>{{ 'ged.signature.levelLabel' | transloco }}</dt>
                <dd>{{ levelKey(data) | transloco }}</dd>
              </div>
              @if (data.RdtName) {
                <div>
                  <dt>{{ 'ged.public.sign.type' | transloco }}</dt>
                  <dd>{{ data.RdtName }}</dd>
                </div>
              }
              <div class="pdp-span-2">
                <dt>{{ 'ged.public.verify.originalSha' | transloco }}</dt>
                <dd class="pdp-mono">{{ data.GsrOriginalSha256 }}</dd>
              </div>
              @if (data.GsrSignedSha256) {
                <div class="pdp-span-2">
                  <dt>{{ 'ged.public.verify.signedSha' | transloco }}</dt>
                  <dd class="pdp-mono">{{ data.GsrSignedSha256 }}</dd>
                </div>
              }
              @if (data.GsrSentAt) {
                <div>
                  <dt>{{ 'ged.signature.sentAt' | transloco }}</dt>
                  <dd>{{ data.GsrSentAt | date: 'medium' }}</dd>
                </div>
              }
              @if (data.GsrSignedAt) {
                <div>
                  <dt>{{ 'ged.signature.signedAt' | transloco }}</dt>
                  <dd>{{ data.GsrSignedAt | date: 'medium' }}</dd>
                </div>
              }
              @if (data.GsrCompletedAt) {
                <div>
                  <dt>{{ 'ged.public.verify.completedAt' | transloco }}</dt>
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
