import { ClipboardModule } from '@angular/cdk/clipboard';
import { NgClass } from '@angular/common';
import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../../../core/environment/environment-context';
import { AppI18nService } from '../../../services/app-i18n.service';
import { AuthService } from '../../../services/auth.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import {
  McpProposal,
  McpProposalLevel,
  McpService,
} from '../../../services/mcp/mcp.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { TenantAccess, TenantService } from '../../../services/tenant.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { focusFirstInvalidField } from '../../../shared/forms/field-validation';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { PageShellComponent } from '../../../shared/pages/page-shell';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';

export type McpProposalErrorKind =
  | 'reauth_required'
  | 'stale'
  | 'expired'
  | 'not_found'
  | 'generic';

export interface McpProposalError {
  kind: McpProposalErrorKind;
  message: string;
}

export interface McpBodyKeyValue {
  key: string;
  value: string;
}

export interface McpProposalCountdown {
  expired: boolean;
  remainingSeconds: number;
  text: string;
}

interface McpProposalSnapshot {
  data: McpProposal | null;
  error: McpProposalError | null;
}

export function mcpProposalLevelKey(level: McpProposalLevel | string | null | undefined): string {
  const normalized = String(level ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'sensitive') return 'mcp.proposals.level.sensitive';
  if (normalized === 'secret') return 'mcp.proposals.level.secret';
  return 'mcp.proposals.level.write';
}

export function mcpProposalLevelChipClass(
  level: McpProposalLevel | string | null | undefined,
): string {
  const normalized = String(level ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'sensitive') return 'chip-failed';
  if (normalized === 'secret') return 'chip-queued';
  return 'chip-running';
}

export function mcpProposalStatusKey(status: string | null | undefined): string {
  const normalized = String(status ?? 'proposed')
    .trim()
    .toLowerCase();
  switch (normalized) {
    case 'proposed':
    case 'executing':
    case 'executed':
    case 'failed':
    case 'rejected':
    case 'expired':
    case 'revealed':
      return `mcp.proposals.status.${normalized}`;
    default:
      return 'mcp.proposals.status.proposed';
  }
}

export function mcpProposalStatusChipClass(status: unknown): string {
  switch (String(status ?? '').trim().toLowerCase()) {
    case 'executed':
    case 'revealed':
    case 'approved':
    case 'success':
      return 'chip-success';
    case 'proposed':
    case 'pending':
    case 'executing':
      return 'chip-queued';
    case 'rejected':
    case 'failed':
    case 'error':
      return 'chip-failed';
    case 'expired':
    default:
      return 'chip-skipped';
  }
}

function formatBodyValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '-';
    const allPrimitive = value.every(
      (item) =>
        item === null ||
        item === undefined ||
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean',
    );
    if (allPrimitive) {
      return value.map((item) => String(item ?? '')).filter(Boolean).join(', ') || '-';
    }
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatProposalBodyEntries(body: unknown): McpBodyKeyValue[] {
  if (body === null || body === undefined || body === '') return [];
  let parsed = body;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [{ key: 'body', value: trimmed }];
    }
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return [{ key: 'value', value: formatBodyValue(parsed) }];
  }
  if (Array.isArray(parsed)) {
    return parsed.map((item, index) => ({
      key: `[${index}]`,
      value: formatBodyValue(item),
    }));
  }
  return Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({
    key,
    value: formatBodyValue(value),
  }));
}

