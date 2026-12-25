import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import {
  MnsSearchSelectFieldComponent,
  MnsSearchSelectFieldOption,
} from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { ApiErrorMessage, parseSnackParams } from '../../../core/api-error-message';
import { payErrorMessage } from '../../../shared/payment/pay-error';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { ASAAS_OWN_ACCOUNT, MNSCLOUD_PAY } from './gateway-accounts-crud';

export type PaymentMethodCode = 'BOLETO' | 'PIX' | 'CREDIT_CARD';

export interface MethodRouteRow {
  method: PaymentMethodCode;
  accountUUID: string | null;
  accountName: string | null;
  provider: string | null;
  accountActive: number | boolean | null;
  defaultAccountUUID: string | null;
  defaultAccountName: string | null;
}

export interface GatewayAccountSummary {
  FgaUUID: string;
  FgaName: string;
  FgaProvider: string;
  FgaEnvironment?: string | null;
  FgaReceiveMethods?: string | null;
  FgaIsActive?: number | boolean | null;
}

export interface MethodRoutesDialogData {
  providerLabels?: Readonly<Record<string, string>>;
  requestApi?: ApiService;
}

export const PAYMENT_METHODS: readonly { code: PaymentMethodCode; label: string }[] = [
  { code: 'BOLETO', label: 'Boleto' },
  { code: 'PIX', label: 'Pix' },
  { code: 'CREDIT_CARD', label: 'Credit card' },
];

const CREDIT_CARD_PROVIDERS: ReadonlySet<string> = new Set([MNSCLOUD_PAY, ASAAS_OWN_ACCOUNT]);
const GENERIC_PAY_ERROR = 'Pay request could not be completed.';

export function isActiveGatewayAccount(account: GatewayAccountSummary): boolean {
  return account.FgaIsActive === 1 || account.FgaIsActive === true;
}

export function isInactiveRoute(row: MethodRouteRow | undefined): boolean {
  if (!row?.accountUUID) return false;
  return row.accountActive === 0 || row.accountActive === false;
}

export function accountSupportsMethod(
  account: GatewayAccountSummary,
  method: PaymentMethodCode,
): boolean {
  if (!isActiveGatewayAccount(account)) return false;
  if (method === 'CREDIT_CARD') {
    return CREDIT_CARD_PROVIDERS.has(String(account.FgaProvider ?? '').trim());
  }
  const receiveMethods = String(account.FgaReceiveMethods ?? '')
    .split(',')
    .map((entry) => entry.trim().toUpperCase())
    .filter(Boolean);
  return receiveMethods.includes(method);
}

/**
 * Resolves gateway-account API errors, preferring the API's own message when an unmapped
 * `PAY_*` code (such as `409 PAY_GATEWAY_HAS_OPEN_CHARGES` or method-routing refusals)
 * would otherwise collapse into the generic `PAY_REQUEST_REJECTED` fallback.
 */
export function extractGatewayApiErrorMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const httpError = error as {
    status?: number;
    error?: { code?: unknown; error?: unknown; message?: unknown } | string;
  };
  if (httpError.status === 0) {
    return 'You appear to be offline. Some actions may not be saved.';
  }
  const body = httpError.error && typeof httpError.error === 'object' ? httpError.error : null;
  const code = typeof body?.code === 'string' ? body.code : '';
  const raw =
    (typeof body?.message === 'string' && body.message.trim()) ||
    (typeof body?.error === 'string' && body.error.trim()) ||
    (typeof httpError.error === 'string' && httpError.error.trim()) ||
    null;
  const mapped = payErrorMessage(error);
  if (mapped && (mapped !== GENERIC_PAY_ERROR || code === 'PAY_REQUEST_REJECTED')) {
    return mapped;
  }
  if (raw) return raw;
  if (code === 'PAY_GATEWAY_HAS_OPEN_CHARGES') {
    return 'Cannot change provider or environment while this gateway account has open charges.';
  }
  return mapped;
}

export function extractGatewayApiError(error: unknown): ApiErrorMessage | null {
  const message = extractGatewayApiErrorMessage(error);
  return message ? parseSnackParams(message) : null;
}

type MethodSelectionMap = Record<PaymentMethodCode, string>;

function emptySelection(): MethodSelectionMap {
  return { BOLETO: '', PIX: '', CREDIT_CARD: '' };
}

