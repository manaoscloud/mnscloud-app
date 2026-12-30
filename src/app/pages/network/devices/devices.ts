import { deviceCatalogFields } from '../network-catalog-fields';
import {
  deviceCatalogPayload,
  deviceVendorLabel,
  deviceModelLabel,
} from '../network-catalog-selection';
import { networkDeviceIspActions } from '../network-isp-bridge';
import { Router } from '@angular/router';
import { remoteLaunchLink } from '../../support/remote/remote-context';
import { Component, computed, inject, resource } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { injectPlatformScope } from '../../../core/scope/route-scope';
import { mgmtVpnErrorMessage } from '../../../core/mgmt-vpn-error';
import { AuthService } from '../../../services/auth.service';
import { openInstallCommandDialog } from '../../../shared/install-command-dialog/open-install-command-dialog';
import { openDataViewerDialog } from '../../../shared/data-viewer-dialog/data-viewer-dialog';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRelatedCollection,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import {
  ACCESS_COLUMNS,
  ACCESS_INITIAL_VALUES,
  NetworkDeviceType,
  NetworkDeviceTypeCatalog,
  YES_NO_OPTIONS,
  accessFieldChange,
  accessFields,
  accessMethodsFor,
  accessPayload,
  crudRights,
  crudTexts,
  formFlag,
  formText,
  formTexts,
  injectNetworkPermission,
  networkBase,
  enumColumn,
  recordState,
  stateFields,
  statusField,
} from '../network-options';
import {
  accessMethodOptions,
  deviceClassOptions,
  lifecycleOptions,
  networkPathOptions,
  orderAdaptersByVendor,
  type NetworkTaxonomy,
} from '../network-taxonomy';
import { NetworkTaxonomyService } from '../network-taxonomy.service';
import { BillingService, type BillingCatalogItem } from '../../billing/shared/billing.service';
import { credentialCollectionConfig } from '../network-credentials';
import {
  ConnectionActions,
  accessGatewayErrorMessage,
  accessTestCredentialBlock,
  connectionHistoryConfig,
  runAccessTest,
  showAccessTestResult,
  showConnection,
  showRecording,
} from './device-connections';
import {
  deviceSupportSessionsConfig,
  remoteConsoleLink,
} from '../../support/remote/remote-sessions';
import {
  MgmtVpnEnrollFormDialog,
  type MgmtVpnEnrollScriptResponse,
  canShowPeerKeyAction,
  enrollScriptDialogData,
  enrollScriptFormConfig,
  isMgmtVpnDevice,
  isMikrotikMgmtVpnDevice,
  peerKeyFormConfig,
  removalScriptDialogData,
} from './device-mgmt-vpn-enroll';
import {
  type MgmtVpnDeviceStateResponse,
  mgmtVpnStateDialogData,
} from '../mgmt-vpn/mgmt-vpn-state';

type Translate = (key: string) => string;

export type MgmtVpnPrice = { amount: number; currency: string };

/** Finds the tenant-facing monthly catalog price for the management VPN resource. */
export function mgmtVpnPriceFromCatalog(rows: readonly BillingCatalogItem[]): MgmtVpnPrice | null {
  const row = rows.find(
    (item) =>
      ['module.network.mgmt_tunnel', 'network.mgmt_tunnel'].includes(String(item.BprCode ?? '')) &&
      item.BpcBillingMode === 'MONTHLY' &&
      item.BpcUnitCode === 'UNIT' &&
      typeof item.BpcUnitPrice === 'number' &&
      Number.isFinite(item.BpcUnitPrice) &&
      item.BpcUnitPrice >= 0,
  );
  if (!row) return null;
  const currency = String(row.BpcCurrency ?? '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{3}$/.test(currency) ? { amount: Number(row.BpcUnitPrice), currency } : null;
}

/** Devices copied from Hosting network devices keep being edited there (the API refuses here). */
function managedByHosting(row: ConfigurableCrudRecord): boolean {
  return Number(row['ManagedByHosting'] ?? 0) === 1;
}

/** Address of the management VPN the tenant owns (`GET /network/mgmt-vpn/addresses`). */
export type MgmtVpnAddress = {
  NvaUUID: string;
  NvaAddress: string;
  HubName?: string | null;
  NetworkDeviceNwdUUID?: string | null;
  DeviceName?: string | null;
};

/** Management VPN path of a tenant device: the host must be one of the tenant's own addresses. */
export function usesMgmtVpnAddress(platform: boolean, values: ConfigurableCrudRecord): boolean {
  return !platform && formText(values['networkPath']) === 'mgmt_vpn';
}

/** Addresses a device can take: the unbound ones plus the one already bound to this device. */
export function selectableMgmtVpnAddresses(
  addresses: readonly MgmtVpnAddress[],
  deviceUUID: string,
): MgmtVpnAddress[] {
  return addresses.filter(
    (address) =>
      !address.NetworkDeviceNwdUUID ||
      (deviceUUID !== '' && address.NetworkDeviceNwdUUID === deviceUUID),
  );
}

/** Automatic allocation is always available; assigned addresses remain selectable. */
export function mgmtVpnAddressOptions(
  addresses: readonly MgmtVpnAddress[],
  deviceUUID: string,
): ConfigurableCrudOption[] {
  return [
    {
      value: '',
      label: 'network.mgmtVpnAutomatic',
      description: 'network.mgmtVpnAutomaticDescription',
      searchText: 'automatic auto',
    },
    ...selectableMgmtVpnAddresses(addresses, deviceUUID).map((address) => ({
      value: address.NvaAddress,
      label: address.NvaAddress,
      description: address.HubName ?? '',
      searchText: `${address.NvaAddress} ${address.HubName ?? ''}`,
    })),
  ];
}

/** A stale device revision: the edit keeps the draft and asks to reopen the device. */
export function deviceErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return code === 'NETWORK_REVISION_CONFLICT' ? 'network.deviceRevisionConflict' : null;
}