export function formatProposalCountdown(
  expiresAt: string | null | undefined,
  nowMs = Date.now(),
): McpProposalCountdown {
  if (!expiresAt) {
    return { expired: false, remainingSeconds: 0, text: '-' };
  }
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return { expired: false, remainingSeconds: 0, text: '-' };
  }
  const remainingSeconds = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  if (remainingSeconds <= 0) {
    return { expired: true, remainingSeconds: 0, text: '00:00' };
  }
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  const pad = (num: number) => String(num).padStart(2, '0');
  const text =
    hours > 0
      ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(minutes)}:${pad(seconds)}`;
  return { expired: false, remainingSeconds, text };
}

export interface McpPasswordDialogData {
  level: 'sensitive' | 'secret';
  clientName: string;
  summary: string;
}

@Component({
  selector: 'app-mcp-password-dialog',
  standalone: true,
  imports: [
    FieldInvalidDirective,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>
            {{
              (data.level === 'secret'
                ? 'mcp.proposals.passwordDialog.revealTitle'
                : 'mcp.proposals.passwordDialog.confirmTitle'
              ) | transloco
            }}
          </h2>
          <p>
            {{
              (data.level === 'secret'
                ? 'mcp.proposals.passwordDialog.revealDescription'
                : 'mcp.proposals.passwordDialog.confirmDescription'
              ) | transloco
            }}
          </p>
        </div>
        <mns-report-problem-button />
      </header>

      <div class="dialog-content">
        <div class="dialog-scroll">
          <div class="form-grid">
            <mat-form-field appearance="outline" class="span-1">
              <mat-label>{{ 'mcp.proposals.passwordDialog.passwordLabel' | transloco }}</mat-label>
              <input
                matInput
                type="password"
                autocomplete="current-password"
                data-field-key="password"
                [mnsInvalid]="passwordInvalid()"
                [value]="password()"
                (input)="onPasswordInput($any($event.target).value)"
                (keydown.enter)="submit($event)"
              />
              <mat-error>{{
                'mcp.proposals.passwordDialog.passwordRequired' | transloco
              }}</mat-error>
            </mat-form-field>
          </div>
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" (click)="cancel()">
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button mat-flat-button color="primary" type="button" (click)="submit()">
            <mat-icon>{{ data.level === 'secret' ? 'visibility' : 'lock_open' }}</mat-icon>
            {{
              (data.level === 'secret'
                ? 'mcp.proposals.actions.reveal'
                : 'mcp.proposals.actions.confirm'
              ) | transloco
            }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class McpPasswordDialogComponent {
  readonly data = inject<McpPasswordDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<McpPasswordDialogComponent, string | null>);

  readonly password = signal('');
  readonly passwordInvalid = signal(false);

  constructor() {
    afterNextRender(() => {
      const input = document.querySelector<HTMLInputElement>(
        '.crud-dialog input[data-field-key="password"]',
      );
      input?.focus();
    });
  }

  onPasswordInput(value: string): void {
    this.password.set(value);
    if (this.passwordInvalid() && value.trim()) {
      this.passwordInvalid.set(false);
    }
  }

  cancel(): void {
    this.password.set('');
    this.dialogRef.close(null);
  }

  submit(event?: Event): void {
    event?.preventDefault();
    const value = this.password();
    if (!value.trim()) {
      this.passwordInvalid.set(true);
      focusFirstInvalidField(() => [document], ['password']);
      return;
    }
    this.password.set('');
    this.dialogRef.close(value);
  }
}

@Component({
  selector: 'app-mcp-proposal-confirm',
  standalone: true,
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MNS_MENU,
    NgClass,
    PageShellComponent,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './mcp-proposal-confirm.html',
  styleUrl: './mcp-proposal-confirm.scss',
})
export class McpProposalConfirmPage {
  private readonly route = inject(ActivatedRoute);
  private readonly mcp = inject(McpService);
  private readonly auth = inject(AuthService);
  protected readonly tenants = inject(TenantService);
  private readonly i18n = inject(AppI18nService);
  private readonly dateTime = inject(DateTimeFormatService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly paramMap = toSignal(this.route.paramMap);
  readonly proposalUuid = computed(() => (this.paramMap()?.get('uuid') ?? '').trim());

  readonly activeEnvironmentUUID = computed(
    () =>
      normalizeEnvironmentUUID(this.tenants.selectedTenant()?.EnvironmentUUID) ??
      normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID) ??
      readStoredEnvironmentUUID(),
  );

  readonly currentTenantName = computed(() => {
    const envUuid = this.activeEnvironmentUUID();
    const selected = this.tenants.selectedTenant();
    if (
      selected?.EnvironmentName &&
      normalizeEnvironmentUUID(selected.EnvironmentUUID) === envUuid
    ) {
      return selected.EnvironmentName;
    }
    const found = this.tenants
      .tenants()
      .find((item) => normalizeEnvironmentUUID(item.EnvironmentUUID) === envUuid);
    return found?.EnvironmentName ?? selected?.EnvironmentName ?? envUuid ?? '';
  });

  readonly submitting = signal(false);
  readonly submitError = signal<McpProposalError | null>(null);
  readonly resultBanner = signal<{ tone: 'success' | 'error'; message: string } | null>(null);
  readonly proposalOverride = signal<McpProposal | null>(null);
  /**
   * Revealed secret value is kept only in this component's memory for a single render cycle
   * and cleared on reload, tenant change or component destruction.
   */
  readonly revealedSecret = signal<string | null>(null);
  readonly nowMs = signal(Date.now());

  readonly proposalResource = resource({
    params: () => ({
      uuid: this.proposalUuid(),
      environmentUUID: this.activeEnvironmentUUID(),
    }),
    defaultValue: { data: null, error: null } as McpProposalSnapshot,
    loader: async ({ params }): Promise<McpProposalSnapshot> => {
      this.submitError.set(null);
      this.proposalOverride.set(null);
      if (!params.uuid) {
        return {
          data: null,
          error: {
            kind: 'not_found',
            message: this.i18n.t('mcp.proposals.error.notFound'),
          },
        };
      }
      try {
        const data = await this.mcp.getProposal(params.uuid);
        return { data, error: null };
      } catch (error) {
        return { data: null, error: this.resolveError(error) };
      }
    },
  });

  readonly proposal = computed(
    () => this.proposalOverride() ?? this.proposalResource.value().data,
  );
  readonly error = computed(() => this.submitError() ?? this.proposalResource.value().error);
  readonly loading = computed(() => this.proposalResource.isLoading() || this.submitting());

  readonly bodyEntries = computed(() => formatProposalBodyEntries(this.proposal()?.body));

  readonly countdown = computed(() =>
    formatProposalCountdown(this.proposal()?.expiresAt, this.nowMs()),
  );

  readonly formattedExpiresAt = computed(() => {
    const expiresAt = this.proposal()?.expiresAt;
    return expiresAt ? this.dateTime.formatDateTime(expiresAt) || expiresAt : '-';
  });

  readonly effectiveStatus = computed(() => {
    const data = this.proposal();
    if (!data) return 'proposed';
    const rawStatus = String(data.status || 'proposed')
      .trim()
      .toLowerCase();
    if (rawStatus === 'proposed' && this.countdown().expired) {
      return 'expired';
    }
    return rawStatus;
  });

  readonly isProposed = computed(() => this.effectiveStatus() === 'proposed');

  readonly levelBadgeKey = computed(() => mcpProposalLevelKey(this.proposal()?.level));
  readonly levelChipClass = computed(() => mcpProposalLevelChipClass(this.proposal()?.level));
  readonly statusBadgeKey = computed(() => mcpProposalStatusKey(this.effectiveStatus()));
  readonly statusChipClass = computed(() => mcpProposalStatusChipClass(this.effectiveStatus()));

  constructor() {
    if (!this.tenants.tenants().length && !this.tenants.loading()) {
      void this.tenants.loadTenants();
    }
    const timer = setInterval(() => {
      this.nowMs.set(Date.now());
    }, 1000);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.revealedSecret.set(null);
    });
  }

  reload(): void {
    this.submitError.set(null);
    this.resultBanner.set(null);
    this.proposalOverride.set(null);
    this.revealedSecret.set(null);
    this.proposalResource.reload();
  }

  switchTenant(env: TenantAccess): void {
    const nextUuid = normalizeEnvironmentUUID(env?.EnvironmentUUID);
    if (!nextUuid) return;
    const changed = nextUuid !== this.activeEnvironmentUUID();
    this.tenants.setTenant(env);
    this.auth.updateUser({ EnvironmentUUID: nextUuid });
    this.submitError.set(null);
    this.resultBanner.set(null);
    this.proposalOverride.set(null);
    this.revealedSecret.set(null);
    if (!changed) {
      this.proposalResource.reload();
    }
  }

  async confirmWrite(): Promise<void> {
    const data = this.proposal();
    if (!data || !this.isProposed() || this.submitting()) return;

    if (data.level === 'sensitive') {
      const password = await this.promptPassword('sensitive', data);
      if (!password) return;
      await this.executeConfirm(data, { password });
      return;
    }

    await this.executeConfirm(data, {});
  }

  async revealSecret(): Promise<void> {
    const data = this.proposal();
    if (!data || data.level !== 'secret' || !this.isProposed() || this.submitting()) return;

    const password = await this.promptPassword('secret', data);
    if (!password) return;

    this.submitting.set(true);
    this.submitError.set(null);
    this.resultBanner.set(null);
    try {
      const result = await this.mcp.revealProposal(data.uuid, password);
      const updated: McpProposal = result.proposal ?? {
        ...data,
        status: 'revealed',
      };
      if (updated.status === 'proposed') {
        updated.status = 'revealed';
      }
      this.proposalOverride.set(updated);
      this.revealedSecret.set(result.secretText);
      const message = result.message || this.i18n.t('mcp.proposals.result.revealedSuccess');
      this.resultBanner.set({ tone: 'success', message });
    } catch (error) {
      const resolved = this.resolveError(error);
      this.submitError.set(resolved);
      if (resolved.kind === 'expired') {
        this.proposalOverride.set({ ...data, status: 'expired' });
      }
    } finally {
      this.submitting.set(false);
    }
  }

  async reject(): Promise<void> {
    const data = this.proposal();
    if (!data || !this.isProposed() || this.submitting()) return;

    this.submitting.set(true);
    this.submitError.set(null);
    this.resultBanner.set(null);
    try {
      const result = await this.mcp.rejectProposal(data.uuid);
      const updated: McpProposal = result.proposal ?? {
        ...data,
        status: 'rejected',
      };
      if (updated.status === 'proposed') {
        updated.status = 'rejected';
      }
      this.proposalOverride.set(updated);
      const message = result.message || this.i18n.t('mcp.proposals.result.rejectedSuccess');
      this.resultBanner.set({ tone: 'success', message });
    } catch (error) {
      const resolved = this.resolveError(error);
      this.submitError.set(resolved);
      if (resolved.kind === 'expired') {
        this.proposalOverride.set({ ...data, status: 'expired' });
      }
    } finally {
      this.submitting.set(false);
    }
  }

  notifySecretCopied(copied: boolean): void {
    if (copied) {
      this.snack.success(this.i18n.t('mcp.proposals.reveal.copiedSuccess'));
    } else {
      this.snack.error(this.i18n.t('mcp.proposals.reveal.copyFailed'));
    }
  }

  protected async promptPassword(
    level: 'sensitive' | 'secret',
    proposal: McpProposal,
  ): Promise<string | null> {
    const binding = openCrudComponentDialog(
      this.dialog,
      McpPasswordDialogComponent,
      'crud-form-dialog',
      {
        data: {
          level,
          clientName: proposal.clientName,
          summary: proposal.summary,
        } satisfies McpPasswordDialogData,
      },
    );
    try {
      const result = await firstValueFrom(binding.ref.afterClosed());
      return typeof result === 'string' && result.trim() ? result : null;
    } finally {
      binding.stop();
    }
  }

  private async executeConfirm(
    data: McpProposal,
    payload: { password?: string },
  ): Promise<void> {
    this.submitting.set(true);
    this.submitError.set(null);
    this.resultBanner.set(null);
    try {
      const result = await this.mcp.confirmProposal(data.uuid, payload);
      const updated: McpProposal = result.proposal ?? {
        ...data,
        status: 'executed',
      };
      if (updated.status === 'proposed') {
        updated.status = 'executed';
      }
      this.proposalOverride.set(updated);
      const isFailure = updated.status === 'failed';
      const message =
        result.message ||
        updated.resultMessage ||
        this.i18n.t(
          isFailure
            ? 'mcp.proposals.result.confirmFailed'
            : 'mcp.proposals.result.confirmedSuccess',
        );
      this.resultBanner.set({
        tone: isFailure ? 'error' : 'success',
        message,
      });
    } catch (error) {
      const resolved = this.resolveError(error);
      this.submitError.set(resolved);
      if (resolved.kind === 'expired') {
        this.proposalOverride.set({ ...data, status: 'expired' });
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected resolveError(error: unknown): McpProposalError {
    const err = error as {
      status?: number;
      error?: { code?: string; error?: string; message?: string };
      message?: string;
    } | null;
    const status = Number(err?.status ?? 0);
    const code = String(err?.error?.code ?? '').trim();
    const apiMessage = String(err?.error?.error ?? err?.error?.message ?? '').trim();

    if (code === 'MCP_REAUTH_REQUIRED' || status === 401) {
      return {
        kind: 'reauth_required',
        message: this.i18n.t('mcp.proposals.error.reauthRequired'),
      };
    }

    if (code === 'MCP_PROPOSAL_STALE' || status === 409) {
      return {
        kind: 'stale',
        message: this.i18n.t('mcp.proposals.error.stale'),
      };
    }

    if (code === 'MCP_PROPOSAL_EXPIRED' || status === 410) {
      return {
        kind: 'expired',
        message: this.i18n.t('mcp.proposals.error.expired'),
      };
    }

    if (code === 'MCP_PROPOSAL_NOT_FOUND' || status === 404) {
      return {
        kind: 'not_found',
        message: this.i18n.t('mcp.proposals.error.notFound'),
      };
    }

    return {
      kind: 'generic',
      message:
        apiMessage ||
        String(err?.message ?? '').trim() ||
        this.i18n.t('mcp.proposals.error.loadFailed'),
    };
  }
}
