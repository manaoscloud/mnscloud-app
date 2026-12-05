import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoPipe } from '@jsverse/transloco';
import { CyberSecurityFileProtectionEventsPage } from './file-protection-events';
import { CyberSecurityFileProtectionPoliciesPage } from './file-protection-policies';

/** Cibersegurança › Plataforma › Proteção de arquivos: policies and scan events. */
@Component({
  selector: 'app-cyber-security-file-protection',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCardModule,
    MatTabsModule,
    TranslocoPipe,
    CyberSecurityFileProtectionPoliciesPage,
    CyberSecurityFileProtectionEventsPage,
  ],
  template: `
    <section class="app-page">
      <mat-card class="app-card">
        <div class="app-header">
          <div>
            <h1>{{ 'File protection' | transloco }}</h1>
            <p>
              {{
                'Antivirus mode, size limit and handling of infected files per module.' | transloco
              }}
            </p>
          </div>
        </div>
        <mat-tab-group animationDuration="0ms" mat-stretch-tabs="false">
          <mat-tab [label]="'Policies' | transloco">
            <ng-template matTabContent>
              <app-cyber-security-file-protection-policies />
            </ng-template>
          </mat-tab>
          <mat-tab [label]="'Events' | transloco">
            <ng-template matTabContent>
              <app-cyber-security-file-protection-events />
            </ng-template>
          </mat-tab>
        </mat-tab-group>
      </mat-card>
    </section>
  `,
})
export class CyberSecurityFileProtectionPage {}