/** Tenant devices are reached only while remote support is on (managed device unit, ST-J1). */
function remoteSupportOff(platform: boolean, row: ConfigurableCrudRecord): string | null {
  return !platform && Number(row['NwdRemoteSupportEnabled'] ?? 0) !== 1
    ? 'network.remoteSupport.requiredReason'
    : null;
}

function remoteSupportRequest(base: string, enabled: boolean) {
  return {
    method: 'put' as const,
    endpoint: (row: ConfigurableCrudRecord) =>
      `${base}/devices/${String(row['NwdUUID'])}/remote-support`,
    body: (row: ConfigurableCrudRecord) => ({
      enabled,
      revision: Number(row['NwdRevision']),
    }),
    successMessage: enabled ? 'network.remoteSupport.enabled' : 'network.remoteSupport.disabled',
    confirm: enabled
      ? {
          title: 'network.remoteSupport.enable',
          message: 'network.remoteSupport.enableMessage',
          confirmLabel: 'network.remoteSupport.enable',
        }
      : {
          title: 'network.remoteSupport.disable',
          message: 'network.remoteSupport.disableMessage',
          confirmLabel: 'network.remoteSupport.disable',
        },
  };
}

function hostKeyText(row: ConfigurableCrudRecord, translate: Translate): string {
  const fingerprint = formText(row['NwdHostKeyFingerprint']);
  if (!fingerprint) return translate('network.hostKeyNotPinned');
  const algorithm = formText(row['NwdHostKeyAlgorithm']);
  return algorithm ? `${algorithm} ${fingerprint}` : fingerprint;
}

