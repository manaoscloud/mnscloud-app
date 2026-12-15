import { Component } from '@angular/core';
import { mgmtVpnErrorMessage } from '../../../core/mgmt-vpn-error';
import { ConfigurableCrudCollectionDialog } from '../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  type ConfigurableCrudConfig,
  type ConfigurableCrudRecord,
  type ConfigurableCrudSaveContext,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import type { InstallCommandDialogData } from '../../../shared/install-command-dialog/install-command-dialog';
import { formText } from '../network-options';

export type MgmtVpnEnrollScriptPart = {
  key: string;
  title: string;
  script: string;
};

export type MgmtVpnEnrollScriptResponse = {
  protocol: 'wireguard' | 'sstp';
  routerOs: 6 | 7;
  parts: MgmtVpnEnrollScriptPart[];
  removal?: MgmtVpnEnrollScriptPart[];
  needsPublicKey?: boolean;
  warnings?: string[];
};

type EnrollFormConfig = ConfigurableCrudConfig & {
  onSaved?: (response: unknown) => void;
};

/**
 * One-shot form dialog for enrollment script generation and WireGuard public key submission.
 * It needs its own @Component: without it Angular renders the parent dialog and the
 * afterSave/errorMessage overrides never run (the script dialog did not open).
 */
@Component({
  selector: 'mns-mgmt-vpn-enroll-form-dialog',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class MgmtVpnEnrollFormDialog extends ConfigurableCrudCollectionDialog {
  protected override errorMessage(error: unknown): string {
    return mgmtVpnErrorMessage(error) ?? super.errorMessage(error);
  }

  protected override afterSave(context: ConfigurableCrudSaveContext<ConfigurableCrudRecord>): void {
    (this.config as EnrollFormConfig).onSaved?.(context.response);
  }
}

/** Whether a device row uses the management VPN network path. */
export function isMgmtVpnDevice(row: ConfigurableCrudRecord): boolean {
  return formText(row['NwdNetworkPath']) === 'mgmt_vpn';
}

/** Whether a device row uses the management VPN path with a MikroTik RouterOS adapter. */
export function isMikrotikMgmtVpnDevice(row: ConfigurableCrudRecord): boolean {
  return isMgmtVpnDevice(row) && formText(row['NwdVendorType']) === 'mikrotik_routeros';
}

/** Extracts the major RouterOS version (6 or 7) from the stored OS version string. */
export function inferRouterOsMajor(osVersion: unknown): 6 | 7 | null {
  const text = formText(osVersion) ?? '';
  if (/^v?6(?:\.|$)/i.test(text)) return 6;
  if (/^v?7(?:\.|$)/i.test(text)) return 7;
  return null;
}

/** Public key submission is only for MikroTik mgmt_vpn devices not running RouterOS v6 (SSTP). */
export function canShowPeerKeyAction(row: ConfigurableCrudRecord): boolean {
  return isMikrotikMgmtVpnDevice(row) && inferRouterOsMajor(row['NwdOsVersion']) !== 6;
}

/** Form configuration asking which RouterOS version (6 or 7) to generate the script for. */
export function enrollScriptFormConfig(
  base: string,
  row: ConfigurableCrudRecord,
  onSaved: (response: unknown) => void,
): EnrollFormConfig {
  const uuid = String(row['NwdUUID'] ?? '');
  const major = inferRouterOsMajor(row['NwdOsVersion']);
  return Object.assign(
    defineCrud({
      endpoint: `${base}/devices/${encodeURIComponent(uuid)}/mgmt-vpn/enroll-script`,
      uuidField: 'NwdUUID',
      pageTitle: 'network.mgmtVpn.enrollScript.action',
      pageDescription: 'network.mgmtVpn.enrollScript.formDescription',
      dialogDescription: 'network.mgmtVpn.enrollScript.formDescription',
      createTitle: 'network.mgmtVpn.enrollScript.action',
      editTitle: 'network.mgmtVpn.enrollScript.action',
      searchPlaceholder: 'Search',
      emptyLabel: 'No records found.',
      deleteTitle: 'Delete',
      deleteMessage: 'Delete',
      deleteSelectedTitle: 'Delete',
      deleteSelectedMessage: 'Delete',
      savedMessage: 'network.mgmtVpn.enrollScript.generated',
      deletedMessage: 'Deleted',
      deleteFailedMessage: 'Failed to delete.',
      initialValues: {
        routerOs: major ? String(major) : '',
      },
      fields: [
        {
          key: 'routerOs',
          label: 'network.mgmtVpn.enrollScript.routerOs',
          type: 'select',
          required: true,
          span: 1,
          options: [
            { value: '7', label: 'network.mgmtVpn.enrollScript.routerOs7' },
            { value: '6', label: 'network.mgmtVpn.enrollScript.routerOs6' },
          ],
          help: 'network.mgmtVpn.enrollScript.routerOsHelp',
        },
      ],
      payload: (values) => ({
        routerOs: Number(values['routerOs']),
      }),
      columns: [],
    }),
    { onSaved },
  );
}

/** Form configuration for submitting the WireGuard public key generated on a RouterOS v7 device. */
export function peerKeyFormConfig(
  base: string,
  row: ConfigurableCrudRecord,
): ConfigurableCrudConfig {
  const uuid = String(row['NwdUUID'] ?? '');
  return defineCrud({
    endpoint: `${base}/devices/${encodeURIComponent(uuid)}/mgmt-vpn/peer-key`,
    createMethod: 'put',
    uuidField: 'NwdUUID',
    pageTitle: 'network.mgmtVpn.enrollScript.peerKeyAction',
    pageDescription: 'network.mgmtVpn.enrollScript.peerKeyDescription',
    dialogDescription: 'network.mgmtVpn.enrollScript.peerKeyDescription',
    createTitle: 'network.mgmtVpn.enrollScript.peerKeyAction',
    editTitle: 'network.mgmtVpn.enrollScript.peerKeyAction',
    searchPlaceholder: 'Search',
    emptyLabel: 'No records found.',
    deleteTitle: 'Delete',
    deleteMessage: 'Delete',
    deleteSelectedTitle: 'Delete',
    deleteSelectedMessage: 'Delete',
    savedMessage: 'network.mgmtVpn.enrollScript.peerKeySaved',
    deletedMessage: 'Deleted',
    deleteFailedMessage: 'Failed to delete.',
    initialValues: {
      publicKey: '',
    },
    fields: [
      {
        key: 'publicKey',
        label: 'network.mgmtVpn.publicKey',
        required: true,
        span: 1,
        placeholder: 'network.mgmtVpn.enrollScript.publicKeyPlaceholder',
        help: 'network.mgmtVpn.enrollScript.publicKeyHelp',
      },
    ],
    payload: (values) => ({
      publicKey: formText(values['publicKey']),
    }),
    columns: [],
  });
}

function enrollDialogDetails(deviceName: string, response: MgmtVpnEnrollScriptResponse) {
  return [
    { label: 'Device', value: deviceName },
    {
      label: 'network.mgmtVpnAddresses.peerProtocol',
      value: response.protocol === 'sstp' ? 'SSTP' : 'WireGuard',
    },
    { label: 'network.osVersion', value: `RouterOS v${response.routerOs}` },
  ];
}

/** Builds the multi-part InstallCommandDialog payload for the generated connection script. */
export function enrollScriptDialogData(
  deviceName: string,
  response: MgmtVpnEnrollScriptResponse,
  onShowRemoval?: () => void,
): InstallCommandDialogData {
  const hasRemoval = Boolean(response.removal?.length && onShowRemoval);
  const warningKeys: Record<string, string> = {
    backup_sstp_not_configured: 'network.mgmtVpn.enrollScript.backupSstpNotConfiguredWarning',
    backup_unavailable: 'network.mgmtVpn.enrollScript.backupUnavailableWarning',
    backup_enrollment_failed: 'network.mgmtVpn.enrollScript.backupEnrollmentFailedWarning',
  };
  const extraWarnings = Object.keys(warningKeys)
    .filter((code) => (response.warnings ?? []).includes(code))
    .map((code) => warningKeys[code]);
  return {
    title: 'network.mgmtVpn.enrollScript.dialogTitle',
    description: 'network.mgmtVpn.enrollScript.dialogDescription',
    warning:
      response.protocol === 'sstp'
        ? 'network.mgmtVpn.enrollScript.sstpWarning'
        : 'network.mgmtVpn.enrollScript.wireguardWarning',
    ...(extraWarnings.length ? { warnings: extraWarnings } : {}),
    details: enrollDialogDetails(deviceName, response),
    parts: (response.parts ?? []).map((part) => ({
      title: part.title,
      command: part.script,
    })),
    ...(hasRemoval
      ? {
          secondaryAction: {
            label: 'network.mgmtVpn.enrollScript.removalButton',
            icon: 'delete_sweep',
            onClick: onShowRemoval!,
          },
        }
      : {}),
  };
}

/** Builds the InstallCommandDialog payload for the removal script returned by enroll-script. */
export function removalScriptDialogData(
  deviceName: string,
  response: MgmtVpnEnrollScriptResponse,
  onBack?: () => void,
): InstallCommandDialogData {
  return {
    title: 'network.mgmtVpn.enrollScript.removalTitle',
    description: 'network.mgmtVpn.enrollScript.removalDescription',
    warning: 'network.mgmtVpn.enrollScript.removalWarning',
    details: enrollDialogDetails(deviceName, response),
    parts: (response.removal ?? []).map((part) => ({
      title: part.title,
      command: part.script,
    })),
    ...(onBack
      ? {
          secondaryAction: {
            label: 'network.mgmtVpn.enrollScript.backToConnect',
            icon: 'arrow_back',
            onClick: onBack,
          },
        }
      : {}),
  };
}
