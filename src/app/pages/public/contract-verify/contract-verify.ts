import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, resource, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';

interface ContractVerificationData {
  CteTitle: string;
  CteStatus: string;
  CteVerificationCode: string;
  CteOriginalSha256: string;
  CteSignedSha256?: string;
  CtePadesStatus?: string;
  CteTimestampStatus?: string;
  CteTimestampAppliedAt?: string;
  TrustProviderName?: string;
  CteCompletedAt?: string;
  CteDateCreated: string;
  DocumentNumber?: string;
  DocumentTitle: string;
  signers: Array<{
    CtsName: string;
    CtsEmail: string;
    CtsRole: string;
    CtsRequiredLevel: string;
    CtsStatus: string;
    CtsSignedAt?: string;
  }>;
}

@Component({
  selector: 'app-contract-verify',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
  ],
  styleUrl: '../public-document-page.scss',
  template: `
    <div class="pdp-page">
      <div class="pdp-wrap">
        <div class="pdp-header">
          <h1 class="pdp-title">
            Validação de Autenticidade de Documento
          </h1>
          <p class="pdp-subtitle">
            Conformidade com MP 2.200-2/2001, Lei 14.063/2020 e Art. 784, §4º do CPC
          </p>
        </div>

        <div class="pdp-card">
          @if (verifyResource.isLoading()) {
            <div class="pdp-center">
              <mat-spinner diameter="48"></mat-spinner>
              <p class="pdp-loading-text">Verificando integridade e assinaturas do documento...</p>
            </div>
          } @else if (verifyResource.error()) {
            <div class="pdp-alert pdp-alert-warn">
              <mat-icon class="pdp-big-icon">warning</mat-icon>
              <h3 class="pdp-alert-title">Documento Não Encontrado</h3>
              <p class="pdp-alert-text">Documento não localizado com o código informado ou hash inválido.</p>
            </div>
          } @else if (verifyResource.value(); as data) {
            <div class="pdp-stack">
              <div class="pdp-alert pdp-alert-success pdp-alert-row">
                <mat-icon class="pdp-big-icon">verified</mat-icon>
                <div>
                  <h2 class="pdp-alert-title">Documento Autêntico e Verificado</h2>
                  <p class="pdp-alert-text pdp-small">
                    A integridade criptográfica deste envelope e as assinaturas registradas foram validadas no diário imutável da plataforma.
                  </p>
                </div>
              </div>

              <!-- General Info -->
              <div class="pdp-grid pdp-panel">
                <div><strong>Título:</strong> {{ data.CteTitle }}</div>
                <div><strong>Documento Original:</strong> {{ data.DocumentTitle }}</div>
                <div><strong>Código de Verificação:</strong> <span class="pdp-mono-inline pdp-strong">{{ data.CteVerificationCode }}</span></div>
                <div><strong>Situação:</strong> <span class="pdp-strong pdp-upper">{{ data.CteStatus }}</span></div>
                <div><strong>Data de Criação:</strong> {{ data.CteDateCreated | date:'dd/MM/yyyy HH:mm:ss' }}</div>
                @if (data.CteCompletedAt) {
                  <div><strong>Concluído em:</strong> {{ data.CteCompletedAt | date:'dd/MM/yyyy HH:mm:ss' }}</div>
                }
                <div class="pdp-span-2">
                  <strong>Hash SHA-256 Original:</strong>
                  <span class="pdp-mono pdp-muted">{{ data.CteOriginalSha256 }}</span>
                </div>
                @if (data.CteSignedSha256) {
                  <div class="pdp-span-2">
                    <strong>Hash SHA-256 Final Assinado:</strong>
                    <span class="pdp-mono pdp-muted">{{ data.CteSignedSha256 }}</span>
                  </div>
                }
                @if (data.CtePadesStatus === 'sealed' || data.CteTimestampStatus === 'applied') {
                  <div class="pdp-span-2 pdp-actions">
                    @if (data.CtePadesStatus === 'sealed') {
                      <span class="pdp-badge pdp-badge-seal">
                        <mat-icon>verified_user</mat-icon>
                        PAdES B-LTV Selado (A1/ICP-Brasil)
                      </span>
                    }
                    @if (data.CteTimestampStatus === 'applied') {
                      <span class="pdp-badge pdp-badge-time">
                        <mat-icon>alarm_on</mat-icon>
                        Carimbo do Tempo ICP-Brasil (ACT {{ data.TrustProviderName || 'Credenciada' }})
                      </span>
                    }
                  </div>
                }
              </div>

              <!-- Signers Manifest -->
              <div>
                <h3 class="pdp-section-title">Signatários Certificados</h3>
                <ul class="pdp-list">
                  @for (s of data.signers; track s.CtsEmail) {
                    <li class="pdp-list-item">
                      <div class="pdp-inline">
                        <mat-icon [class.pdp-icon-ok]="s.CtsStatus === 'signed'" [class.pdp-icon-pending]="s.CtsStatus !== 'signed'">
                          {{ s.CtsStatus === 'signed' ? 'check_circle' : 'schedule' }}
                        </mat-icon>
                        <div>
                          <div class="pdp-strong">{{ s.CtsName }} ({{ s.CtsEmail }})</div>
                          <div class="pdp-small pdp-muted">
                            Papel: {{ s.CtsRole }} • Nível: {{ s.CtsRequiredLevel }}
                            @if (s.CtsSignedAt) {
                              • Assinado em {{ s.CtsSignedAt | date:'dd/MM/yyyy HH:mm:ss' }}
                            }
                          </div>
                        </div>
                      </div>
                      <span class="pdp-badge" [class.pdp-badge-ok]="s.CtsStatus === 'signed'">
                        {{ s.CtsStatus === 'signed' ? 'Assinado' : 'Pendente' }}
                      </span>
                    </li>
                  }
                </ul>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ContractVerifyPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly code = signal<string>(this.route.snapshot.paramMap.get('code') ?? '');

  readonly verifyResource = resource({
    params: () => ({ code: this.code() }),
    loader: async ({ params }) => {
      if (!params.code) throw new Error('Código verificador não informado.');
      const url = resolveApiUrl(`public/contracts/verify/${params.code}`);
      const res = await firstValueFrom(this.http.get<{ status: string; data: ContractVerificationData }>(url));
      return res.data;
    },
  });
}
