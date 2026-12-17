import { Component } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../../../../services/api.service';
import { ConfigurableCrudCollectionDialog } from '../../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';
import { openCrudTemplateDialog } from '../../../../shared/dialog/crud-dialog.util';

export type AnomalyStatus = 'open' | 'acknowledged' | 'dismissed';

const ANOMALY_STATUS_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: 'open', label: 'voipPabx.anomalyStatus.open' },
  { value: 'acknowledged', label: 'voipPabx.anomalyStatus.acknowledged' },
  { value: 'dismissed', label: 'voipPabx.anomalyStatus.dismissed' },
];

const ANOMALY_KIND_KEYS: Record<string, string> = {
  international: 'voipPabx.anomalyKind.international',
  off_hours: 'voipPabx.anomalyKind.off_hours',
  failure_spike: 'voipPabx.anomalyKind.failure_spike',
  burst: 'voipPabx.anomalyKind.burst',
};

const STATUS_CHIP_CLASS: Record<string, string> = {
  open: 'chip-warning',
  acknowledged: 'chip-info',
  dismissed: 'chip-muted',
};

const AI_RISK_CHIP_CLASS: Record<string, string> = {
  low: 'chip-success',
  medium: 'chip-warning',
  high: 'chip-failed',
};

const STATUS_ACTION_MAP: Record<string, AnomalyStatus> = {
  acknowledge: 'acknowledged',
  dismiss: 'dismissed',
  reopen: 'open',
};

/** Configuration for the PABX account traffic anomalies collection dialog. */
export function accountAnomaliesConfig(
  accountUUID: string,
  accountName?: string,
): ConfigurableCrudConfig {
  const titleSuffix = accountName?.trim() ? ` — ${accountName.trim()}` : '';
  return defineCrud({
    endpoint: 'voip/pabx/anomalies',
    listQuery: { accountUUID },
    uuidField: 'VpyUUID',
    pageTitle: 'voipPabx.anomaliesTitle',
    pageDescription: titleSuffix
      ? `${accountName?.trim() ?? ''}`
      : 'voipPabx.anomaliesDescription',
    createTitle: 'voipPabx.anomaliesTitle',
    editTitle: 'voipPabx.anomaliesTitle',
    dialogDescription: 'voipPabx.anomaliesDescription',
    emptyLabel: 'voipPabx.anomaliesEmpty',
    canCreate: false,
    canEdit: false,
    canDelete: false,
    // crud-bulk-delete-exempt: anomalies are an alert history that is never deleted, only acknowledged or dismissed.
    bulkDelete: false,
    searchEnabled: false,
    statusMode: 'string',
    activeValue: 'open',
    inactiveValue: 'dismissed',
    statusOptions: ANOMALY_STATUS_OPTIONS,
    initialValues: {},
    fields: [],
    columns: [
      {
        id: 'kind',
        label: 'voipPabx.anomalyKindLabel',
        kind: 'text',
        value: (row, translate) => formatKind(row, translate),
      },
      {
        id: 'window',
        label: 'voipPabx.anomalyWindow',
        kind: 'text',
        value: (row) => formatWindow(row),
      },
      {
        id: 'calls',
        label: 'voipPabx.anomalyCalls',
        kind: 'text',
        value: (row, translate) => formatCalls(row, translate),
      },
      {
        id: 'topPrefixes',
        label: 'voipPabx.anomalyTopPrefixes',
        kind: 'text',
        value: (row) => formatTopPrefixes(row),
      },
      {
        id: 'status',
        label: 'Status',
        kind: 'status',
        field: 'Status',
        value: (row, translate) => {
          const status = rowStatus(row);
          return translate(`voipPabx.anomalyStatus.${status}`);
        },
        chipClass: (_value, row) => STATUS_CHIP_CLASS[rowStatus(row)] ?? 'chip-muted',
      },
      {
        id: 'aiRisk',
        label: 'voipPabx.anomalyAiRisk',
        kind: 'status',
        field: 'AiRisk',
        value: (row, translate) => formatAiRisk(row, translate),
        chipClass: (_value, row) => aiRiskChipClass(row),
        detail: (row) => text(row['AiSummary'] ?? row['aiSummary']),
      },
    ],
  });
}

/** Collection dialog listing PABX traffic anomalies with Reconhecer / Descartar / Reabrir actions. */
@Component({
  selector: 'mns-voip-pabx-anomalies-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
  host: { '[class.collection-dialog-host]': '!config.formOnly' },
})
export class VoipPabxAnomaliesDialog extends ConfigurableCrudCollectionDialog {
  override recordUUID(row: ConfigurableCrudRecord): string {
    return text(row['VpyUUID'] ?? row['AnomalyUUID'] ?? row['uuid'] ?? row['id']);
  }

