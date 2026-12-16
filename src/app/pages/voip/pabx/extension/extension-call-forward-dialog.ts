import { Component, Injector, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { apiErrorFields } from '../../../../services/api-error-fields';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { ConfigurableCrudOption } from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { ReportProblemButtonComponent } from '../../../../shared/support-report-dialog/report-problem-button';
import {
  CALL_FORWARD_DEFAULT_SECONDS,
  CALL_FORWARD_MAX_SECONDS,
  CALL_FORWARD_MIN_SECONDS,
  EXTENSION_CALL_FORWARD_CONTROLLER,
  ExtensionCallForwardController,
  ExtensionCallForwardTabComponent,
  FOLLOW_ME_MAX_TARGETS,
  buildCallForwardPayload,
} from './extension-call-forward-tab';
import { VoipPabxExtensionFollowMeTarget, VoipPabxExtensionService } from './extension.service';

export type ExtensionCallForwardDialogData = {
  extensionUUID: string;
  accountUUID: string;
  extensionUsername: string;
  allowExternal: boolean;
};

export function openExtensionCallForwardDialog(
  dialog: MatDialog,
  data: ExtensionCallForwardDialogData,
) {
  return dialog.open(ExtensionCallForwardDialogComponent, { data, width: 'min(760px, 96vw)' });
}

@Component({
  selector: 'app-extension-call-forward-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './extension-call-forward-dialog.html',
  styleUrl: './extension-call-forward-dialog.scss',
})
export class ExtensionCallForwardDialogComponent {
  readonly data = inject<ExtensionCallForwardDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ExtensionCallForwardDialogComponent>);
  private readonly service = inject(VoipPabxExtensionService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(SnackbarService);
  private readonly t = inject(TranslocoService);
  private readonly injector = inject(Injector);

  readonly saving = signal(false);
  readonly tabComponent = ExtensionCallForwardTabComponent;
  private readonly loading = signal(true);
  private readonly loadError = signal<string | null>(null);
  private readonly allowExternal = signal(this.data.allowExternal);
  private readonly targetOptions = signal<readonly ConfigurableCrudOption[]>([]);
  private readonly revision = signal<number | null>(null);
  private readonly dnd = signal(false);
  private readonly alwaysTarget = signal('');
  private readonly busyTarget = signal('');
  private readonly noAnswerTarget = signal('');
  private readonly noAnswerSeconds = signal(CALL_FORWARD_DEFAULT_SECONDS);
  private readonly followMe = signal(false);
  private readonly followMeTargets = signal<VoipPabxExtensionFollowMeTarget[]>([]);
  private readonly fieldErrors = signal<Record<string, string>>({});
  private readonly formError = signal<string | null>(null);

  readonly controller: ExtensionCallForwardController = {
    loading: () => this.loading(),
    loadError: () => this.loadError(),
    allowExternal: () => this.allowExternal(),
    targetOptions: () => this.targetOptions(),
    dnd: () => this.dnd(),
    alwaysTarget: () => this.alwaysTarget(),
    busyTarget: () => this.busyTarget(),
    noAnswerTarget: () => this.noAnswerTarget(),
    noAnswerSeconds: () => this.noAnswerSeconds(),
    followMe: () => this.followMe(),
    followMeTargets: () => this.followMeTargets(),
    fieldErrors: () => this.fieldErrors(),
    formError: () => this.formError(),
    setDnd: (v) => {
      this.dnd.set(v);
      this.markDirty();
    },
    setAlwaysTarget: (v) => {
      this.alwaysTarget.set(v);
      this.markDirty('alwaysTarget');
    },
    setBusyTarget: (v) => {
      this.busyTarget.set(v);
      this.markDirty('busyTarget');
    },
    setNoAnswerTarget: (v) => {
      this.noAnswerTarget.set(v);
      this.markDirty('noAnswerTarget');
    },
    setNoAnswerSeconds: (v) => {
      const n = Number(v);
      this.noAnswerSeconds.set(Number.isFinite(n) ? n : CALL_FORWARD_DEFAULT_SECONDS);
      this.markDirty('noAnswerSeconds');
    },
    setFollowMe: (v) => {
      this.followMe.set(v);
      this.markDirty();
    },
    addFollowMeTarget: () => {
      if (this.followMeTargets().length < FOLLOW_ME_MAX_TARGETS) {
        this.followMeTargets.update((x) => [
          ...x,
          { target: '', ringSeconds: CALL_FORWARD_DEFAULT_SECONDS },
        ]);
        this.markDirty();
      }
    },
    removeFollowMeTarget: (i) => {
      this.followMeTargets.update((x) => x.filter((_, n) => n !== i));
      this.markDirty();
    },
    moveFollowMeTarget: (i, d) => {
      const n = i + d;
      this.followMeTargets.update((x) => {
        if (n < 0 || n >= x.length) return x;
        const y = [...x];
        const [item] = y.splice(i, 1);
        y.splice(n, 0, item);
        return y;
      });
      this.markDirty();
    },
    updateFollowMeTarget: (i, patch) => {
      this.followMeTargets.update((x) =>
        x.map((item, n) => (n === i ? { ...item, ...patch } : item)),
      );
      this.markDirty();
    },
    reload: () => void this.loadPolicy(),
  };

  readonly tabInjector = Injector.create({
    providers: [{ provide: EXTENSION_CALL_FORWARD_CONTROLLER, useValue: this.controller }],
    parent: this.injector,
  });

  constructor() {
    void this.loadPolicy();
  }

  close(): void {
    this.ref.close();
  }

  async save(): Promise<void> {
    if (!this.validate()) {
      this.snack.error(this.t.translate('voipPabx.callForwardValidationError'));
      return;
    }
    this.saving.set(true);
    try {
      await this.service.saveCallForward(
        this.data.extensionUUID,
        buildCallForwardPayload({
          dnd: this.dnd(),
          alwaysTarget: this.alwaysTarget(),
          busyTarget: this.busyTarget(),
          noAnswerTarget: this.noAnswerTarget(),
          noAnswerSeconds: this.noAnswerSeconds(),
          followMe: this.followMe(),
          followMeTargets: this.followMeTargets(),
          revision: this.revision(),
        }),
      );
      this.snack.success(this.t.translate('Saved successfully.'));
      this.ref.close(true);
    } catch (error) {
      const message = errorMessage(error);
      this.formError.set(message);
      const fields = apiErrorFields(error);
      this.fieldErrors.set(Object.fromEntries(fields.map((field) => [field, message])));
      this.snack.error(this.t.translate(message));
    } finally {
      this.saving.set(false);
    }
  }

  private markDirty(clear?: string): void {
    this.formError.set(null);
    if (clear)
      this.fieldErrors.update((x) => {
        const y = { ...x };
        delete y[clear];
        return y;
      });
  }

  private validate(): boolean {
    const errors: Record<string, string> = {};
    const seconds = Number(this.noAnswerSeconds());
    if (
      !Number.isInteger(seconds) ||
      seconds < CALL_FORWARD_MIN_SECONDS ||
      seconds > CALL_FORWARD_MAX_SECONDS
    )
      errors['noAnswerSeconds'] = 'voipPabx.callForwardSecondsRangeError';
    this.followMeTargets().forEach((item, i) => {
      if (!item.target.trim()) errors[`followMeTarget_${i}`] = 'voipPabx.callForwardTargetRequired';
      const ring = Number(item.ringSeconds);
      if (
        !Number.isInteger(ring) ||
        ring < CALL_FORWARD_MIN_SECONDS ||
        ring > CALL_FORWARD_MAX_SECONDS
      )
        errors[`followMeSeconds_${i}`] = 'voipPabx.callForwardSecondsRangeError';
    });
    this.fieldErrors.set(errors);
    return Object.keys(errors).length === 0;
  }

  private async loadPolicy(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.fieldErrors.set({});
    try {
      const response = await this.service.getCallForward(this.data.extensionUUID);
      const data = unwrap(response);
      this.dnd.set(toBoolean(data?.['dnd'] ?? data?.['VcfDnd']));
      this.alwaysTarget.set(String(data?.['alwaysTarget'] ?? data?.['VcfAlwaysTarget'] ?? ''));
      this.busyTarget.set(String(data?.['busyTarget'] ?? data?.['VcfBusyTarget'] ?? ''));
      this.noAnswerTarget.set(
        String(data?.['noAnswerTarget'] ?? data?.['VcfNoAnswerTarget'] ?? ''),
      );
      const seconds = Number(data?.['noAnswerSeconds'] ?? data?.['VcfNoAnswerSeconds']);
      this.noAnswerSeconds.set(
        Number.isInteger(seconds) &&
          seconds >= CALL_FORWARD_MIN_SECONDS &&
          seconds <= CALL_FORWARD_MAX_SECONDS
          ? seconds
          : CALL_FORWARD_DEFAULT_SECONDS,
      );
      this.followMe.set(toBoolean(data?.['followMe'] ?? data?.['VcfFollowMe']));
      this.followMeTargets.set(
        (Array.isArray(data?.['followMeTargets']) ? data['followMeTargets'] : [])
          .slice(0, FOLLOW_ME_MAX_TARGETS)
          .map((item: any) => ({
            target: String(item?.target ?? item?.VfmTarget ?? ''),
            ringSeconds: validSeconds(item?.ringSeconds ?? item?.VfmRingSeconds),
          })),
      );
      const revision = Number(data?.['revision'] ?? data?.['VcfRevision']);
      this.revision.set(Number.isFinite(revision) ? revision : null);
      if (
        data &&
        ('allowExternal' in data || 'AllowExternal' in data || 'allowExternalForward' in data)
      )
        this.allowExternal.set(
          toBoolean(data['allowExternal'] ?? data['AllowExternal'] ?? data['allowExternalForward']),
        );
      if (!this.allowExternal()) {
        const response = await this.api.get<any>(
          `voip/pabx/extensions?status=1&pabxUUID=${encodeURIComponent(this.data.accountUUID)}&limit=500&offset=0`,
        );
        const rows = Array.isArray(response?.data?.items) ? response.data.items : [];
        this.targetOptions.set(
          rows
            .filter((x: any) => String(x.VpeUUID ?? x.uuid) !== this.data.extensionUUID)
            .map((x: any) => String(x.VpeUsername ?? x.username ?? '').trim())
            .filter(Boolean)
            .map((value: string) => ({ value, label: value })),
        );
      }
    } catch (error) {
      this.loadError.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}

function unwrap(response: any): Record<string, any> | null {
  const data = response?.data;
  const item = data?.item ?? data;
  return item && typeof item === 'object' ? item : null;
}
function validSeconds(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= CALL_FORWARD_MIN_SECONDS && n <= CALL_FORWARD_MAX_SECONDS
    ? n
    : CALL_FORWARD_DEFAULT_SECONDS;
}
function toBoolean(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    ['1', 'true', 'yes', 'y', 'active', 'enabled'].includes(String(value ?? '').toLowerCase())
  );
}
function errorMessage(error: unknown): string {
  return String(
    (error as any)?.error?.message ??
      (error as any)?.message ??
      'Unable to load call-forward policy.',
  );
}
