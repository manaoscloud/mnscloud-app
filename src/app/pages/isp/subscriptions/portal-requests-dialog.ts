import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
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
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ConfigurableCrudRecord } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  GlobalTableComponent,
  defineGlobalTable,
} from '../../../shared/crud/configurable-crud/global-table';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { RefreshButtonComponent } from '../../../shared/refresh-button/refresh-button';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { firstText } from './subscription-holds';

export type PortalRequestKind = 'address' | 'contact';
export type PortalRequestStatus = 'pending' | 'approved' | 'rejected';
export type PortalRequestDecision = 'approve' | 'reject';

export const PORTAL_REQUEST_STATUSES = [
  { value: 'pending', label: 'isp.portalRequests.status.pending' },
  { value: 'approved', label: 'isp.portalRequests.status.approved' },
  { value: 'rejected', label: 'isp.portalRequests.status.rejected' },
] as const;

export const PORTAL_REQUEST_KINDS = [
  { value: 'address', label: 'isp.portalRequests.kind.address' },
  { value: 'contact', label: 'isp.portalRequests.kind.contact' },
] as const;

export interface PortalRequestRow extends ConfigurableCrudRecord {
  requestUUID: string;
  subscriptionUUID: string;
  subscriptionID: string;
  customerName: string;
  kind: PortalRequestKind;
  status: PortalRequestStatus;
  protocolCode: string;
  requested: Record<string, unknown>;
  requestedSummary: string;
  decisionNote: string;
  dateCreated: string;
  dateDecided: string;
}

export interface PortalRequestsDialogData {
  api: ApiService;
  canDecide?: boolean;
}

interface PortalRequestDecisionDialogData {
  api: ApiService;
  request: PortalRequestRow;
  decision: PortalRequestDecision;
}

const REQUEST_STATUS_FILTER_OPTIONS = [
  { value: 'pending', label: 'isp.portalRequests.status.pending' },
  { value: 'approved', label: 'isp.portalRequests.status.approved' },
  { value: 'rejected', label: 'isp.portalRequests.status.rejected' },
  { value: '', label: 'All' },
] as const;

/** Chip palette of portal request lifecycle states. */
export function portalRequestStatusChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'approved':
      return 'chip-success';
    case 'rejected':
      return 'chip-failed';
    case 'pending':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

function parsePayloadObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function formatAddressParts(parts: {
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  zip: string;
}): string {
  const streetLine = [parts.street, parts.number].filter(Boolean).join(', ');
  const withComplement = parts.complement ? `${streetLine} (${parts.complement})` : streetLine;
  const cityState = [parts.city, parts.state].filter(Boolean).join('/');
  const zipDigits = parts.zip.replace(/\D/g, '');
  const formattedZip =
    zipDigits.length === 8 ? `${zipDigits.slice(0, 5)}-${zipDigits.slice(5)}` : parts.zip;
  return [withComplement, parts.district, cityState, formattedZip].filter(Boolean).join(' · ') || '—';
}

/** Formats a requested address payload into a single readable line. */
export function formatPortalRequestAddress(payload: Record<string, unknown>): string {
  return formatAddressParts({
    street: firstText(payload, ['street', 'addressStreet', 'IsbAddressStreet']),
    number: firstText(payload, ['number', 'addressNumber', 'IsbAddressNumber']),
    complement: firstText(payload, ['complement', 'addressComplement', 'IsbAddressComplement']),
    district: firstText(payload, ['district', 'addressDistrict', 'IsbAddressDistrict']),
    city: firstText(payload, ['city', 'addressCity', 'IsbAddressCity']),
    state: firstText(payload, ['state', 'addressState', 'IsbAddressState']),
    zip: firstText(payload, ['zip', 'addressZip', 'IsbAddressZip']),
  });
}

/** Formats an `IspSubscription` record's current installation address. */
export function formatSubscriptionCurrentAddress(subscription: Record<string, unknown>): string {
  return formatAddressParts({
    street: firstText(subscription, ['IsbAddressStreet', 'addressStreet', 'street']),
    number: firstText(subscription, ['IsbAddressNumber', 'addressNumber', 'number']),
    complement: firstText(subscription, [
      'IsbAddressComplement',
      'addressComplement',
      'complement',
    ]),
    district: firstText(subscription, ['IsbAddressDistrict', 'addressDistrict', 'district']),
    city: firstText(subscription, ['IsbAddressCity', 'addressCity', 'city']),
    state: firstText(subscription, ['IsbAddressState', 'addressState', 'state']),
    zip: firstText(subscription, ['IsbAddressZip', 'addressZip', 'zip']),
  });
}

