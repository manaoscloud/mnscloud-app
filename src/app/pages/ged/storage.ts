import { Component, computed, inject, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../services/api.service';
import { AppI18nService } from '../../services/app-i18n.service';
import { DetailPageComponent } from '../../shared/pages/detail-page';
import { SettingsPageComponent } from '../../shared/pages/settings-page';
import { FieldHelpComponent } from '../../shared/forms/field-help';

type StorageSummary = {
  CapacityBytes: number;
  UsedBytes: number;
  IncludedBytes: number;
  PackBytes: number;
  PackCount: number;
  DefaultStorageLimitBytes: number | null;
};

const EMPTY: StorageSummary = {
  CapacityBytes: 0,
  UsedBytes: 0,
  IncludedBytes: 21474836480,
  PackBytes: 10737418240,
  PackCount: 0,
  DefaultStorageLimitBytes: null,
};

@Component({
  selector: 'app-ged-storage',
  standalone: true,
  imports: [
    DetailPageComponent,
    SettingsPageComponent,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    TranslocoPipe,
    FieldHelpComponent,
  ],
  templateUrl: './storage.html',
})
export class GedStoragePage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  readonly summary = signal<StorageSummary>(EMPTY);
  readonly defaultLimitGb = signal<number | null>(null);

  setDefaultLimit(value: string): void {
    const parsed = value === '' ? null : Number(value);
    this.defaultLimitGb.set(parsed === null || Number.isFinite(parsed) ? parsed : null);
  }
  readonly baseline = signal<string>('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  private revision = 1;
  readonly progress = computed(() => {
    const value = this.summary();
    return value.CapacityBytes > 0
      ? Math.min(100, (value.UsedBytes / value.CapacityBytes) * 100)
      : 0;
  });
  readonly dirty = computed(() => String(this.defaultLimitGb()) !== this.baseline());

  constructor() {
    void this.reload();
  }

  async reload(): Promise<void> {
    if (this.dirty() || this.saving()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      // The API answers the record itself in `data` (no `item` wrapper).
      const [storage, settings] = await Promise.all([
        this.api.get<{ data?: StorageSummary }>('ged/storage'),
        this.api.get<{
          data?: { DefaultStorageLimitBytes: number | null; Revision?: number };
        }>('ged/settings'),
      ]);
      const summary = storage.data ?? EMPTY;
      const bytes = settings.data?.DefaultStorageLimitBytes ?? null;
      this.revision = Number(settings.data?.Revision ?? 0);
      this.summary.set(summary);
      this.defaultLimitGb.set(bytes == null ? null : Number(bytes) / 1024 ** 3);
      this.baseline.set(String(this.defaultLimitGb()));
    } catch (cause) {
      this.error.set(this.i18n.t('ged.storage.loadFailed'));
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    if (this.loading() || this.saving()) return;
    const value = this.defaultLimitGb();
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      this.error.set(this.i18n.t('ged.storage.invalidLimit'));
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    try {
      const response = await this.api.put<{
        data?: { DefaultStorageLimitBytes: number | null };
      }>('ged/settings', {
        defaultStorageLimitBytes: value == null ? null : Math.round(value * 1024 ** 3),
        revision: this.revision,
      });
      const bytes =
        response.data?.DefaultStorageLimitBytes ??
        (value == null ? null : Math.round(value * 1024 ** 3));
      this.defaultLimitGb.set(bytes == null ? null : Number(bytes) / 1024 ** 3);
      this.baseline.set(String(this.defaultLimitGb()));
      // The setting revision moves by one on every save (0 -> 1 on the first one).
      this.revision += 1;
      this.success.set('ged.storage.saved');
    } catch {
      this.error.set(this.i18n.t('ged.storage.saveFailed'));
    } finally {
      this.saving.set(false);
    }
  }

  cancel(): void {
    const value = this.baseline();
    this.defaultLimitGb.set(value === 'null' ? null : Number(value));
    this.error.set(null);
  }

  formatGb(bytes: number | null | undefined): string {
    if (bytes == null) return '—';
    const gb = Number(bytes) / 1024 ** 3;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(2)} GB`;
  }
}