/** Record, network path and the read-only pinned host key (credentials are their own tab). */
function deviceFields(
  platform: boolean,
  translate: Translate,
  hasMgmtAddresses: () => boolean,
  taxonomy: () => NetworkTaxonomy | undefined,
  mgmtVpnPrice: () => MgmtVpnPrice | null,
): ConfigurableCrudField[] {
  const sites = `${networkBase(platform)}/sites?status=1`;
  return [
    statusField('Nwd'),
    ...deviceCatalogFields(platform, taxonomy),
    {
      key: 'name',
      source: 'NwdName',
      label: 'Name',
      required: true,
      span: 1,
      placeholder: 'network.deviceNamePlaceholder',
    },
    {
      key: 'siteUUID',
      source: 'NetworkSiteNwsUUID',
      label: 'network.site',
      type: 'search-select',
      required: true,
      span: 1,
      help: 'network.deviceSiteHelp',
      remoteLookup: {
        endpoint: sites,
        uuidField: 'NwsUUID',
        labelField: 'NwsName',
        selectedLabelField: 'SiteName',
        descriptionField: 'CustomerName',
      },
    },
    {
      key: 'vendorType',
      source: 'NwdVendorType',
      label: 'network.vendorType',
      type: 'search-select',
      required: true,
      span: 1,
      help: 'network.vendorTypeHelp',
      quickCreate: false,
      quickCreateExemptReason:
        'Device types come from the API adapter catalog, not a CRUD resource.',
    },
    {
      key: 'deviceClass',
      source: 'NwdDeviceClass',
      label: 'network.deviceClassLabel',
      type: 'select',
      required: true,
      span: 1,
    },
    { key: 'model', source: 'NwdModel', label: 'network.legacyModel', span: 1 },
    {
      key: 'osVersion',
      source: 'NwdOsVersion',
      label: 'network.osVersion',
      span: 1,
      placeholder: 'network.osVersionPlaceholder',
      help: 'network.osVersionHelp',
    },
    {
      key: 'lifecycle',
      source: 'NwdLifecycle',
      label: 'network.lifecycleLabel',
      type: 'select',
      required: true,
      span: 1,
    },
    {
      key: 'supportEndDate',
      source: 'NwdSupportEndDate',
      label: 'network.supportEndDate',
      type: 'date',
      span: 1,
      help: 'network.supportEndDateHelp',
    },
    {
      key: 'managementHost',
      source: 'NwdManagementHost',
      label: 'network.managementHost',
      tab: 'network',
      span: 1,
      help: 'network.managementHostHelp',
      // The management VPN path takes one of the tenant's own addresses (field below).
      hiddenWhen: ({ values }) => usesMgmtVpnAddress(platform, values),
    },
    {
      key: 'mgmtVpnAddress',
      source: 'NwdManagementHost',
      label: 'network.managementHost',
      type: 'search-select',
      tab: 'network',
      span: 1,
      help: 'network.mgmtVpnAddressHelp',
      placeholder: 'network.mgmtVpnAutomatic',
      hiddenWhen: ({ values }) => !usesMgmtVpnAddress(platform, values),
      translateOptions: true,
      quickCreate: false,
      quickCreateExemptReason:
        'Management VPN addresses are assigned by MNSCloud; they cannot be created here.',
    },
    {
      key: 'networkPath',
      source: 'NwdNetworkPath',
      label: 'network.pathLabel',
      type: 'select',
      required: true,
      tab: 'network',
      span: 1,
      helpWhen: ({ values }) => {
        if (!usesMgmtVpnAddress(platform, values)) return 'network.pathHelp';
        return mgmtVpnPrice()
          ? 'network.mgmtVpn.billingHelp'
          : 'network.mgmtVpn.billingHelpFallback';
      },
      helpParams: ({ values }): Record<string, string | number> => {
        if (!usesMgmtVpnAddress(platform, values)) return {};
        const price = mgmtVpnPrice();
        return price
          ? {
              price: new Intl.NumberFormat(undefined, {
                style: 'currency',
                currency: price.currency,
              }).format(price.amount),
            }
          : {};
      },
    },
    {
      key: 'connectorUuid',
      source: 'AccessConnectorAcnUUID',
      label: 'network.connector',
      type: 'search-select',
      tab: 'network',
      span: 1,
      help: 'network.connectorHelp',
      // Only tenant connectors: the platform twin never uses connectors.
      hiddenWhen: ({ values }) => platform || values['networkPath'] !== 'connector',
      requiredWhen: ({ values }) => !platform && values['networkPath'] === 'connector',
      remoteLookup: {
        endpoint: 'network/connectors',
        uuidField: 'AcnUUID',
        labelField: 'AcnName',
        selectedLabelField: 'AccessConnectorName',
      },
      quickCreate: false,
      quickCreateExemptReason:
        'The connector is installed on the tenant host; create it in Network > Connectors.',
    },
    {
      key: 'apiUrl',
      source: 'NwdApiUrl',
      label: 'network.apiUrl',
      tab: 'network',
      span: 1,
      help: 'network.apiUrlHelp',
    },
    {
      key: 'verifyTls',
      source: 'NwdVerifyTls',
      label: 'network.verifyTls',
      type: 'select',
      options: YES_NO_OPTIONS,
      tab: 'network',
      span: 1,
    },
    {
      key: 'hostKey',
      label: 'network.hostKey',
      tab: 'authentication',
      span: 1,
      fromRecord: (_value, row) => hostKeyText(row, translate),
      hiddenWhen: ({ editing }) => !editing,
      disabledWhen: () => true,
      help: 'network.hostKeyHelp',
    },
    {
      key: 'hostKeyPinnedAt',
      source: 'NwdHostKeyPinnedAt',
      label: 'network.hostKeyPinnedAt',
      type: 'datetime',
      tab: 'authentication',
      span: 1,
      hiddenWhen: ({ values }) => !values['hostKeyPinnedAt'],
      disabledWhen: () => true,
    },
    { key: 'monitoringAgentUUID', source: 'MonitoringAgentMagUUID', label: 'Agent', hidden: true },
    ...stateFields('Nwd'),
  ];
}

/** PUT replaces the text fields: the whole form is sent; credentials never are. */
export function devicePayload(
  values: ConfigurableCrudRecord,
  platform = false,
): ConfigurableCrudRecord {
  return {
    ...formTexts(values, [
      'siteUUID',
      'name',
      'deviceClass',
      'vendorType',
      'model',
      'osVersion',
      'apiUrl',
      'networkPath',
      'lifecycle',
      'supportEndDate',
      'monitoringAgentUUID',
    ]),
    // Only the connector path carries a connector: any other path clears it (API trigger rule).
    connectorUuid:
      formText(values['networkPath']) === 'connector' ? formText(values['connectorUuid']) : null,
    // On the management VPN path (tenant) the host is the chosen address; otherwise the free input.
    managementHost: formText(
      !platform && formText(values['networkPath']) === 'mgmt_vpn'
        ? values['mgmtVpnAddress']
        : values['managementHost'],
    ),
    verifyTls: formFlag(values['verifyTls'], 1),
    ...recordState(values),
  };
}

/**
 * Credentials of the device (stored in the vault, never shown): their own table component owns
 * the queued value flow (`device-credentials.ts`).
 */