/** Formats a requested contact payload (`phone` and/or `email`). */
export function formatPortalRequestContact(
  payload: Record<string, unknown>,
  translate: (key: string) => string,
): string {
  const phone = firstText(payload, ['phone', 'RcuPhone']);
  const email = firstText(payload, ['email', 'RcuEmail']);
  const items: string[] = [];
  if (phone) items.push(`${translate('isp.portalRequests.phoneLabel')}: ${phone}`);
  if (email) items.push(`${translate('isp.portalRequests.emailLabel')}: ${email}`);
  return items.join(' · ') || '—';
}

/** Normalizes a row returned by `GET /isp/subscription-requests`. */
export function normalizePortalRequestRow(
  raw: Record<string, unknown>,
  translate: (key: string) => string,
): PortalRequestRow {
  const kindRaw = firstText(raw, ['kind', 'IsrKind']);
  const kind: PortalRequestKind = kindRaw === 'contact' ? 'contact' : 'address';
  const statusRaw = firstText(raw, ['status', 'IsrStatus']);
  const status: PortalRequestStatus =
    statusRaw === 'approved' || statusRaw === 'rejected' ? statusRaw : 'pending';
  const requested = parsePayloadObject(raw['requested'] ?? raw['payload'] ?? raw['IsrPayload']);
  const requestedSummary =
    kind === 'address'
      ? formatPortalRequestAddress(requested)
      : formatPortalRequestContact(requested, translate);

  return {
    ...raw,
    requestUUID: firstText(raw, ['requestUUID', 'IsrUUID', 'uuid']),
    subscriptionUUID: firstText(raw, [
      'subscriptionUUID',
      'IspSubscriptionIsbUUID',
      'IsbUUID',
    ]),
    subscriptionID: firstText(raw, ['subscriptionID', 'IsbID']) || '—',
    customerName: firstText(raw, ['customerName', 'CustomerName', 'RcuName']) || '—',
    kind,
    status,
    protocolCode: firstText(raw, ['protocolCode', 'PprCode', 'protocol']) || '—',
    requested,
    requestedSummary,
    decisionNote: firstText(raw, ['decisionNote', 'IsrDecisionNote', 'note']),
    dateCreated: firstText(raw, ['dateCreated', 'IsrDateCreated']),
    dateDecided: firstText(raw, ['dateDecided', 'IsrDecidedAt']),
  };
}

/** Builds the request body for `POST /isp/subscription-requests/:uuid/decision`. */
export function buildPortalRequestDecisionPayload(
  decision: PortalRequestDecision,
  note: string,
): { decision: PortalRequestDecision; note?: string } {
  const trimmed = note.trim();
  return trimmed ? { decision, note: trimmed } : { decision };
}

/**
 * Confirmation dialog for approving or rejecting a single subscriber portal request.
 * Approving an address request fetches the subscription's current address for comparison;
 * rejecting allows an optional note.
 */