  override rowActions(row: ConfigurableCrudRecord): readonly ConfigurableCrudRowAction[] {
    const status = rowStatus(row);
    return [
      {
        key: 'acknowledge',
        label: 'voipPabx.anomalyAcknowledge',
        icon: 'check_circle',
        visible: () => status !== 'acknowledged',
      },
      {
        key: 'dismiss',
        label: 'voipPabx.anomalyDismiss',
        icon: 'cancel',
        visible: () => status !== 'dismissed',
      },
      {
        key: 'reopen',
        label: 'voipPabx.anomalyReopen',
        icon: 'refresh',
        visible: () => status !== 'open',
      },
    ];
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    const nextStatus = STATUS_ACTION_MAP[action.key];
    if (!nextStatus) return;
    const uuid = this.recordUUID(row);
    if (!uuid) return;
    await this.api.patch(`voip/pabx/anomalies/${encodeURIComponent(uuid)}`, {
      status: nextStatus,
    });
    this.snack.success('voipPabx.anomalyStatusUpdated');
    this.refreshList();
  }
}

/** Opens the traffic anomalies dialog for a PABX account. */
export async function openAccountAnomaliesDialog(
  dialog: MatDialog,
  api: ApiService,
  accountUUID: string,
  accountName?: string,
): Promise<void> {
  const binding = openCrudTemplateDialog(
    dialog,
    VoipPabxAnomaliesDialog,
    ['crud-form-dialog', 'crud-collection-dialog'],
    {
      data: {
        ...accountAnomaliesConfig(accountUUID, accountName),
        requestApi: api,
        collectionDialog: true,
        formOnly: false,
      },
    },
  );
  await firstValueFrom(binding.ref.afterClosed()).finally(binding.stop);
}

function rowStatus(row: ConfigurableCrudRecord): AnomalyStatus {
  const raw = text(row['Status'] ?? row['status']).toLowerCase();
  if (raw === 'acknowledged' || raw === 'dismissed') return raw;
  return 'open';
}

function formatKind(row: ConfigurableCrudRecord, translate: (key: string) => string): string {
  const kind = text(row['Kind'] ?? row['kind']);
  const key = ANOMALY_KIND_KEYS[kind];
  return key ? translate(key) : kind || '-';
}

function formatWindow(row: ConfigurableCrudRecord): string {
  const start = formatIsoShort(row['WindowStart'] ?? row['windowStart']);
  const end = formatIsoShort(row['WindowEnd'] ?? row['windowEnd']);
  if (!start && !end) return '-';
  if (!end) return start;
  return `${start} – ${end}`;
}

function formatIsoShort(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatCalls(row: ConfigurableCrudRecord, translate: (key: string) => string): string {
  const calls = row['CallCount'] ?? row['callCount'];
  const threshold = row['Threshold'] ?? row['threshold'];
  const baseline = row['Baseline'] ?? row['baseline'];
  if (calls === undefined || calls === null) return '-';
  const parts: string[] = [];
  if (threshold !== undefined && threshold !== null) {
    parts.push(`${translate('voipPabx.anomalyThreshold')}: ${threshold}`);
  }
  if (baseline !== undefined && baseline !== null && baseline !== '') {
    parts.push(`${translate('voipPabx.anomalyBaseline')}: ${baseline}`);
  }
  return parts.length ? `${calls} (${parts.join(', ')})` : String(calls);
}

function formatTopPrefixes(row: ConfigurableCrudRecord): string {
  const raw = row['TopPrefixes'] ?? row['topPrefixes'];
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return raw || '-';
    }
  }
  if (!Array.isArray(list) || !list.length) return '-';
  return (
    list
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const item = entry as Record<string, unknown>;
        const prefix = text(item['prefix']);
        const calls = item['calls'];
        if (!prefix) return '';
        return calls !== undefined && calls !== null ? `${prefix} (${calls})` : prefix;
      })
      .filter(Boolean)
      .join(', ') || '-'
  );
}

function formatAiRisk(row: ConfigurableCrudRecord, translate: (key: string) => string): string {
  const risk = text(row['AiRisk'] ?? row['aiRisk']).toLowerCase();
  if (risk === 'low' || risk === 'medium' || risk === 'high') {
    return translate(`voipPabx.anomalyAiRisk.${risk}`);
  }
  const aiStatus = text(row['AiStatus'] ?? row['aiStatus']).toLowerCase();
  if (aiStatus === 'pending' || aiStatus === 'skipped' || aiStatus === 'failed') {
    return translate(`voipPabx.anomalyAiStatus.${aiStatus}`);
  }
  return '-';
}

function aiRiskChipClass(row: ConfigurableCrudRecord): string {
  const risk = text(row['AiRisk'] ?? row['aiRisk']).toLowerCase();
  if (risk in AI_RISK_CHIP_CLASS) return AI_RISK_CHIP_CLASS[risk];
  const aiStatus = text(row['AiStatus'] ?? row['aiStatus']).toLowerCase();
  if (aiStatus === 'failed') return 'chip-failed';
  if (aiStatus === 'pending') return 'chip-warning';
  return 'chip-muted';
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}