function credentialCollection(base: string, canWrite: boolean): ConfigurableCrudRelatedCollection {
  const endpoint = (device: string) => `${base}/devices/${device}/credentials`;
  return {
    key: 'credentials',
    label: 'network.credentials',
    emptyLabel: 'network.noCredentials',
    endpoint,
    deleteEndpoint: (device, row) =>
      `${endpoint(device)}/${row['NwcUUID']}?revision=${encodeURIComponent(String(row['NwcRevision'] ?? ''))}`,
    uuidField: 'NwcUUID',
    initialValues: {},
    fields: [],
    columns: [],
    config: (device) => credentialCollectionConfig(endpoint(device), canWrite),
    component: () =>
      import('./device-credentials').then((module) => module.NetworkDeviceCredentialsCollection),
  };
}

function accessCollection(base: string): ConfigurableCrudRelatedCollection {
  return {
    key: 'access',
    label: 'network.accessMethods',
    emptyLabel: 'network.noAccessMethods',
    addLabel: 'network.newAccessMethodShort',
    addTooltip: 'network.newAccessMethod',
    createTitle: 'network.newAccessMethod',
    editTitle: 'network.editAccessMethod',
    dialogDescription: 'network.accessDialogDescription',
    savedMessage: 'network.accessSaved',
    deletedMessage: 'network.accessDeleted',
    endpoint: (device) => `${base}/devices/${device}/access`,
    updateEndpoint: (device) => `${base}/devices/${device}/access`,
    deleteEndpoint: (device, row) =>
      `${base}/devices/${device}/access/${row['NweUUID']}?revision=${encodeURIComponent(String(row['NweRevision'] ?? ''))}`,
    uuidField: 'NweUUID',
    initialValues: ACCESS_INITIAL_VALUES,
    fields: accessFields(),
    columns: ACCESS_COLUMNS,
    payload: accessPayload,
  };
}

/**
 * Access methods of a device managed in Hosting (its form does not open here): the same fields in
 * the collection dialog, with the methods of the device type.
 */
function accessDialogConfig(
  base: string,
  row: ConfigurableCrudRecord,
  methods: readonly ConfigurableCrudOption[],
  canWrite: boolean,
): ConfigurableCrudConfig {
  const device = String(row['NwdUUID'] ?? '');
  return defineCrud({
    endpoint: `${base}/devices/${device}/access`,
    uuidField: 'NweUUID',
    pageTitle: 'network.accessMethods',
    pageDescription: 'network.accessDialogDescription',
    createTitle: 'network.newAccessMethod',
    editTitle: 'network.editAccessMethod',
    createLabel: 'network.newAccessMethodShort',
    createTooltip: 'network.newAccessMethod',
    emptyLabel: 'network.noAccessMethods',
    savedMessage: 'network.accessSaved',
    deletedMessage: 'network.accessDeleted',
    bulkDelete: 'per-row',
    deletePayload: (access) => ({ revision: access['NweRevision'] }),
    canCreate: canWrite,
    canEdit: canWrite,
    canDelete: canWrite,
    initialValues: ACCESS_INITIAL_VALUES,
    fields: accessFields(methods),
    columns: ACCESS_COLUMNS,
    payload: (values) => accessPayload(values),
    fieldChange: (key, value, current) => accessFieldChange(key, value, current),
  });
}

