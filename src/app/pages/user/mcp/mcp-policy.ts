import { Component, DestroyRef, computed, effect, inject, resource, signal } from '@angular/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { apiErrorFields } from '../../../services/api-error-fields';
import { AppI18nService } from '../../../services/app-i18n.service';
import { McpPolicy, McpTenantService } from '../../../services/mcp/mcp-tenant.service';
import { SystemParameterService } from '../../../services/system-parameter.service';
import { SettingsPageComponent } from '../../../shared/pages/settings-page';
import { settingsErrorMessage } from '../../../shared/pages/settings-form';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { BillingService } from '../../billing/shared/billing.service';

const emptyPolicy = (): McpPolicy => ({ enabled: false, allowWrite: false, modules: [] });

@Component({
  selector: 'app-mcp-policy',
  standalone: true,
  imports: [
    SettingsPageComponent,
    MatSlideToggleModule,
    TranslocoPipe,
    MnsSearchSelectFieldComponent,
    MatFormFieldModule,
  ],
  templateUrl: './mcp-policy.html',
})
export class McpPolicyComponent {
  private readonly service = inject(McpTenantService);
  private readonly billing = inject(BillingService);
  private readonly context = inject(SystemParameterService);
  private readonly destroy = inject(DestroyRef);
  private readonly revealInvalid = injectRevealInvalidFields();
  private readonly i18n = inject(AppI18nService);
  private baseline: McpPolicy | null = null;
  private baselineContext = '';
  readonly form = signal<McpPolicy>(emptyPolicy());
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly invalidFields = signal<ReadonlySet<string>>(new Set());
  readonly policy = resource({
    params: () => this.context.context(),
    loader: () => this.service.policy(),
  });
  readonly grants = resource({
    params: () => this.context.context(),
    loader: () => this.billing.listEntitlementGrants(),
  });
  readonly ready = computed(() => this.policy.hasValue() && !this.policy.isLoading());
  readonly dirty = computed(
    () => this.ready() && JSON.stringify(this.form()) !== JSON.stringify(this.policy.value()),
  );
  readonly moduleOptions = computed(() => {
    const grants = this.grants.hasValue() ? this.grants.value() : [];
    const modules = grants
      .map((grant) => grant.module)
      .filter((value): value is string => Boolean(value));
    return [...new Set([...modules, ...this.form().modules])]
      .sort((a, b) => a.localeCompare(b))
      .map((value) => ({ value, label: value }));
  });

  constructor() {
    effect(() => {
      const context = this.context.context();
      const policy = this.policy.hasValue() ? this.policy.value() : null;
      if (context !== this.baselineContext) this.clearFeedback();
      this.baseline = policy ? structuredClone(policy) : null;
      this.baselineContext = context;
      this.form.set(policy ? structuredClone(policy) : emptyPolicy());
      this.invalidFields.set(new Set());
    });
  }

  update(patch: Partial<McpPolicy>): void {
    if (!this.ready() || this.saving()) return;
    this.form.update((value) => ({ ...value, ...patch }));
    this.invalidFields.update((fields) => new Set([...fields].filter((key) => !(key in patch))));
    this.success.set(null);
  }

  setModules(value: unknown): void {
    this.update({
      modules: Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : [],
    });
  }

  cancel(): void {
    if (this.saving() || !this.baseline) return;
    this.form.set(structuredClone(this.baseline));
    this.clearFeedback();
  }

  refresh(): void {
    if (this.dirty() || this.saving()) return;
    this.clearFeedback();
    this.policy.reload();
    this.grants.reload();
  }

  private clearFeedback(): void {
    this.error.set(null);
    this.success.set(null);
    this.invalidFields.set(new Set());
  }

  async save(): Promise<void> {
    if (!this.ready() || !this.dirty() || this.saving()) return;
    const context = this.context.contextKey();
    if (context !== this.baselineContext) return;
    const payload = structuredClone(this.form());
    const current = () => !this.destroy.destroyed && context === this.context.contextKey();
    this.clearFeedback();
    this.saving.set(true);
    try {
      await this.service.savePolicy(payload);
      if (!current()) return;
      this.baseline = payload;
      this.policy.set(payload);
      this.success.set('mcp.tenant.saved');
    } catch (error) {
      if (!current()) return;
      const fields = apiErrorFields(error)
        .map((field) => field.split('.')[0])
        .filter((field) => ['enabled', 'allowWrite', 'modules'].includes(field));
      this.invalidFields.set(new Set(fields));
      this.error.set(settingsErrorMessage(error, this.i18n.t('mcp.tenant.saveError')));
      if (fields.length) this.revealInvalid();
    } finally {
      if (!this.destroy.destroyed) this.saving.set(false);
    }
  }
}
