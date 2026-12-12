import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';

interface SignerCeremonyData {
  CtsUUID: string;
  CtsID: string;
  CtsRole: string;
  CtsRoutingOrder: number;
  CtsName: string;
  CtsEmail: string;
  CtsPhone?: string;
  CtsTaxID?: string;
  CtsRequiredLevel: string;
  CtsMfaMethods: string;
  CtsStatus: string;
  CtsSignedAt?: string;
  Envelope: {
    CteUUID: string;
    CteTitle: string;
    CteStatus: string;
    CteOriginalSha256: string;
    CteVerificationCode: string;
    CteRequireTimestamp: number;
    CteRoutingType: string;
    CteExpiresAt?: string;
    CteOriginalStoragePath?: string;
    DocumentTitle: string;
    DocumentNumber?: string;
  };
  AllSigners: Array<{
    CtsName: string;
    CtsRole: string;
    CtsRoutingOrder: number;
    CtsStatus: string;
    CtsSignedAt?: string;
  }>;
}

@Component({
  selector: 'app-contract-signing',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatCheckboxModule,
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
            Cerimônia de Assinatura Eletrônica
          </h1>
          <p class="pdp-subtitle">
            Validade Jurídica conforme MP 2.200-2/2001, Lei 14.063/2020 e Lei 14.620/2023 (Art. 784, §4º CPC)
          </p>
        </div>

        <div class="pdp-card">
          @if (ceremonyResource.isLoading()) {
            <div class="pdp-center">
              <mat-spinner diameter="48"></mat-spinner>
              <p class="pdp-loading-text">Carregando dados da cerimônia de assinatura...</p>
            </div>
          } @else if (errorMessage() || ceremonyResource.error()) {
            <div class="pdp-alert pdp-alert-error">
              <mat-icon class="pdp-big-icon">error_outline</mat-icon>
              <h3 class="pdp-alert-title">Assinatura Indisponível</h3>
              <p class="pdp-alert-text">{{ errorMessage() || 'Cerimônia de assinatura não encontrada ou expirada.' }}</p>
            </div>
          } @else if (completed()) {
            <div class="pdp-alert pdp-alert-success">
              <mat-icon class="pdp-big-icon">check_circle</mat-icon>
              <h3 class="pdp-alert-title">Documento Assinado com Sucesso!</h3>
              <p class="pdp-alert-text">
                Sua manifestação de vontade e evidências digitais foram autenticadas e encadeadas com hash criptográfico SHA-256 no diário de assinaturas.
              </p>
              @if (actionResult()?.envelopeStatus === 'completed') {
                <div class="pdp-alert-note">
                  Todos os signatários completaram a assinatura. O documento tornou-se um título executivo com integridade preservada.
                </div>
              }
            </div>
          } @else if (ceremonyResource.value(); as ceremony) {
            <div class="pdp-stack">
              <!-- Document Details -->
              <div class="pdp-section">
                <span class="pdp-badge pdp-badge-info pdp-badge-upper">
                  {{ ceremony.Envelope.CteStatus }}
                </span>
                <h2 class="pdp-heading">
                  {{ ceremony.Envelope.CteTitle }}
                </h2>
                <div class="pdp-grid pdp-meta">
                  <div><strong>Documento:</strong> {{ ceremony.Envelope.DocumentTitle }}</div>
                  <div><strong>Código Verificador:</strong> <span class="pdp-mono-inline">{{ ceremony.Envelope.CteVerificationCode }}</span></div>
                  <div class="pdp-span-2">
                    <strong>Hash SHA-256 Original:</strong>
                    <span class="pdp-mono pdp-muted">{{ ceremony.Envelope.CteOriginalSha256 }}</span>
                  </div>
                </div>
              </div>

              <!-- Signer Identification -->
              <div class="pdp-panel">
                <h3 class="pdp-section-title">Seus Dados de Signatário</h3>
                <div class="pdp-grid">
                  <div><strong>Nome:</strong> {{ ceremony.CtsName }}</div>
                  <div><strong>E-mail:</strong> {{ ceremony.CtsEmail }}</div>
                  @if (ceremony.CtsTaxID) {
                    <div><strong>CPF/CNPJ:</strong> {{ ceremony.CtsTaxID }}</div>
                  }
                  <div><strong>Papel:</strong> {{ ceremony.CtsRole }}</div>
                  <div><strong>Nível Exigido:</strong> {{ ceremony.CtsRequiredLevel }}</div>
                </div>
              </div>

              <!-- Parties Table -->
              <div>
                <h3 class="pdp-section-title">Quadro de Signatários</h3>
                <ul class="pdp-list">
                  @for (s of ceremony.AllSigners; track s.CtsName) {
                    <li class="pdp-list-item">
                      <div class="pdp-inline">
                        <mat-icon [class.pdp-icon-ok]="s.CtsStatus === 'signed'" [class.pdp-icon-pending]="s.CtsStatus !== 'signed'">
                          {{ s.CtsStatus === 'signed' ? 'check_circle' : 'schedule' }}
                        </mat-icon>
                        <span class="pdp-strong">{{ s.CtsName }}</span>
                        <span class="pdp-small pdp-muted">({{ s.CtsRole }})</span>
                      </div>
                      <span class="pdp-badge" [class.pdp-badge-ok]="s.CtsStatus === 'signed'">
                        {{ s.CtsStatus === 'signed' ? 'Assinado' : 'Pendente' }}
                      </span>
                    </li>
                  }
                </ul>
              </div>

              @if (ceremony.CtsStatus === 'signed') {
                <div class="pdp-closed pdp-alert-success">
                  Você já assinou este documento em {{ ceremony.CtsSignedAt | date:'dd/MM/yyyy HH:mm:ss' }}.
                </div>
              } @else {
                <!-- Agreement and Sign Action -->
                <div class="pdp-footer">
                  <div class="pdp-check">
                    <mat-checkbox [(ngModel)]="agreed" color="primary">
                      <span class="pdp-check-text">
                        Li e concordo com os termos do documento acima especificado, manifestando expressamente minha concordância e assinatura eletrônica avançada com plena validade jurídica e eficácia executiva.
                      </span>
                    </mat-checkbox>
                  </div>

                  <div class="pdp-buttons">
                    <button mat-button color="warn" (click)="decline()" [disabled]="submitting()">
                      Recusar Assinatura
                    </button>
                    <button mat-flat-button color="primary" [disabled]="!agreed() || submitting()" (click)="sign()">
                      @if (submitting()) {
                        <span>Registrando...</span>
                      } @else {
                        <span>Assinar Documento Eletronicamente</span>
                      }
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ContractSigningPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly token = signal<string>(this.route.snapshot.paramMap.get('token') ?? '');
  readonly submitting = signal<boolean>(false);
  readonly agreed = signal<boolean>(false);
  readonly completed = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly actionResult = signal<any>(null);

  readonly ceremonyResource = resource({
    params: () => ({ token: this.token() }),
    loader: async ({ params }) => {
      if (!params.token) throw new Error('Token de cerimônia não informado.');
      const url = resolveApiUrl(`public/contracts/sign/${params.token}`);
      const res = await firstValueFrom(this.http.get<{ status: string; data: SignerCeremonyData }>(url));
      if (res.data?.CtsStatus === 'pending') {
        const actionUrl = resolveApiUrl(`public/contracts/sign/${params.token}/action`);
        firstValueFrom(this.http.post(actionUrl, { eventType: 'signer.viewed', evidence: {} })).catch(() => {});
      }
      return res.data;
    },
  });

  async sign() {
    if (!this.agreed() || this.submitting()) return;
    this.submitting.set(true);
    await this.executeAction('signer.signed', {
      agreed: true,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
    });
  }

  async decline() {
    if (this.submitting()) return;
    this.submitting.set(true);
    await this.executeAction('signer.declined', {
      reason: 'Recusado pelo signatário',
      timestamp: new Date().toISOString(),
    });
  }

  private async executeAction(eventType: string, evidence?: Record<string, unknown>) {
    const token = this.token();
    const url = resolveApiUrl(`public/contracts/sign/${token}/action`);
    try {
      const res = await firstValueFrom(this.http.post<{ status: string; data: any }>(url, { eventType, evidence: evidence ?? {} }));
      this.submitting.set(false);
      this.actionResult.set(res.data);
      if (eventType === 'signer.signed') {
        this.completed.set(true);
      } else if (eventType === 'signer.declined') {
        this.errorMessage.set('A assinatura foi recusada pelo signatário.');
      }
    } catch (err: any) {
      this.submitting.set(false);
      this.errorMessage.set(err?.error?.error || 'Erro ao registrar ação de assinatura.');
    }
  }
}