@Component({
  selector: 'app-isp-portal-request-decision-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>
            {{
              (isApprove
                ? 'isp.portalRequests.approveTitle'
                : 'isp.portalRequests.rejectTitle'
              ) | transloco
            }}
          </h2>
          <p>
            {{ data.request.subscriptionID }} · {{ data.request.customerName }} ·
            {{ data.request.protocolCode }}
          </p>
        </div>
        <mns-report-problem-button />
      </div>

      @if (loadingCurrentAddress()) {
        <mat-progress-bar mode="indeterminate" />
      }

      <div class="dialog-content">
        <div class="dialog-scroll">
          @if (isApprove && data.request.kind === 'address') {
            <div class="address-comparison">
              <div class="address-box">
                <span class="address-box-label">
                  {{ 'isp.portalRequests.currentAddress' | transloco }}
                </span>
                <p class="address-box-value">
                  {{
                    loadingCurrentAddress()
                      ? ('isp.portalRequests.loadingCurrentAddress' | transloco)
                      : currentAddress()
                  }}
                </p>
              </div>
              <div class="address-box address-box-requested">
                <span class="address-box-label">
                  {{ 'isp.portalRequests.requestedAddress' | transloco }}
                </span>
                <p class="address-box-value">{{ data.request.requestedSummary }}</p>
              </div>
            </div>
          } @else {
            <div class="address-box">
              <span class="address-box-label">
                {{ 'isp.portalRequests.requestedValues' | transloco }}
              </span>
              <p class="address-box-value">{{ data.request.requestedSummary }}</p>
            </div>
          }

          @if (!isApprove) {
            <mat-form-field appearance="outline" class="note-field">
              <mat-label>{{ 'isp.portalRequests.decisionNote' | transloco }}</mat-label>
              <textarea
                matInput
                rows="3"
                maxlength="500"
                [value]="note()"
                (input)="note.set($any($event.target).value)"
              ></textarea>
              <mat-hint>{{ 'isp.portalRequests.decisionNoteHelp' | transloco }}</mat-hint>
            </mat-form-field>
          }
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button
            mat-stroked-button
            type="button"
            [disabled]="submitting()"
            (click)="dialogRef.close(false)"
          >
            {{ 'Cancel' | transloco }}
          </button>
        </div>
        <div class="primary-actions">
          <button
            mat-flat-button
            [color]="isApprove ? 'primary' : 'warn'"
            type="button"
            [disabled]="submitting() || loadingCurrentAddress()"
            (click)="confirm()"
          >
            <mat-icon>{{ isApprove ? 'check_circle' : 'cancel' }}</mat-icon>
            {{ (isApprove ? 'isp.portalRequests.approve' : 'isp.portalRequests.reject') | transloco }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .address-comparison {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .address-box {
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--mat-sys-color-outline-variant);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .address-box-requested {
      border-color: var(--mat-sys-color-primary);
    }
    .address-box-label {
      font-size: 0.78rem;
      color: var(--mat-sys-color-on-surface-variant);
      font-weight: 500;
    }
    .address-box-value {
      margin: 0;
      font-weight: 500;
      word-break: break-word;
    }
    .note-field {
      width: 100%;
      margin-top: 14px;
    }
  `,
})
export class PortalRequestDecisionDialogComponent {
  readonly data = inject<PortalRequestDecisionDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<PortalRequestDecisionDialogComponent>);
  private readonly snack = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly isApprove = this.data.decision === 'approve';
  readonly note = signal('');
  readonly submitting = signal(false);
  readonly loadingCurrentAddress = signal(
    this.isApprove && this.data.request.kind === 'address',
  );
  readonly currentAddress = signal('—');

  constructor() {
    if (this.isApprove && this.data.request.kind === 'address') {
      void this.loadCurrentAddress();
    }
  }

  private async loadCurrentAddress(): Promise<void> {
    if (!this.data.request.subscriptionUUID) {
      this.loadingCurrentAddress.set(false);
      return;
    }
    try {
      const response = await this.data.api.get<{ data?: { item?: Record<string, unknown> } }>(
        `isp/subscriptions/${this.data.request.subscriptionUUID}`,
      );
      const item = response?.data?.item ?? {};
      this.currentAddress.set(formatSubscriptionCurrentAddress(item));
    } catch {
      this.currentAddress.set('—');
    } finally {
      this.loadingCurrentAddress.set(false);
    }
  }

  async confirm(): Promise<void> {
    if (this.submitting()) return;
    this.submitting.set(true);
    try {
      const payload = buildPortalRequestDecisionPayload(this.data.decision, this.note());
      await this.data.api.post(
        `isp/subscription-requests/${this.data.request.requestUUID}/decision`,
        payload,
      );
      this.snack.success(
        this.transloco.translate(
          this.isApprove
            ? 'isp.portalRequests.approvedMessage'
            : 'isp.portalRequests.rejectedMessage',
        ),
      );
      this.dialogRef.close(true);
    } catch {
      // The API error interceptor displays the server rejection message.
    } finally {
      this.submitting.set(false);
    }
  }
}

/**
 * Staff dialog listing subscriber portal requests (address and contact changes) with status
 * filtering (defaulting to pending) and approve/reject actions.
 */
@Component({
  selector: 'app-isp-portal-requests-dialog',
  standalone: true,
  imports: [
    GlobalTableComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatSelectModule,
    RefreshButtonComponent,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog collection-dialog">
      <header class="dialog-header">
        <div>
          <h2>{{ 'isp.portalRequests.title' | transloco }}</h2>
          <p>{{ 'isp.portalRequests.description' | transloco }}</p>
        </div>
        <div class="header-actions">
          <app-refresh-button [loading]="loading()" (refresh)="load()" />
          <mns-report-problem-button />
        </div>
      </header>

      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }

      <div class="dialog-content">
        <div class="requests-toolbar">
          <mat-form-field appearance="outline" class="status-filter">
            <mat-label>{{ 'Status' | transloco }}</mat-label>
            <mat-select [value]="statusFilter()" (selectionChange)="onStatusChange($event.value)">
              @for (option of statusOptions; track option.value) {
                <mat-option [value]="option.value">{{ option.label | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>

        <mns-global-table [config]="requestsTable" [rows]="rows()" [loading]="loading()" />
      </div>

      <div class="form-actions">
        <div class="secondary-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close(changed())">
            {{ 'Close' | transloco }}
          </button>
        </div>
        <div class="primary-actions"></div>
      </div>
    </div>
  `,
  styles: `
    .requests-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .status-filter {
      min-width: 200px;
    }
  `,
})
export class PortalRequestsDialogComponent {
  readonly data = inject<PortalRequestsDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<PortalRequestsDialogComponent>);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);
  private readonly auth = inject(AuthService, { optional: true });

  readonly canDecide =
    this.data.canDecide ??
    hasEffectivePermission(this.auth?.user()?.permissions ?? [], 'tenant.isp.subscriptions.write');
  readonly statusOptions = REQUEST_STATUS_FILTER_OPTIONS;
  readonly statusFilter = signal<string>('pending');
  readonly loading = signal(false);
  readonly rows = signal<PortalRequestRow[]>([]);
  readonly changed = signal(false);

  readonly requestsTable = defineGlobalTable({
    key: 'isp-portal-requests',
    uuidField: 'requestUUID',
    emptyLabel: 'isp.portalRequests.empty',
    columns: [
      {
        id: 'subscription',
        label: 'Subscription',
        field: 'subscriptionID',
        uuidField: 'subscriptionUUID',
        kind: 'identity',
      },
      {
        id: 'customer',
        label: 'Customer',
        field: 'customerName',
        translateValue: false,
      },
      {
        id: 'kind',
        label: 'Kind',
        field: 'kind',
        options: PORTAL_REQUEST_KINDS,
      },
      {
        id: 'requested',
        label: 'isp.portalRequests.requestedValues',
        field: 'requestedSummary',
        translateValue: false,
      },
      {
        id: 'protocol',
        label: 'isp.portalRequests.protocol',
        field: 'protocolCode',
        copyable: true,
        translateValue: false,
      },
      {
        id: 'status',
        label: 'Status',
        field: 'status',
        kind: 'status',
        options: PORTAL_REQUEST_STATUSES,
        chipClass: portalRequestStatusChipClass,
      },
      {
        id: 'dateCreated',
        label: 'Created at',
        field: 'dateCreated',
        kind: 'datetime',
      },
    ],
    rowActions: [
      {
        key: 'approve',
        label: 'isp.portalRequests.approve',
        icon: 'check_circle',
        inline: true,
        visible: (row) => this.canDecide && row['status'] === 'pending',
        run: (row) => this.decide(row as PortalRequestRow, 'approve'),
      },
      {
        key: 'reject',
        label: 'isp.portalRequests.reject',
        icon: 'cancel',
        inline: true,
        visible: (row) => this.canDecide && row['status'] === 'pending',
        run: (row) => this.decide(row as PortalRequestRow, 'reject'),
      },
    ],
  });

  readonly pendingCount = computed(
    () => this.rows().filter((row) => row.status === 'pending').length,
  );

  constructor() {
    void this.load();
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const status = this.statusFilter();
      const query = status ? `?status=${encodeURIComponent(status)}` : '';
      const response = await this.data.api.get<{
        data?: { items?: Record<string, unknown>[] };
      }>(`isp/subscription-requests${query}`);
      const items = response?.data?.items ?? [];
      const translate = (key: string) => this.transloco.translate(key);
      this.rows.set(items.map((item) => normalizePortalRequestRow(item, translate)));
    } catch {
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  private decide(request: PortalRequestRow, decision: PortalRequestDecision): void {
    const binding = openCrudComponentDialog(
      this.dialog,
      PortalRequestDecisionDialogComponent,
      'crud-form-dialog',
      {
        data: {
          api: this.data.api,
          request,
          decision,
        },
        onEscape: () => binding.ref.close(false),
      },
    );
    bindDialogClosed(
      binding.ref,
      (saved) => {
        binding.stop();
        if (saved === true) {
          this.changed.set(true);
          void this.load();
        }
      },
      this.destroyRef,
    );
  }
}

/** Opens the subscriber portal requests dialog and returns whether any request was decided. */
export function openPortalRequestsDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: PortalRequestsDialogData,
): Promise<boolean> {
  return new Promise((resolve) => {
    const binding = openCrudComponentDialog(
      dialog,
      PortalRequestsDialogComponent,
      ['crud-form-dialog', 'crud-collection-dialog'],
      {
        data,
        onEscape: () => binding.ref.close(false),
      },
    );
    bindDialogClosed(
      binding.ref,
      (changed) => {
        binding.stop();
        resolve(changed === true);
      },
      destroyRef,
    );
  });
}
