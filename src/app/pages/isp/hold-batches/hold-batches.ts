import { Component, DestroyRef, afterNextRender, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute } from '@angular/router';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { injectIspAccountApi } from '../../../shared/isp/isp-account-context';
import { HOLD_REASONS, firstText } from '../subscriptions/subscription-holds';
import {
  HOLD_BATCH_ACTIONS,
  HOLD_BATCH_STATES,
  holdBatchDecisionForm,
  holdBatchStateChipClass,
  openHoldBatchDetailDialog,
} from './hold-batch-detail-dialog';

const isPendingApproval = (row: ConfigurableCrudRecord): boolean =>
  String(row['IhbState'] ?? '') === 'pending_approval';

interface HoldBatchesConfigDeps {
  can: (permission: string) => boolean;
  currentUserUUID: () => string;
  openDetail: (row: ConfigurableCrudRecord) => Promise<void>;
}

function holdBatchesConfig(deps: HoldBatchesConfigDeps) {
  const canApprove = () => deps.can('tenant.isp.subscriptions.bulk-approve');
  const canBulkBlock = () => deps.can('tenant.isp.subscriptions.bulk-block');
  const isOwnBatch = (row: ConfigurableCrudRecord): boolean => {
    const me = deps.currentUserUUID().trim().toLowerCase();
    const requester = String(row['IhbRequestedByUsrUUID'] ?? '').trim().toLowerCase();
    return Boolean(me && requester && me === requester);
  };

  return defineCrud({
    endpoint: 'isp/hold-batches',
    uuidField: 'IhbUUID',
    serverSidePagination: true,
    pageTitle: 'isp.holdBatch.pageTitle',
    pageDescription: 'isp.holdBatch.pageDescription',
    emptyLabel: 'isp.holdBatch.empty',
    canCreate: false,
    canEdit: false,
    canDelete: false,
    statusFilter: false,
    searchEnabled: false,
    listFilters: [
      {
        key: 'state',
        label: 'State',
        paramKey: 'state',
        type: 'select',
        span: 1,
        options: HOLD_BATCH_STATES,
        emptyLabel: 'All',
      },
    ],
    initialValues: {},
    fields: [],
    columns: [
      {
        id: 'id',
        label: 'isp.holdBatch.idColumn',
        field: 'IhbID',
        uuidField: 'IhbUUID',
        kind: 'identity',
        rowAction: 'detail',
      },
      {
        id: 'action',
        label: 'isp.holdBatch.actionColumn',
        field: 'IhbAction',
        options: HOLD_BATCH_ACTIONS,
      },
      {
        id: 'reason',
        label: 'Reason',
        field: 'IhbReason',
        kind: 'related',
        options: HOLD_REASONS,
        detail: (row) => String(row['IhbNote'] ?? '').trim(),
      },
      {
        id: 'state',
        label: 'State',
        field: 'IhbState',
        kind: 'status',
        options: HOLD_BATCH_STATES,
        chipClass: holdBatchStateChipClass,
      },
      {
        id: 'targetCount',
        label: 'isp.holdBatch.targetCount',
        field: 'IhbTargetCount',
        kind: 'number',
      },
      {
        id: 'doneCount',
        label: 'isp.holdBatch.doneCount',
        field: 'IhbDoneCount',
        kind: 'number',
      },
      {
        id: 'skippedCount',
        label: 'isp.holdBatch.skippedCount',
        field: 'IhbSkippedCount',
        kind: 'number',
      },
      {
        id: 'failedCount',
        label: 'isp.holdBatch.failedCount',
        field: 'IhbFailedCount',
        kind: 'number',
      },
      {
        id: 'requestedBy',
        label: 'isp.holdBatch.requestedBy',
        field: 'IhbRequestedByName',
        value: (row) => firstText(row, ['IhbRequestedByName', 'RequestedByName']),
        translateValue: false,
      },
      {
        id: 'decidedBy',
        label: 'isp.holdBatch.decidedBy',
        field: 'IhbDecidedByName',
        kind: 'related',
        value: (row) => firstText(row, ['IhbDecidedByName', 'DecidedByName']),
        detail: (row) => String(row['IhbDecisionNote'] ?? '').trim(),
        translateValue: false,
      },
      {
        id: 'createdAt',
        label: 'Created at',
        field: 'IhbDateCreated',
        kind: 'datetime',
      },
      {
        id: 'decidedAt',
        label: 'isp.holdBatch.decidedAt',
        field: 'IhbDecidedAt',
        kind: 'datetime',
        optional: true,
      },
      {
        id: 'startsAt',
        label: 'Starts at',
        field: 'IhbStartsAt',
        kind: 'datetime',
        optional: true,
      },
      {
        id: 'endsAt',
        label: 'Ends at',
        field: 'IhbEndsAt',
        kind: 'datetime',
        optional: true,
      },
    ],
    rowActions: [
      {
        key: 'detail',
        label: 'isp.holdBatch.detail',
        icon: 'visibility',
        inline: true,
        run: (row) => deps.openDetail(row),
      },
      {
        key: 'approve',
        label: 'isp.holdBatch.approve',
        icon: 'check_circle',
        visible: (row) => canApprove() && isPendingApproval(row) && !isOwnBatch(row),
        form: (row) => holdBatchDecisionForm(row, 'approve'),
      },
      {
        key: 'reject',
        label: 'isp.holdBatch.reject',
        icon: 'cancel',
        visible: (row) => canApprove() && isPendingApproval(row) && !isOwnBatch(row),
        form: (row) => holdBatchDecisionForm(row, 'reject'),
      },
      {
        key: 'cancel',
        label: 'isp.holdBatch.cancel',
        icon: 'block',
        visible: (row) => canBulkBlock() && isPendingApproval(row),
        request: {
          method: 'post',
          endpoint: (row) => `isp/hold-batches/${String(row['IhbUUID'])}/cancel`,
          body: (row) => ({ revision: Number(row['IhbRevision']) }),
          successMessage: 'isp.holdBatch.cancelledMessage',
          confirm: {
            title: 'isp.holdBatch.cancelTitle',
            message: 'isp.holdBatch.cancelConfirm',
            confirmLabel: 'isp.holdBatch.cancel',
          },
        },
      },
    ],
  });
}

@Component({
  selector: 'app-isp-hold-batches',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspHoldBatchesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    const api = injectIspAccountApi('isp/hold-batches');
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    const route = inject(ActivatedRoute);

    const can = (permission: string) =>
      hasEffectivePermission(auth.user()?.permissions ?? [], permission);

    const openDetail = (row: ConfigurableCrudRecord): Promise<void> =>
      openHoldBatchDetailDialog(dialog, destroyRef, {
        batchUUID: String(row['IhbUUID']),
        row,
        api,
      });

    super(
      holdBatchesConfig({
        can,
        currentUserUUID: () => auth.user()?.uuid ?? '',
        openDetail,
      }),
    );

    const initialBatchUUID = route.snapshot.queryParamMap.get('batchUUID')?.trim();
    if (initialBatchUUID) {
      afterNextRender(() => {
        void openHoldBatchDetailDialog(dialog, destroyRef, {
          batchUUID: initialBatchUUID,
          api,
        });
      });
    }
  }
}