/** Network devices (Rede › Inventário): what they are, where they live and how to reach them. */
export function deviceConfig(
  platform: boolean,
  can: (permission: string) => boolean,
  translate: Translate,
  typeOf: (code: unknown) => NetworkDeviceType | undefined,
  connections: ConnectionActions,
  hasMgmtAddresses: () => boolean,
  openSupportSession: (row: ConfigurableCrudRecord) => void,
  taxonomy: () => NetworkTaxonomy | undefined = () => undefined,
  mgmtVpnPrice: () => MgmtVpnPrice | null = () => null,
): ConfigurableCrudConfig {
  const base = networkBase(platform);
  const canWrite = can('tenant.network.devices.write');
  const canClearHostKey = can('tenant.network.devices.hostkey');
  const canConsole = can('tenant.network.devices.console');
  return defineCrud({
    endpoint: `${base}/devices`,
    uuidField: 'NwdUUID',
    pageTitle: platform ? 'network.platformDevices' : 'network.devices',
    pageDescription: platform ? 'network.platformDevicesDescription' : 'network.devicesDescription',
    ...crudTexts('Device'),
    bulkDelete: 'per-row',
    ...crudRights(can, 'devices', 'NwdRevision'),
    // Credential writes finish in the background and move the device revision (vault reference).
    editRevisionField: 'revision',
    canEditRow: (row) => !managedByHosting(row),
    canDeleteRow: (row) => !managedByHosting(row),
    tabLabels: { network: 'network.networkTab', authentication: 'network.accessTab' },
    listFilters: [
      {
        key: 'siteUUID',
        label: 'network.site',
        paramKey: 'siteUUID',
        type: 'search-select',
        span: 1,
        placeholder: 'Search',
        emptyLabel: 'network.noSites',
        remoteLookup: {
          endpoint: `${base}/sites`,
          uuidField: 'NwsUUID',
          labelField: 'NwsName',
        },
      },
      {
        key: 'deviceClass',
        label: 'network.deviceClassLabel',
        paramKey: 'deviceClass',
        type: 'select',
        span: 1,
        translateOptions: true,
      },
    ],
    initialValues: {
      status: 1,
      name: '',
      siteUUID: '',
      vendorType: 'mikrotik_routeros',
      deviceClass: 'router',
      model: '',
      osVersion: '',
      lifecycle: 'active',
      supportEndDate: '',
      managementHost: '',
      mgmtVpnAddress: '',
      networkPath: 'public',
      connectorUuid: '',
      apiUrl: '',
      verifyTls: 1,
      hostKey: '',
      hostKeyPinnedAt: '',
      monitoringAgentUUID: '',
      revision: null,
      notes: '',
    },
    fields: deviceFields(platform, translate, hasMgmtAddresses, taxonomy, mgmtVpnPrice),
    columns: [
      {
        id: 'name',
        label: 'Name',
        kind: 'identity',
        field: 'NwdName',
        uuidField: 'NwdUUID',
        detail: (row, t) => (managedByHosting(row) ? t('network.managedByHostingHint') : ''),
      },
      {
        id: 'site',
        label: 'network.site',
        field: 'SiteName',
        kind: 'related',
        uuidField: 'NetworkSiteNwsUUID',
      },
      ...(platform
        ? []
        : [{ id: 'customer', label: 'Customer', field: 'CustomerName', optional: true }]),
      enumColumn(
        { id: 'class', label: 'network.deviceClassLabel', field: 'NwdDeviceClass' },
        'network.deviceClass',
      ),
      {
        id: 'vendorType',
        label: 'network.vendorType',
        field: 'NwdVendorType',
        // The catalog label (MikroTik RouterOS), not the stored code; the code until it loads.
        value: (row: ConfigurableCrudRecord) =>
          typeOf(row['NwdVendorType'])?.label ?? String(row['NwdVendorType'] ?? ''),
      },
      {
        id: 'manufacturer',
        label: 'network.manufacturer',
        field: 'IveName',
        value: deviceVendorLabel,
      },
      { id: 'model', label: 'Model', field: 'NwdModel', value: deviceModelLabel, optional: true },
      { id: 'osVersion', label: 'network.osVersion', field: 'NwdOsVersion', optional: true },
      {
        id: 'detectedOs',
        label: 'network.detectedOs',
        field: 'DetectedOsName',
        sortable: false,
        optional: true,
        value: (row: ConfigurableCrudRecord) =>
          [row['DetectedOsName'], row['DetectedOsVersion']]
            .filter((part) => typeof part === 'string' && part.trim())
            .join(' ') || '—',
      },
      { id: 'managementHost', label: 'network.managementHost', field: 'NwdManagementHost' },
      enumColumn(
        { id: 'path', label: 'network.pathLabel', field: 'NwdNetworkPath', optional: true },
        'network.path',
      ),
      {
        id: 'connector',
        label: 'network.connector',
        field: 'AccessConnectorName',
        optional: true,
      },
      enumColumn(
        { id: 'lifecycle', label: 'network.lifecycleLabel', field: 'NwdLifecycle', optional: true },
        'network.lifecycle',
      ),
      { id: 'access', label: 'network.accessMethods', field: 'AccessCount', kind: 'number' },
      { id: 'credentials', label: 'network.credentials', field: 'CredentialCount', kind: 'number' },
      {
        id: 'hostKey',
        label: 'network.hostKey',
        field: 'NwdHostKeyFingerprint',
        optional: true,
        value: (row, t) => hostKeyText(row, t),
      },
      {
        id: 'remoteSupport',
        label: 'network.remoteSupport.column',
        field: 'NwdRemoteSupportEnabled',
        optional: true,
        value: (row, t) =>
          t(
            Number(row['NwdRemoteSupportEnabled'] ?? 0) === 1
              ? 'network.remoteSupport.on'
              : 'network.remoteSupport.off',
          ),
      },
      { id: 'status', label: 'Status', field: 'NwdStatus', kind: 'status' },
    ],
    payload: (values) => devicePayload(values, platform),
    relatedCollections: [
      accessCollection(base),
      credentialCollection(base, can('tenant.network.devices.credentials')),
    ],
    rowActions: [
      ...networkDeviceIspActions(platform, can),
      {
        key: 'remote-session',
        label: 'support.remote.launch',
        icon: 'support_agent',
        visible: () => canConsole && can('tenant.support.remote.sessions.write'),
        disabledReason: (row) => remoteSupportOff(platform, row),
      },
      {
        key: 'console',
        label: 'network.console.open',
        icon: 'terminal',
        tooltip: 'network.console.openTooltip',
        visible: () => canConsole,
        disabledReason: (row) => remoteSupportOff(platform, row),
      },
      {
        key: 'access-test',
        label: 'network.accessTest.run',
        icon: 'network_check',
        tooltip: 'network.accessTest.tooltip',
        visible: () => canConsole,
        disabledReason: (row) => remoteSupportOff(platform, row),
      },
      {
        key: 'remote-support-on',
        label: 'network.remoteSupport.enable',
        icon: 'support_agent',
        tooltip: 'network.remoteSupport.enableTooltip',
        visible: (row) =>
          !platform && canWrite && Number(row['NwdRemoteSupportEnabled'] ?? 0) !== 1,
        request: remoteSupportRequest(base, true),
      },
      {
        key: 'remote-support-off',
        label: 'network.remoteSupport.disable',
        icon: 'block',
        tooltip: 'network.remoteSupport.disableTooltip',
        visible: (row) =>
          !platform && canWrite && Number(row['NwdRemoteSupportEnabled'] ?? 0) === 1,
        request: remoteSupportRequest(base, false),
      },
      {
        key: 'connections',
        label: 'network.connection.history',
        icon: 'history',
        collection: (row) => connectionHistoryConfig(base, String(row['NwdUUID']), connections),
      },
      {
        key: 'support-sessions',
        label: 'support.remote.deviceSessions.title',
        icon: 'support_agent',
        visible: () => can('tenant.support.remote.sessions.read'),
        collection: (row) =>
          deviceSupportSessionsConfig(String(row['NwdUUID']), platform, openSupportSession),
      },
      {
        key: 'managed-access',
        label: 'network.accessMethods',
        icon: 'settings_ethernet',
        tooltip: 'network.managedAccessTooltip',
        visible: (row) => managedByHosting(row),
        collection: (row) =>
          accessDialogConfig(
            base,
            row,
            accessMethodsFor(typeOf(row['NwdVendorType']), row['NwdOsVersion']),
            canWrite,
          ),
      },
      {
        key: 'mgmt-vpn-state',
        label: 'network.mgmtVpn.state.action',
        icon: 'lan',
        tooltip: 'network.mgmtVpn.state.tooltip',
        visible: (row) => isMgmtVpnDevice(row),
      },
      {
        key: 'mgmt-vpn-enroll-script',
        label: 'network.mgmtVpn.enrollScript.action',
        icon: 'code',
        tooltip: 'network.mgmtVpn.enrollScript.tooltip',
        visible: (row) => canWrite && isMikrotikMgmtVpnDevice(row),
      },
      {
        key: 'mgmt-vpn-peer-key',
        label: 'network.mgmtVpn.enrollScript.peerKeyAction',
        icon: 'vpn_key',
        tooltip: 'network.mgmtVpn.enrollScript.peerKeyTooltip',
        visible: (row) => canWrite && canShowPeerKeyAction(row),
      },
      {
        key: 'clear-host-key',
        label: 'network.clearHostKey',
        icon: 'key_off',
        tooltip: 'network.clearHostKeyTooltip',
        visible: (row) => canClearHostKey && Boolean(formText(row['NwdHostKeyFingerprint'])),
        request: {
          method: 'delete',
          endpoint: (row) =>
            `${base}/devices/${String(row['NwdUUID'])}/host-key?revision=${encodeURIComponent(String(row['NwdRevision'] ?? ''))}`,
          successMessage: 'network.hostKeyCleared',
          confirm: {
            title: 'network.clearHostKey',
            message: 'network.clearHostKeyMessage',
            confirmLabel: 'network.clearHostKey',
          },
        },
      },
    ],
  });
}

