import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, min, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { SettingsPageComponent } from '../../../shared/pages/settings-page';
import { DetailPageComponent } from '../../../shared/pages/detail-page';
import {
  MnsSearchSelectFieldComponent,
  MnsSearchSelectFieldOption,
} from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { openQuickCreate } from '../../../shared/crud/configurable-crud/configurable-crud-quick-create-host';
import { ApiService } from '../../../services/api.service';
import { AppI18nService } from '../../../services/app-i18n.service';
import { TenantAiProvidersPage } from '../tenant-ai-providers/tenant-ai-providers';
import { TenantAiFeaturesPage } from '../tenant-ai-features/tenant-ai-features';
import { TenantAiUsagePage } from '../tenant-ai-usage/tenant-ai-usage';
import {
  TenantAiService,
  TenantAiPolicy,
  TenantAiSection,
  TENANT_AI_SECTIONS,
  PLATFORM_POLICY,
  POLICY_MODE_OPTIONS,
  tenantAiError,
} from './tenant-ai.service';

@Component({
  selector: 'app-tenant-ai',
  standalone: true,
  imports: [
    FieldHelpComponent,
    FormField,
    MatButtonModule,
    MatSlideToggleModule,
    MatFormFieldModule,
    MatInputModule,
    TranslocoPipe,
    SettingsPageComponent,
    DetailPageComponent,
    MnsSearchSelectFieldComponent,
    TenantAiProvidersPage,
    TenantAiFeaturesPage,
    TenantAiUsagePage,
  ],
  templateUrl: './tenant-ai.html',
  styleUrls: ['./tenant-ai.scss'],
})
export class TenantAiPage {
  private readonly api = inject(ApiService);
  private readonly service = inject(TenantAiService);
  private readonly i18n = inject(AppI18nService);
  private readonly dialog = inject(MatDialog);
  private readonly revealInvalid = injectRevealInvalidFields();
  readonly modeOptions = POLICY_MODE_OPTIONS;
  readonly model = signal<TenantAiPolicy>({ ...PLATFORM_POLICY });
  private readonly baseline = signal<TenantAiPolicy>({ ...PLATFORM_POLICY });
  readonly policyForm = form(this.model, (schema) => {
    min(schema.maxCallsPerHour, 1);
    validate(schema.maxCallsPerHour, ({ value }) =>
      value() != null && !Number.isInteger(value())
        ? { kind: 'integer', message: 'tenantAi.invalidLimit' }
        : null,
    );
  });
  readonly dirty = computed(() => JSON.stringify(this.model()) !== JSON.stringify(this.baseline()));
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly entitled = signal(false);
  readonly error = signal<string | null>(null);
  readonly providers = signal<MnsSearchSelectFieldOption[]>([]);
  readonly summary = signal<
    { source: string; calls: number; errors: number; tokens: number; cost: number }[]
  >([]);
  readonly summaryError = signal(false);
  readonly selectedSection = signal<TenantAiSection>('policy');
  readonly sections = TENANT_AI_SECTIONS;
  private providerRequest = 0;
  constructor() {
    void this.reload();
  }
  async reload(): Promise<void> {
    if (this.dirty() || this.saving()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const [policy, features] = await Promise.all([
        this.service.policy(),
        this.service.features(),
      ]);
      const entitled =
        features.length > 0 &&
        features.every((row) => row['byokEntitled'] === true || row['byokEntitled'] === 1);
      this.entitled.set(entitled);
      this.apply(entitled ? policy : { ...PLATFORM_POLICY });
      await this.searchProviders('');
    } catch (error) {
      this.handleError(error);
    } finally {
      this.loading.set(false);
    }
  }
  async searchProviders(search: string): Promise<void> {
    const request = ++this.providerRequest;
    try {
      const response = await this.api.get<{
        data: { items: { AiTenantProviderUUID: string; Name: string }[] };
      }>(`ai/providers?status=1&search=${encodeURIComponent(search)}&limit=100`);
      if (request === this.providerRequest)
        this.providers.set(
          response.data.items.map((row) => ({ value: row.AiTenantProviderUUID, label: row.Name })),
        );
    } catch (error) {
      this.handleError(error);
    }
  }
  async createProvider(): Promise<void> {
    const { loadComponent, routeData } = quickCreateFor('AiTenantProviderAtpUUID');
    const result = await openQuickCreate(this.dialog, { loadComponent, routeData });
    const option = result?.option;
    if (option) {
      await this.searchProviders('');
      this.model.update((value) => ({ ...value, defaultProviderUUID: String(option.value) }));
    }
  }
  cancel(): void {
    this.model.set({ ...this.baseline() });
  }
  async save(): Promise<void> {
    if (this.loading() || this.saving() || !this.entitled()) return;
    if (!this.policyForm().valid()) {
      this.revealInvalid(this.policyForm());
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      this.apply(
        await this.service.savePolicy({
          ...this.model(),
          maxCallsPerHour: this.model().maxCallsPerHour || null,
        }),
      );
    } catch (error) {
      this.handleError(error);
    } finally {
      this.saving.set(false);
    }
  }
  async loadSummary(): Promise<void> {
    this.summaryError.set(false);
    try {
      const response = await this.api.get<{
        data: {
          items: {
            KeySource: string;
            Calls: number;
            Errors: number;
            Tokens: number;
            EstimatedCostUsd: number;
          }[];
        };
      }>('ai/usage/summary?days=30');
      this.summary.set(
        ['platform', 'tenant'].map((source) => {
          const rows = response.data.items.filter((row) => row.KeySource === source);
          return {
            source,
            calls: rows.reduce((n, r) => n + Number(r.Calls), 0),
            errors: rows.reduce((n, r) => n + Number(r.Errors), 0),
            tokens: rows.reduce((n, r) => n + Number(r.Tokens), 0),
            cost: rows.reduce((n, r) => n + Number(r.EstimatedCostUsd || 0), 0),
          };
        }),
      );
    } catch {
      this.summaryError.set(true);
    }
  }
  selectSection(section: TenantAiSection): void {
    this.selectedSection.set(section);
    if (section === 'usage') void this.loadSummary();
  }
  private apply(policy: TenantAiPolicy): void {
    this.baseline.set({ ...policy });
    this.model.set({ ...policy });
  }
  private handleError(error: unknown): void {
    const key = tenantAiError(error);
    if (key === 'tenantAi.notContracted') {
      this.entitled.set(false);
      this.apply({ ...PLATFORM_POLICY });
    }
    this.error.set(this.i18n.t(key || 'tenantAi.loadFailed'));
  }
}