@Component({
  selector: 'app-gateway-method-routes-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MnsSearchSelectFieldComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  styles: `
    .method-routes-loading {
      display: flex;
      justify-content: center;
      padding: 1.5rem 0;
    }

    .method-routes-error {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.75rem 0;
    }

    .method-routes-error p {
      margin: 0;
      color: var(--mat-sys-color-error);
    }

    .method-route-warning {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      margin: 0;
      padding: 0.625rem 0.75rem;
      border: 1px solid color-mix(in srgb, var(--mns-status-warning) 40%, transparent);
      border-radius: 0.5rem;
      background: color-mix(in srgb, var(--mns-status-warning) 12%, transparent);
      color: var(--mns-status-warning);
      font-size: 0.875rem;
      line-height: 1.4;
    }

    .method-route-warning mat-icon {
      flex: 0 0 auto;
      font-size: 1.125rem;
      width: 1.125rem;
      height: 1.125rem;
      margin-top: 0.1rem;
    }
  `,
  template: `
    <div class="crud-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'Gateway per payment method' | transloco }}</h2>
          <p>
            {{ 'Choose which gateway account issues charges for each payment method.' | transloco }}
          </p>
        </div>
        <mns-report-problem-button [context]="reportContext" />
      </header>

      <div class="dialog-content">
        <div class="dialog-scroll">
          @if (loading()) {
            <div class="method-routes-loading">
              <mat-progress-spinner mode="indeterminate" diameter="32" />
            </div>
          } @else if (loadError()) {
            <div class="method-routes-error" role="alert">
              <p>{{ 'Failed to load payment method routing.' | transloco }}</p>
              <button mat-stroked-button type="button" (click)="retryInit()">
                {{ 'Retry' | transloco }}
              </button>
            </div>
          } @else {
            <div class="form-grid">
              @for (method of methods; track method.code) {
                <mns-search-select-field
                  fieldClass="span-1"
                  [label]="method.label | transloco"
                  [options]="optionsByMethod()[method.code]"
                  [translateOptions]="false"
                  [value]="selection()[method.code]"
                  [disabled]="saving()"
                  (valueChange)="onSelectionChange(method.code, $event)"
                />
              }
            </div>
            @for (warning of inactiveWarnings(); track warning.method) {
              <p class="method-route-warning" role="alert">
                <mat-icon aria-hidden="true">warning_amber</mat-icon>
                <span>{{ warning.message }}</span>
              </p>
            }
          }
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" [disabled]="saving()" (click)="close()">
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <div class="save-split-action is-single-action">
            <button
              mat-flat-button
              color="primary"
              class="save-main-button"
              type="button"
              [disabled]="loading() || saving() || loadError() || !hasChanges()"
              (click)="save()"
            >
              {{ (saving() ? 'Saving...' : 'Save') | transloco }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class GatewayMethodRoutesDialogComponent {
  private readonly data = inject<MethodRoutesDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly api = this.data?.requestApi ?? inject(ApiService);
  private readonly dialogRef = inject(MatDialogRef<GatewayMethodRoutesDialogComponent, boolean>);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly methods = PAYMENT_METHODS;
  readonly reportContext = {
    resource: 'financial/gateway-accounts/method-routes',
    mode: 'edit',
  } as const;

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly routes = signal<readonly MethodRouteRow[]>([]);
  readonly accounts = signal<readonly GatewayAccountSummary[]>([]);
  readonly initialSelection = signal<MethodSelectionMap>(emptySelection());
  readonly selection = signal<MethodSelectionMap>(emptySelection());

  readonly routeByMethod = computed(() => {
    const map = new Map<PaymentMethodCode, MethodRouteRow>();
    for (const row of this.routes()) {
      const code = String(row.method ?? '').toUpperCase() as PaymentMethodCode;
      if (code === 'BOLETO' || code === 'PIX' || code === 'CREDIT_CARD') {
        map.set(code, { ...row, method: code });
      }
    }
    return map;
  });

  readonly optionsByMethod = computed<
    Record<PaymentMethodCode, readonly MnsSearchSelectFieldOption[]>
  >(() => {
    const routeMap = this.routeByMethod();
    const accounts = this.accounts();
    const fallbackDefaultName =
      this.routes()
        .map((row) => String(row.defaultAccountName ?? '').trim())
        .find(Boolean) ?? '';

    const buildOptions = (method: PaymentMethodCode): MnsSearchSelectFieldOption[] => {
      const row = routeMap.get(method);
      const defaultName = row ? String(row.defaultAccountName ?? '').trim() : fallbackDefaultName;
      const defaultLabel = defaultName
        ? this.t('Default account ({{name}})', { name: defaultName })
        : this.t('Default account (none configured)');

      const options: MnsSearchSelectFieldOption[] = [{ value: '', label: defaultLabel }];

      const eligible = accounts.filter((account) => accountSupportsMethod(account, method));
      for (const account of eligible) {
        options.push({
          value: account.FgaUUID,
          label: account.FgaName,
          description: this.accountDescription(account),
        });
      }

      if (row?.accountUUID && !eligible.some((account) => account.FgaUUID === row.accountUUID)) {
        const accountLabel = (row.accountName ?? '').trim() || row.accountUUID;
        options.push({
          value: row.accountUUID,
          label: isInactiveRoute(row)
            ? this.t('{{name}} (Inactive)', { name: accountLabel })
            : accountLabel,
          description: this.providerLabel(row.provider),
          disabled: true,
        });
      }

      return options;
    };

    return {
      BOLETO: buildOptions('BOLETO'),
      PIX: buildOptions('PIX'),
      CREDIT_CARD: buildOptions('CREDIT_CARD'),
    };
  });

  readonly inactiveWarnings = computed(() => {
    const routeMap = this.routeByMethod();
    const current = this.selection();
    const warnings: { method: PaymentMethodCode; message: string }[] = [];
    for (const method of this.methods) {
      const row = routeMap.get(method.code);
      if (!row || !isInactiveRoute(row) || current[method.code] !== row.accountUUID) continue;
      const name = (row.accountName ?? '').trim() || row.accountUUID || '';
      warnings.push({
        method: method.code,
        message: this.t(
          'The account routed for {{method}} ({{name}}) is inactive. Choose an active account or the default account.',
          { method: this.t(method.label), name },
        ),
      });
    }
    return warnings;
  });

  readonly changedMethods = computed(() => {
    const initial = this.initialSelection();
    const current = this.selection();
    return this.methods
      .map((method) => method.code)
      .filter((code) => current[code] !== initial[code]);
  });

  readonly hasChanges = computed(() => this.changedMethods().length > 0);

  constructor() {
    void this.init();
  }

  retryInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const [routesResponse, accountsResponse] = await Promise.all([
        this.api.get<{ data?: { items?: MethodRouteRow[] } }>(
          'financial/gateway-accounts/method-routes',
          { silent: true },
        ),
        this.api.get<{ data?: { items?: GatewayAccountSummary[] } }>(
          'financial/gateway-accounts?status=1&limit=200',
          { silent: true },
        ),
      ]);
      const routes = routesResponse?.data?.items ?? [];
      const accounts = accountsResponse?.data?.items ?? [];
      this.routes.set(routes);
      this.accounts.set(accounts);

      const initial = emptySelection();
      for (const row of routes) {
        const code = String(row.method ?? '').toUpperCase() as PaymentMethodCode;
        if (code === 'BOLETO' || code === 'PIX' || code === 'CREDIT_CARD') {
          initial[code] = row.accountUUID ?? '';
        }
      }
      this.initialSelection.set(initial);
      this.selection.set({ ...initial });
    } catch (error) {
      this.loadError.set(true);
      const apiError = extractGatewayApiError(error);
      this.snack.error(
        apiError?.key ?? 'Failed to load payment method routing.',
        undefined,
        apiError?.params,
      );
    } finally {
      this.loading.set(false);
    }
  }

  onSelectionChange(method: PaymentMethodCode, value: unknown): void {
    const normalized = typeof value === 'string' ? value : '';
    this.selection.update((current) => ({ ...current, [method]: normalized }));
  }

  async save(): Promise<void> {
    if (this.loading() || this.saving() || this.loadError() || !this.hasChanges()) return;
    this.saving.set(true);
    try {
      for (const method of this.changedMethods()) {
        const selected = this.selection()[method];
        const accountUUID = selected ? selected : null;
        await this.api.put(
          `financial/gateway-accounts/method-routes/${method}`,
          { accountUUID },
          { silent: true },
        );
        this.initialSelection.update((current) => ({ ...current, [method]: selected }));
        this.applySavedRoute(method, accountUUID);
      }
      this.snack.success(this.t('Payment method routing saved.'));
      this.dialogRef.close(true);
    } catch (error) {
      const apiError = extractGatewayApiError(error);
      this.snack.error(
        apiError?.key ?? 'Failed to save payment method routing.',
        undefined,
        apiError?.params,
      );
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.dialogRef.close(false);
  }

  private applySavedRoute(method: PaymentMethodCode, accountUUID: string | null): void {
    const account = accountUUID
      ? this.accounts().find((item) => item.FgaUUID === accountUUID)
      : null;
    this.routes.update((rows) =>
      rows.map((row) =>
        String(row.method ?? '').toUpperCase() === method
          ? {
              ...row,
              accountUUID,
              accountName: account ? account.FgaName : null,
              provider: account ? account.FgaProvider : null,
              accountActive: account ? 1 : null,
            }
          : row,
      ),
    );
  }

  private accountDescription(account: GatewayAccountSummary): string {
    const parts = [this.providerLabel(account.FgaProvider)];
    const env = String(account.FgaEnvironment ?? '').trim();
    if (env === 'production') parts.push(this.t('Production'));
    else if (env === 'sandbox') parts.push(this.t('Sandbox'));
    return parts.filter(Boolean).join(' · ');
  }

  private providerLabel(provider: string | null | undefined): string {
    const code = String(provider ?? '').trim();
    if (!code) return '';
    return this.data?.providerLabels?.[code] ?? code;
  }

  private t(key: string, params?: Record<string, string | number>): string {
    return this.transloco.translate(key, params);
  }
}

export async function openGatewayMethodRoutesDialog(
  dialog: MatDialog,
  data: MethodRoutesDialogData = {},
): Promise<boolean> {
  const binding = openCrudComponentDialog(
    dialog,
    GatewayMethodRoutesDialogComponent,
    'crud-form-dialog',
    { data },
  );
  try {
    return (await firstValueFrom(binding.ref.afterClosed())) === true;
  } finally {
    binding.stop();
  }
}
