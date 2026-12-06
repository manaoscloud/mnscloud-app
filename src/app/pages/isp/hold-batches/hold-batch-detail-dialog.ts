import { NgClass, NgComponentOutlet } from '@angular/common';
import { Component, DestroyRef, Injector, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ApiService } from '../../../services/api.service';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import {
  CONFIGURABLE_CRUD_EMBEDDED,
  ConfigurableCrudEmbeddedHost,
} from '../../../shared/crud/configurable-crud/configurable-crud-embedded';
import { ConfigurableCrudEmbeddedCollection } from '../../../shared/crud/configurable-crud/configurable-crud-embedded-collection';
import {
  ConfigurableCrudConfig,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { CONFIGURABLE_CRUD_QUICK_CREATE } from '../../../shared/crud/configurable-crud/quick-create';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import { bindDialogClosed } from '../../../shared/dialog/dialog-events.util';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import {
  HOLD_LAYERS,
  HOLD_REASONS,
  firstText,
  formatBatchResultCode,
} from '../subscriptions/subscription-holds';

export const HOLD_BATCH_ACTIONS = [
  { value: 'block', label: 'isp.holdBatch.action.block' },
  { value: 'release', label: 'isp.holdBatch.action.release' },
] as const;

export const HOLD_BATCH_STATES = [
  { value: 'pending_approval', label: 'isp.holdBatch.state.pending_approval' },
  { value: 'approved', label: 'isp.holdBatch.state.approved' },
  { value: 'rejected', label: 'isp.holdBatch.state.rejected' },
  { value: 'cancelled', label: 'isp.holdBatch.state.cancelled' },
  { value: 'expired', label: 'isp.holdBatch.state.expired' },
  { value: 'running', label: 'isp.holdBatch.state.running' },
  { value: 'completed', label: 'isp.holdBatch.state.completed' },
] as const;

export const HOLD_BATCH_ITEM_STATES = [
  { value: 'pending', label: 'isp.holdBatch.itemState.pending' },
  { value: 'done', label: 'isp.holdBatch.itemState.done' },
  { value: 'skipped', label: 'isp.holdBatch.itemState.skipped' },
  { value: 'failed', label: 'isp.holdBatch.itemState.failed' },
] as const;

/** Chip palette of bulk hold batch lifecycle states. */
export function holdBatchStateChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'completed':
      return 'chip-success';
    case 'running':
      return 'chip-running';
    case 'pending_approval':
    case 'approved':
      return 'chip-queued';
    case 'rejected':
      return 'chip-failed';
    case 'expired':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

/** Chip palette of individual batch item states. */
export function holdBatchItemStateChipClass(value: unknown): string {
  switch (String(value ?? '')) {
    case 'done':
      return 'chip-success';
    case 'pending':
      return 'chip-queued';
    case 'failed':
      return 'chip-failed';
    case 'skipped':
      return 'chip-warning';
    default:
      return 'chip-skipped';
  }
}

export interface HoldBatchDetailDialogData {
  batchUUID: string;
  row?: ConfigurableCrudRecord;
  api: ApiService;
}

/**
 * Detail dialog of a bulk hold batch: Summary tab (counts, requester, decider, notes, window)
 * and Items tab (global paginated table of snapshotted subscriptions with state filter and
 * translated result codes).
 */
@Component({
  selector: 'app-isp-hold-batch-detail-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressBarModule,
    MatTabsModule,
    NgClass,
    NgComponentOutlet,
    ReportProblemButtonComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="crud-dialog">
      <div class="dialog-header">
        <div>
          <h2>{{ 'isp.holdBatch.detailTitle' | transloco }}</h2>
          <p>{{ headerSubtitle() }}</p>
        </div>
        <mns-report-problem-button />
      </div>

      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }

      <div class="dialog-content">
        <div class="dialog-scroll">
          <mat-tab-group class="form-tabs">
            <mat-tab [label]="'isp.holdBatch.summaryTab' | transloco">
              <div class="tab-content">
                @if (batch(); as item) {
                  <dl class="batch-summary-grid">
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.idColumn' | transloco }}</dt>
                      <dd>{{ item['IhbID'] || '-' }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'State' | transloco }}</dt>
                      <dd>
                        <span
                          class="status-chip"
                          [ngClass]="stateChipClass(item['IhbState'])"
                        >
                          {{ stateLabel(item['IhbState']) }}
                        </span>
                      </dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.actionColumn' | transloco }}</dt>
                      <dd>{{ actionLabel(item['IhbAction']) }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'Reason' | transloco }}</dt>
                      <dd>{{ reasonLabel(item['IhbReason']) }}</dd>
                    </div>
                    @if (item['IhbAction'] === 'block') {
                      <div class="batch-summary-item">
                        <dt>{{ 'Layer' | transloco }}</dt>
                        <dd>{{ layerLabel(item['IhbLayer']) }}</dd>
                      </div>
                    }
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.targetCount' | transloco }}</dt>
                      <dd>{{ countOf(item['IhbTargetCount']) }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.doneCount' | transloco }}</dt>
                      <dd>{{ countOf(item['IhbDoneCount']) }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.skippedCount' | transloco }}</dt>
                      <dd>{{ countOf(item['IhbSkippedCount']) }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.failedCount' | transloco }}</dt>
                      <dd>{{ countOf(item['IhbFailedCount']) }}</dd>
                    </div>
                    @if (item['IhbStartsAt']) {
                      <div class="batch-summary-item">
                        <dt>{{ 'Starts at' | transloco }}</dt>
                        <dd>{{ formatDateTime(item['IhbStartsAt']) }}</dd>
                      </div>
                    }
                    @if (item['IhbEndsAt']) {
                      <div class="batch-summary-item">
                        <dt>{{ 'Ends at' | transloco }}</dt>
                        <dd>{{ formatDateTime(item['IhbEndsAt']) }}</dd>
                      </div>
                    }
                    <div class="batch-summary-item">
                      <dt>{{ 'isp.holdBatch.requestedBy' | transloco }}</dt>
                      <dd>{{ actorText(item, ['IhbRequestedByName', 'RequestedByName']) }}</dd>
                    </div>
                    <div class="batch-summary-item">
                      <dt>{{ 'Created at' | transloco }}</dt>
                      <dd>{{ formatDateTime(item['IhbDateCreated']) }}</dd>
                    </div>
                    @if (actorText(item, ['IhbDecidedByName', 'DecidedByName']) !== '-') {
                      <div class="batch-summary-item">
                        <dt>{{ 'isp.holdBatch.decidedBy' | transloco }}</dt>
                        <dd>{{ actorText(item, ['IhbDecidedByName', 'DecidedByName']) }}</dd>
                      </div>
                    }
                    @if (item['IhbDecidedAt']) {
                      <div class="batch-summary-item">
                        <dt>{{ 'isp.holdBatch.decidedAt' | transloco }}</dt>
                        <dd>{{ formatDateTime(item['IhbDecidedAt']) }}</dd>
                      </div>
                    }
                    @if (item['IhbNote']) {
                      <div class="batch-summary-item batch-summary-wide">
                        <dt>{{ 'isp.hold.note' | transloco }}</dt>
                        <dd>{{ item['IhbNote'] }}</dd>
                      </div>
                    }
                    @if (item['IhbDecisionNote']) {
                      <div class="batch-summary-item batch-summary-wide">
                        <dt>{{ 'isp.holdBatch.decisionNote' | transloco }}</dt>
                        <dd>{{ item['IhbDecisionNote'] }}</dd>
                      </div>
                    }
                  </dl>
                }
              </div>
            </mat-tab>

            <mat-tab [label]="'isp.holdBatch.itemsTab' | transloco">
              <div class="tab-content related-collection-tab">
                <ng-container *ngComponentOutlet="itemsTable; injector: itemsTableInjector" />
              </div>
            </mat-tab>
          </mat-tab-group>
        </div>
      </div>

      <div class="form-actions">
        <div class="secondary-actions"></div>
        <div class="primary-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close()">
            {{ 'Close' | transloco }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .batch-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 12px 16px;
      margin: 0;
    }
    .batch-summary-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .batch-summary-item dt {
      font-size: 0.8rem;
      color: var(--mat-sys-color-on-surface-variant);
    }
    .batch-summary-item dd {
      margin: 0;
      font-weight: 500;
      word-break: break-word;
    }
    .batch-summary-wide {
      grid-column: 1 / -1;
    }
  `,
})
export class HoldBatchDetailDialogComponent {
  readonly data = inject<HoldBatchDetailDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<HoldBatchDetailDialogComponent>);
  private readonly injector = inject(Injector);
  private readonly dateTime = inject(DateTimeFormatService);
  private readonly transloco = inject(TranslocoService);

  protected readonly itemsTable = ConfigurableCrudEmbeddedCollection;

  private readonly detailResource = resource({
    loader: async () =>
      (
        await this.data.api.get<{ data?: { item?: ConfigurableCrudRecord } }>(
          `isp/hold-batches/${this.data.batchUUID}`,
        )
      )?.data?.item ?? null,
  });

  readonly loading = computed(() => this.detailResource.isLoading());
  readonly batch = computed<ConfigurableCrudRecord | null>(
    () => this.detailResource.value() ?? this.data.row ?? null,
  );

  readonly headerSubtitle = computed(() => {
    const item = this.batch();
    const id = String(item?.['IhbID'] ?? '').trim();
    return id || this.data.batchUUID;
  });

  protected readonly itemsTableInjector = Injector.create({
    parent: this.injector,
    providers: [
      {
        provide: CONFIGURABLE_CRUD_EMBEDDED,
        useValue: {
          config: defineCrud({
            endpoint: `isp/hold-batches/${this.data.batchUUID}/items`,
            requestApi: this.data.api,
            uuidField: 'IhiUUID',
            pageTitle: 'isp.holdBatch.itemsTab',
            pageDescription: 'isp.holdBatch.itemsTabDescription',
            emptyLabel: 'isp.holdBatch.itemsEmpty',
            canCreate: false,
            canEdit: false,
            canDelete: false,
            statusFilter: false,
            searchEnabled: false,
            serverSidePagination: true,
            listFilters: [
              {
                key: 'state',
                label: 'State',
                paramKey: 'state',
                type: 'select',
                span: 1,
                options: HOLD_BATCH_ITEM_STATES,
                emptyLabel: 'All',
              },
            ],
            initialValues: {},
            fields: [],
            columns: [
              {
                id: 'subscription',
                label: 'Subscription',
                field: 'IsbID',
                kind: 'identity',
                uuidField: 'IspSubscriptionIsbUUID',
                value: (row) => firstText(row, ['IsbID', 'SubscriptionID', 'IspSubscriptionIsbUUID']),
                detail: (row) => firstText(row, ['CustomerName']),
              },
              {
                id: 'state',
                label: 'State',
                field: 'IhiState',
                kind: 'status',
                options: HOLD_BATCH_ITEM_STATES,
                chipClass: holdBatchItemStateChipClass,
              },
              {
                id: 'result',
                label: 'isp.holdBatch.resultColumn',
                field: 'IhiResult',
                value: (row, translate) =>
                  formatBatchResultCode(row['IhiResult'], translate) || '-',
                translateValue: false,
              },
              {
                id: 'updatedAt',
                label: 'Updated at',
                field: 'IhiDateUpdated',
                kind: 'datetime',
                optional: true,
              },
            ],
          }),
          options: () => [],
          label: () => '',
          loading: () => false,
          deleteUrl: () => '',
          rowAdded: async () => undefined,
          changed: () => undefined,
          attach: () => () => undefined,
        } satisfies ConfigurableCrudEmbeddedHost,
      },
      { provide: CONFIGURABLE_CRUD_QUICK_CREATE, useValue: null },
    ],
  });

  stateChipClass(value: unknown): string {
    return holdBatchStateChipClass(value);
  }

  stateLabel(value: unknown): string {
    const code = String(value ?? '');
    const option = HOLD_BATCH_STATES.find((item) => item.value === code);
    return option ? this.transloco.translate(option.label) : code || '-';
  }

  actionLabel(value: unknown): string {
    const code = String(value ?? '');
    const option = HOLD_BATCH_ACTIONS.find((item) => item.value === code);
    return option ? this.transloco.translate(option.label) : code || '-';
  }

  reasonLabel(value: unknown): string {
    const code = String(value ?? '');
    const option = HOLD_REASONS.find((item) => item.value === code);
    return option ? this.transloco.translate(option.label) : code || '-';
  }

  layerLabel(value: unknown): string {
    const code = String(value ?? '');
    const option = HOLD_LAYERS.find((item) => item.value === code);
    return option ? this.transloco.translate(option.label) : code || '-';
  }

  countOf(value: unknown): number {
    return Number(value ?? 0);
  }

  actorText(row: ConfigurableCrudRecord, keys: readonly string[]): string {
    return firstText(row, keys) || '-';
  }

  formatDateTime(value: unknown): string {
    if (value === null || value === undefined || value === '') return '-';
    return this.dateTime.formatDateTime(String(value), 'short', 'short') || '-';
  }
}

/** One-shot approval or rejection form for a pending bulk hold batch. */
export function holdBatchDecisionForm(
  row: ConfigurableCrudRecord,
  decision: 'approve' | 'reject',
): ConfigurableCrudConfig {
  const isApprove = decision === 'approve';
  return defineCrud({
    endpoint: `isp/hold-batches/${String(row['IhbUUID'])}/decision`,
    uuidField: 'IhbUUID',
    pageTitle: isApprove ? 'isp.holdBatch.approveTitle' : 'isp.holdBatch.rejectTitle',
    pageDescription: isApprove
      ? 'isp.holdBatch.approveDescription'
      : 'isp.holdBatch.rejectDescription',
    createTitle: isApprove ? 'isp.holdBatch.approveTitle' : 'isp.holdBatch.rejectTitle',
    dialogDescription: isApprove
      ? 'isp.holdBatch.approveDescription'
      : 'isp.holdBatch.rejectDescription',
    savedMessage: isApprove ? 'isp.holdBatch.approvedMessage' : 'isp.holdBatch.rejectedMessage',
    statusFilter: false,
    canEdit: false,
    canDelete: false,
    columns: [],
    initialValues: { note: '' },
    fields: [
      {
        key: 'note',
        label: 'isp.holdBatch.decisionNote',
        type: 'textarea',
        span: 4,
        rows: 4,
        help: 'isp.holdBatch.decisionNoteHelp',
      },
    ],
    payload: (values) => {
      const note = String(values['note'] ?? '').trim();
      return {
        revision: Number(row['IhbRevision']),
        decision,
        ...(note ? { note } : {}),
      };
    },
  });
}

/** Opens the bulk hold batch detail dialog. */
export function openHoldBatchDetailDialog(
  dialog: MatDialog,
  destroyRef: DestroyRef,
  data: HoldBatchDetailDialogData,
): Promise<void> {
  return new Promise((resolve) => {
    const binding = openCrudComponentDialog(
      dialog,
      HoldBatchDetailDialogComponent,
      ['crud-form-dialog', 'crud-collection-dialog'],
      {
        data,
        onEscape: () => binding.ref.close(),
      },
    );
    bindDialogClosed(
      binding.ref,
      () => {
        binding.stop();
        resolve();
      },
      destroyRef,
    );
  });
}