@Component({
  selector: 'app-network-devices',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class NetworkDevicesPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly router = inject(Router);
  private readonly base: string;
  /** Device type catalog of the API (codes, versions and access methods per type). */
  private readonly typeCatalog = resource({
    params: () => this.base,
    loader: async ({ params }) => {
      const response = await this.api.get<{ data?: NetworkDeviceTypeCatalog }>(
        `${params}/device-types`,
      );
      return response?.data?.items ?? [];
    },
    defaultValue: [] as NetworkDeviceType[],
  });
  private readonly platform: boolean;
  private readonly billing = inject(BillingService);
  private readonly mgmtVpnPrice = resource({
    params: () =>
      !this.platform && formText(this.formValues()['networkPath']) === 'mgmt_vpn' ? {} : undefined,
    loader: async () => {
      try {
        const rows = await this.billing.listCatalog();
        return mgmtVpnPriceFromCatalog(rows);
      } catch {
        // Price discovery must not prevent a tenant from editing a device.
        return null;
      }
    },
    defaultValue: null as MgmtVpnPrice | null,
  });
  /** Own management VPN addresses of the tenant, loaded while the management VPN path is chosen. */
  private readonly mgmtAddresses = resource({
    params: () =>
      !this.platform && formText(this.formValues()['networkPath']) === 'mgmt_vpn'
        ? { editing: String(this.editingRecord()?.['NwdUUID'] ?? '') }
        : undefined,
    loader: async () => {
      const response = await this.api.get<{ data?: { items?: MgmtVpnAddress[] } }>(
        'network/mgmt-vpn/addresses',
      );
      return response?.data?.items ?? [];
    },
    defaultValue: [] as MgmtVpnAddress[],
  });
  /** Unbound addresses plus the one already bound to the device being edited. */
  readonly mgmtAddressOptions = computed<ConfigurableCrudOption[]>(() => {
    const addresses = this.mgmtAddresses.hasValue() ? this.mgmtAddresses.value() : [];
    const device = String(this.editingRecord()?.['NwdUUID'] ?? '');
    return mgmtVpnAddressOptions(addresses, device);
  });
  private readonly typeOptions = computed<ConfigurableCrudOption[]>(() =>
    this.types().map((type) => ({
      value: type.code,
      label: type.label,
      description: type.versions.length
        ? `${type.automation} · ${type.versions.map((version) => `v${version}`).join(', ')}`
        : type.automation,
      searchText: `${type.label} ${type.code} ${type.automation}`,
    })),
  );

  constructor() {
    const platform = injectPlatformScope();
    const router = inject(Router);
    const transloco = inject(TranslocoService);
    const can = injectNetworkPermission(platform);
    const auth = inject(AuthService);
    // Row actions are built before the catalog exists: they read it through this page.
    let page: NetworkDevicesPage | undefined;
    const typeOf = (code: unknown) => page?.typeOf(code);
    const connections: ConnectionActions = {
      currentUserUUID: () => auth.user()?.uuid ?? '',
      canConsole: can('tenant.network.devices.console'),
      canReadRecordings: can('tenant.network.recordings.read'),
      showConnection: async (row) => page?.viewer((deps) => showConnection(deps, row)),
      showRecording: async (row) => page?.viewer((deps) => showRecording(deps, row)),
    };
    super(
      deviceConfig(
        platform,
        can,
        (key) => transloco.translate(key),
        typeOf,
        connections,
        () => (page?.mgmtAddressOptions().length ?? 0) > 0,
        (row) => {
          const link = remoteConsoleLink(row['SrsUUID'], platform);
          void router.navigate([link.path], { queryParams: link.query });
        },
        () => page?.taxonomyService.taxonomy(platform),
        () => page?.mgmtVpnPriceValue() ?? null,
      ),
    );
    this.base = networkBase(platform);
    this.platform = platform;
    this.can = can;
    page = this;
    void this.taxonomyService.ensure(platform);
  }

  readonly taxonomyService = inject(NetworkTaxonomyService);

  private mgmtVpnPriceValue(): MgmtVpnPrice | null {
    return this.mgmtVpnPrice.hasValue() ? this.mgmtVpnPrice.value() : null;
  }

  /** Catalog code of the selected system vendor (tenant union list or platform catalog list). */
  private selectedVendorCode(): string {
    const values = this.formValues();
    const lookups = this.remoteLookups.hasValue() ? this.remoteLookups.value() : {};
    const sources = [
      { field: 'equipmentVendor', uuid: 'EquipmentSelection', code: 'EquipmentVendorCode' },
      { field: 'catalogVendorUUID', uuid: 'IcvUUID', code: 'IcvCode' },
    ];
    for (const source of sources) {
      const selected = String(values[source.field] ?? '');
      if (!selected) continue;
      const row = (lookups[source.field]?.items ?? []).find(
        (item: ConfigurableCrudRecord) => String(item[source.uuid] ?? '') === selected,
      );
      const code = row?.[source.code] ?? row?.['IcvCode'];
      if (code) return String(code);
    }
    return '';
  }

  protected override augmentPayload(payload: ConfigurableCrudRecord): ConfigurableCrudRecord {
    return {
      ...super.augmentPayload(payload),
      ...deviceCatalogPayload(payload, this.platform, this.editingRecord()),
    };
  }

  private readonly can: (permission: string) => boolean;

  private viewerDeps() {
    return {
      api: this.api,
      dialog: this.dialog,
      base: this.base,
      canReadRecordings: this.can('tenant.network.recordings.read'),
    };
  }

  /** Runs a connection viewer with the API error shown as a toast. */
  async viewer(
    run: (deps: ReturnType<NetworkDevicesPage['viewerDeps']>) => Promise<void>,
  ): Promise<void> {
    try {
      await run(this.viewerDeps());
    } catch (error) {
      this.snack.error(this.t(accessGatewayErrorMessage(error)));
    }
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key === 'remote-session') {
      if (
        !this.can('tenant.support.remote.sessions.write') ||
        !this.can('tenant.network.devices.console') ||
        remoteSupportOff(this.platform, row)
      )
        return;
      const link = remoteLaunchLink(this.platform, 'device', row);
      await this.router.navigate([link.path], { queryParams: link.query });
      return;
    }
    if (action.key === 'console') return this.openConsole(row);
    if (action.key === 'access-test') return this.testAccess(row);
    if (action.key === 'mgmt-vpn-state') return this.openMgmtVpnState(row);
    if (action.key === 'mgmt-vpn-enroll-script') return this.openEnrollScript(row);
    if (action.key === 'mgmt-vpn-peer-key')
      return this.openFormOnlyDialog(peerKeyFormConfig(this.base, row), MgmtVpnEnrollFormDialog);
    return super.handleRowAction(action, row);
  }

  protected override errorMessage(error: unknown): string {
    return mgmtVpnErrorMessage(error) ?? deviceErrorMessage(error) ?? super.errorMessage(error);
  }

  private async openMgmtVpnState(row: ConfigurableCrudRecord): Promise<void> {
    const uuid = String(row['NwdUUID'] ?? '');
    const deviceName = String(row['NwdName'] ?? '');
    try {
      const response = await this.api.get<{ data?: MgmtVpnDeviceStateResponse }>(
        `${this.base}/devices/${encodeURIComponent(uuid)}/mgmt-vpn/state`,
      );
      if (!response?.data) return;
      openDataViewerDialog(
        this.dialog,
        mgmtVpnStateDialogData(deviceName, response.data, () => void this.openMgmtVpnState(row)),
      );
    } catch (error) {
      this.snack.error(this.t(mgmtVpnErrorMessage(error) ?? 'network.mgmtVpn.state.loadFailed'));
    }
  }

  private async openEnrollScript(row: ConfigurableCrudRecord): Promise<void> {
    const deviceName = String(row['NwdName'] ?? '');
    const showScript = (response: MgmtVpnEnrollScriptResponse) => {
      const showConnect = () => {
        openInstallCommandDialog(
          this.dialog,
          enrollScriptDialogData(deviceName, response, showRemoval),
          this.destroyRef,
        );
      };
      const showRemoval = () => {
        openInstallCommandDialog(
          this.dialog,
          removalScriptDialogData(deviceName, response, showConnect),
          this.destroyRef,
        );
      };
      showConnect();
    };
    await this.openFormOnlyDialog(
      enrollScriptFormConfig(this.base, row, (response) => {
        const data = (response as { data?: MgmtVpnEnrollScriptResponse } | null)?.data;
        if (data?.parts?.length) showScript(data);
      }),
      MgmtVpnEnrollFormDialog,
    );
  }

  /**
   * Host key trust: a device without a pinned key is pinned on this first connection with the key
   * the gateway sees (only with tenant.network.devices.hostkey; the API decides and blocks
   * otherwise). A changed key always blocks until it is cleared here.
   */
  private async openConsole(row: ConfigurableCrudRecord): Promise<void> {
    const name = String(row['NwdName'] ?? '');
    if (!formText(row['NwdHostKeyFingerprint'])) {
      if (!this.can('tenant.network.devices.hostkey')) {
        this.snack.error(this.t('network.console.hostKeyPinNotAllowed'));
        return;
      }
      const trusted = await this.confirmAction(
        'network.console.trustTitle',
        'network.console.trustMessage',
        'network.console.trustConfirm',
      );
      if (!trusted) return;
    }
    const { openNetworkDeviceConsole } = await import('./device-console');
    await openNetworkDeviceConsole(this.dialog, {
      base: this.base,
      deviceUUID: String(row['NwdUUID'] ?? ''),
      deviceName: name,
    });
    // A first connection pins the host key: show it in the list.
    this.refreshList();
  }

  private async testAccess(row: ConfigurableCrudRecord): Promise<void> {
    const deps = this.viewerDeps();
    const deviceUUID = String(row['NwdUUID'] ?? '');
    const block = await accessTestCredentialBlock(deps, deviceUUID);
    if (block) {
      this.snack.error(this.t(block.key, block.params));
      return;
    }
    this.snack.info(this.t('network.accessTest.started'));
    try {
      const result = await runAccessTest(deps, deviceUUID);
      if (!result) {
        this.snack.error(this.t('network.console.openFailed'));
        return;
      }
      await showAccessTestResult(deps, result, (key) => this.t(key));
    } catch (error) {
      this.snack.error(this.t(accessGatewayErrorMessage(error)));
    }
    this.refreshList();
  }

  override fieldLoading(field: ConfigurableCrudField): boolean {
    if (field.key === 'mgmtVpnAddress') return this.mgmtAddresses.isLoading();
    if (['deviceClass', 'lifecycle', 'networkPath'].includes(field.key))
      return this.taxonomyService.loading(this.platform);
    return field.key === 'vendorType' ? this.typeCatalog.isLoading() : super.fieldLoading(field);
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    const taxonomy = this.taxonomyService.taxonomy(this.platform);
    if (key === 'vendorType')
      return orderAdaptersByVendor(this.typeOptions(), taxonomy, this.selectedVendorCode());
    if (key === 'deviceClass') return deviceClassOptions(taxonomy);
    if (key === 'lifecycle') return lifecycleOptions(taxonomy);
    if (key === 'networkPath') return networkPathOptions(taxonomy);
    if (key === 'mgmtVpnAddress') return this.mgmtAddressOptions();
    // Access methods of the device being edited (its type and major OS version).
    if (key === 'method') {
      const values = this.formValues();
      return accessMethodsFor(
        this.typeOf(values['vendorType']),
        values['osVersion'],
        accessMethodOptions(taxonomy),
      );
    }
    return [];
  }

  protected override relatedCollectionFieldChange(
    _collection: ConfigurableCrudRelatedCollection,
    key: string,
    value: unknown,
    current: ConfigurableCrudRecord,
  ): ConfigurableCrudRecord {
    return accessFieldChange(key, value, current);
  }

  private types(): NetworkDeviceType[] {
    return this.typeCatalog.hasValue() ? this.typeCatalog.value() : [];
  }

  private typeOf(code: unknown): NetworkDeviceType | undefined {
    return this.types().find((type) => type.code === String(code ?? ''));
  }
}
