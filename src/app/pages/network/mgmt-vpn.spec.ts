import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SnackbarService } from '../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../shared/crud/configurable-crud/configurable-crud-testing';
import { remoteLookupParameters } from '../../shared/crud/configurable-crud/remote-lookup-parameters';
import {
  InstallCommandDialogComponent,
  type InstallCommandDialogData,
} from '../../shared/install-command-dialog/install-command-dialog';
import {
  DataViewerDialogComponent,
  type DataViewerDialogData,
} from '../../shared/data-viewer-dialog/data-viewer-dialog';
import { mgmtVpnErrorMessage } from '../../core/mgmt-vpn-error';
import {
  canShowPeerKeyAction,
  enrollScriptDialogData,
  enrollScriptFormConfig,
  inferRouterOsMajor,
  isMgmtVpnDevice,
  isMikrotikMgmtVpnDevice,
  MgmtVpnEnrollFormDialog,
  peerKeyFormConfig,
  removalScriptDialogData,
} from './devices/device-mgmt-vpn-enroll';
import {
  MgmtVpnDeviceStateResponse,
  formatRelativeHandshake,
  formatTunnelBytesPair,
  mgmtVpnStateDialogData,
  sshStateLabel,
  tunnelStateChipClass,
} from './mgmt-vpn/mgmt-vpn-state';
import {
  deviceConfig,
  devicePayload,
  mgmtVpnAddressOptions,
  NetworkDevicesPage,
  selectableMgmtVpnAddresses,
  usesMgmtVpnAddress,
} from './devices/devices';
import {
  isBackupAddress,
  isGatewaySource,
  mgmtVpnAddressConfig,
  mgmtVpnAddressPayload,
} from './mgmt-vpn/mgmt-vpn-addresses';
import {
  gatewayKeyState,
  mgmtVpnHubConfig,
  mgmtVpnHubPayload,
  MGMT_VPN_RECONCILE_MODE_OPTIONS,
} from './mgmt-vpn/mgmt-vpn-hubs';

describe('Management VPN hubs', () => {
  const form = {
    name: ' HUB1 ',
    priority: 2,
    endpoint: 'vpn.example.net:51820',
    publicKey: '',
    mgmtNet: '10.200.0.0/16',
    gatewayNet: '10.200.255.0/24',
    deviceNet: '10.200.1.0/24',
    deviceTcpPorts: [22, 443],
    excludedNets: ['10.200.1.1/32', '10.200.1.128/25'],
    gatewayUuid: '',
    status: 'disabled',
    deviceUuid: 'D1',
    apiAddress: '10.200.0.10',
    apiTlsSha256: 'a'.repeat(64),
    reconcileMode: 'report',
    supportNet: '10.200.250.0/24',
    sstpEndpoint: 'vpn.example.net:443',
    sstpCaCertificate: '-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----',
    notes: '',
    revision: '3',
  };

  it('sends text fields trimmed, empty ones as null and the revision only on update', () => {
    const create = mgmtVpnHubPayload(form, false);
    expect(create).toEqual({
      name: 'HUB1',
      priority: 2,
      endpoint: 'vpn.example.net:51820',
      publicKey: null,
      mgmtNet: '10.200.0.0/16',
      gatewayNet: '10.200.255.0/24',
      deviceNet: '10.200.1.0/24',
      deviceTcpPorts: [22, 443],
      excludedNets: ['10.200.1.1/32', '10.200.1.128/25'],
      gatewayUuid: null,
      deviceUuid: 'D1',
      apiAddress: '10.200.0.10',
      apiTlsSha256: 'a'.repeat(64),
      reconcileMode: 'report',
      supportNet: '10.200.250.0/24',
      sstpEndpoint: 'vpn.example.net:443',
      sstpCaCertificate: '-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----',
      status: 'disabled',
      notes: null,
    });
    expect(mgmtVpnHubPayload(form, true)['revision']).toBe('3');
  });

  it('exposes the pool and CIDR exclusions and allows clearing both on update', () => {
    expect(mgmtVpnHubConfig.fields.find((field) => field.key === 'deviceNet')?.source).toBe(
      'NvhDeviceNet',
    );
    const exclusions = mgmtVpnHubConfig.fields.find((field) => field.key === 'excludedNets');
    expect(exclusions?.source).toBe('ExcludedNets');
    expect(exclusions?.type).toBe('list');
    expect(exclusions?.listItem).toBe('ip-cidr');
    const cleared = mgmtVpnHubPayload({ ...form, deviceNet: '', excludedNets: [] }, true);
    expect(cleared['deviceNet']).toBeNull();
    expect(cleared['excludedNets']).toEqual([]);
  });

  it('loads and sends integer hub ports and restores defaults when cleared', () => {
    expect(mgmtVpnHubConfig.fields.find((f) => f.key === 'deviceTcpPorts')?.source).toBe(
      'NvhDeviceTcpPorts',
    );
    expect(
      mgmtVpnHubPayload({ ...form, deviceTcpPorts: ['22', '443'] }, true)['deviceTcpPorts'],
    ).toEqual([22, 443]);
    expect(mgmtVpnHubPayload({ ...form, deviceTcpPorts: [] }, true)['deviceTcpPorts']).toBeNull();
  });

  it('reads the gateway key state from the row', () => {
    expect(gatewayKeyState({})).toBe('none');
    expect(gatewayKeyState({ AccessGatewayAgwUUID: 'A' })).toBe('pending');
    expect(
      gatewayKeyState({ AccessGatewayAgwUUID: 'A', GatewayKeyReportedAt: '2026-11-13 10:00:00' }),
    ).toBe('reported');
  });

  it('configures the concentrator fields and synchronization history tab', () => {
    expect(MGMT_VPN_RECONCILE_MODE_OPTIONS.map((option) => option.value)).toEqual([
      'off',
      'report',
      'apply',
    ]);
    expect(mgmtVpnHubConfig.tabLabels?.network).toBe('network.mgmtVpn.concentratorTab');
    expect(
      mgmtVpnHubConfig.fields.filter((field) => field.tab === 'network').map((field) => field.key),
    ).toEqual([
      'deviceUuid',
      'apiAddress',
      'apiTlsSha256',
      'reconcileMode',
      'supportNet',
      'sstpEndpoint',
      'sstpCaCertificate',
    ]);
    expect(mgmtVpnHubConfig.relatedCollections?.[0].endpoint('H')).toBe(
      'system/network/mgmt-vpn/hubs/H/reconcile',
    );
    expect(mgmtVpnHubConfig.relatedCollections?.[0].config?.('H').readOnly).toBeTrue();
  });

  it('exposes the priority field (default 1) and priority column on hubs', () => {
    const field = mgmtVpnHubConfig.fields.find((f) => f.key === 'priority')!;
    const col = mgmtVpnHubConfig.columns.find((c) => c.id === 'priority')!;
    expect(field.source).toBe('Priority');
    expect(field.type).toBe('select');
    expect(field.options?.length).toBe(9);
    expect(field.required).toBeTrue();
    expect(field.fromRecord?.(undefined, { NvhPriority: 3 })).toBe('3');
    expect(field.fromRecord?.(2, { NvhPriority: 3 })).toBe('2');
    expect(mgmtVpnHubPayload({ ...form, priority: '' }, false)['priority']).toBe(1);
    expect(col.field).toBe('Priority');
    expect(col.value?.({ Priority: 2 }, (k) => k, {})).toBe('2');
    expect(col.value?.({}, (k) => k, {})).toBe('1');
  });
});

describe('Management VPN addresses', () => {
  it('creates with the assignment and updates device, notes and peer fields', () => {
    const form = {
      hubUuid: 'H',
      ownerUuid: '',
      address: '10.200.1.10',
      deviceUuid: '',
      notes: 'x',
      revision: '2',
    };
    expect(mgmtVpnAddressPayload(form, false)).toEqual({
      hubUuid: 'H',
      ownerUuid: null,
      address: '10.200.1.10',
      peerProtocol: null,
      peerPublicKey: null,
      peerName: null,
      viaUuid: null,
      mgmtPorts: [],
      deviceUuid: null,
      notes: 'x',
    });
    expect(mgmtVpnAddressPayload(form, true)).toEqual({
      peerProtocol: null,
      peerPublicKey: null,
      peerName: null,
      viaUuid: null,
      mgmtPorts: [],
      deviceUuid: null,
      notes: 'x',
      revision: '2',
    });
  });

  it('allows automatic allocation by omitting an empty address', () => {
    expect(
      mgmtVpnAddressConfig.fields.find((field) => field.key === 'address')?.required,
    ).toBeFalsy();
    for (const address of [undefined, '', '   ']) {
      expect(mgmtVpnAddressPayload({ hubUuid: 'H', address }, false)['address']).toBeUndefined();
    }
  });

  it('maps allocation errors by their stable API code', () => {
    for (const [code, key] of [
      ['NETWORK_MGMT_VPN_POOL_NOT_CONFIGURED', 'poolNotConfigured'],
      ['NETWORK_MGMT_VPN_NETWORK_EXHAUSTED', 'networkExhausted'],
      ['NETWORK_MGMT_VPN_ADDRESS_EXCLUDED', 'addressExcluded'],
      ['NETWORK_MGMT_VPN_PEER_INVALID', 'peerInvalid'],
      ['NETWORK_MGMT_VPN_PEER_IN_USE', 'peerInUse'],
      ['NETWORK_MGMT_VPN_ADDRESS_IN_USE', 'addressInUse'],
      ['NETWORK_MGMT_VPN_RECONCILE_NOT_CONFIGURED', 'reconcileNotConfigured'],
      ['NETWORK_MGMT_VPN_RECONCILE_INVALID', 'reconcileInvalid'],
      ['NETWORK_MGMT_VPN_ADDRESS_NOT_FOUND', 'addressNotFound'],
      ['NETWORK_MGMT_VPN_ENROLLMENT_NOT_CONFIGURED', 'enrollmentNotConfigured'],
      ['NETWORK_MGMT_VPN_SCRIPT_UNSUPPORTED', 'scriptUnsupported'],
      ['NETWORK_MGMT_VPN_NOT_CONFIGURED', 'notConfigured'],
      ['NETWORK_MGMT_VPN_POOL_EXHAUSTED', 'poolExhausted'],
    ]) {
      expect(mgmtVpnErrorMessage({ error: { code } })).toBe(`network.mgmtVpn.error.${key}`);
    }
    expect(mgmtVpnErrorMessage({ error: { code: 'OTHER' } })).toBeNull();
  });

  it('shows and requires only the selected protocol fields', () => {
    for (const protocol of ['', 'wireguard', 'sstp', 'proxied']) {
      const context = { editing: true, values: { peerProtocol: protocol } };
      for (const [key, expected] of [
        ['peerPublicKey', 'wireguard'],
        ['peerName', 'sstp'],
        ['viaUuid', 'proxied'],
      ]) {
        const field = mgmtVpnAddressConfig.fields.find((f) => f.key === key)!;
        expect(field.hiddenWhen?.(context)).toBe(protocol !== expected);
        expect(field.requiredWhen?.(context)).toBe(protocol === expected);
      }
    }
  });

  it('sends each protocol and clears incompatible fields on create and update', () => {
    for (const editing of [false, true]) {
      for (const protocol of ['', 'wireguard', 'sstp', 'proxied']) {
        const payload = mgmtVpnAddressPayload(
          {
            peerProtocol: protocol,
            peerPublicKey: ' key ',
            peerName: ' secret ',
            viaUuid: 'V',
            mgmtPorts: ['22', 443],
          },
          editing,
        );
        expect(payload['peerProtocol']).toBe(protocol || null);
        expect(payload['peerPublicKey']).toBe(protocol === 'wireguard' ? 'key' : null);
        expect(payload['peerName']).toBe(protocol === 'sstp' ? 'secret' : null);
        expect(payload['viaUuid']).toBe(protocol === 'proxied' ? 'V' : null);
        expect(payload['mgmtPorts']).toEqual([22, 443]);
      }
    }
  });

  it('scopes the access lookup to hub and owner and offers only direct device peers', () => {
    const lookup = mgmtVpnAddressConfig.fields.find((f) => f.key === 'viaUuid')!.remoteLookup!;
    expect(lookup.selectedLabelField).toBe('ViaAddress');
    expect(
      remoteLookupParameters(
        lookup.parameters,
        { hubUuid: 'H', ownerUuid: '' },
        lookup.parameterValue,
      ),
    ).toEqual({ ready: true, query: 'hub=H&owner=platform' });
    expect(
      remoteLookupParameters(
        lookup.parameters,
        { hubUuid: 'H', ownerUuid: 'O' },
        lookup.parameterValue,
      ).query,
    ).toBe('hub=H&owner=O');
    expect(
      remoteLookupParameters(
        lookup.parameters,
        { hubUuid: '', ownerUuid: '' },
        lookup.parameterValue,
      ).ready,
    ).toBeFalse();
    for (const protocol of [null, 'proxied', 'sstp', 'wireguard']) {
      expect(lookup.accept?.({ NvaKind: 'device', NvaPeerProtocol: protocol })).toBe(
        protocol === 'sstp' || protocol === 'wireguard',
      );
      expect(lookup.accept?.({ NvaKind: 'gateway_source', NvaPeerProtocol: protocol })).toBeFalse();
    }
    expect(mgmtVpnAddressConfig.columns.find((c) => c.id === 'peerProtocol')?.field).toBe(
      'NvaPeerProtocol',
    );
  });

  it('treats gateway source rows as read-only', () => {
    expect(isGatewaySource({ NvaKind: 'gateway_source' })).toBeTrue();
    expect(isGatewaySource({ NvaKind: 'device' })).toBeFalse();
  });

  it('exposes tunnel state, relative handshake, SSH and optional detail columns on addresses', () => {
    const tunnelCol = mgmtVpnAddressConfig.columns.find((c) => c.id === 'tunnelState')!;
    const handshakeCol = mgmtVpnAddressConfig.columns.find((c) => c.id === 'lastHandshake')!;
    const sshCol = mgmtVpnAddressConfig.columns.find((c) => c.id === 'sshState')!;

    expect(tunnelCol.kind).toBe('status');
    expect(tunnelCol.field).toBe('TunnelState');
    expect(tunnelCol.visibleWhen?.({ NvaKind: 'device' })).toBeTrue();
    expect(tunnelCol.visibleWhen?.({ NvaKind: 'gateway_source' })).toBeFalse();
    expect(tunnelStateChipClass('up')).toBe('chip-success');
    expect(tunnelStateChipClass('down')).toBe('chip-failed');
    expect(tunnelStateChipClass('unknown')).toBe('chip-skipped');

    expect(handshakeCol.field).toBe('LastHandshakeAt');
    expect(sshCol.field).toBe('SshState');

    const t = (key: string, params?: Record<string, unknown>) =>
      params?.['count'] !== undefined ? `${key}:${params['count']}` : key;
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(formatRelativeHandshake('2026-12-13T11:58:00Z', t, now)).toBe(
      'network.mgmtVpn.relative.minutesAgo:2',
    );
    expect(formatRelativeHandshake(null, t, now)).toBe('—');
    expect(formatRelativeHandshake('2026-12-13 11:57:00.000000', t, now)).toBe(
      'network.mgmtVpn.relative.minutesAgo:3',
    );
    expect(sshStateLabel('ok', t)).toBe('network.mgmtVpn.sshState.ok');
    expect(sshStateLabel('failed', t)).toBe('network.mgmtVpn.sshState.failed');
    expect(sshStateLabel('unknown', t)).toBe('—');
    expect(formatTunnelBytesPair(2048, 512)).toBe('↓ 2.0 KB · ↑ 512 B');
    expect(formatTunnelBytesPair(null, null)).toBe('—');

    for (const id of ['bytes', 'peerEndpoint', 'connectedAt', 'downSince']) {
      expect(mgmtVpnAddressConfig.columns.find((c) => c.id === id)?.optional).toBeTrue();
    }
  });

  it('shows the hub column and marks backup addresses', () => {
    const hubCol = mgmtVpnAddressConfig.columns.find((c) => c.id === 'hub')!;
    const addressCol = mgmtVpnAddressConfig.columns.find((c) => c.id === 'address')!;
    expect(hubCol.field).toBe('HubName');
    expect(isBackupAddress({ IsBackup: 1 })).toBeTrue();
    expect(isBackupAddress({ IsBackup: true })).toBeTrue();
    expect(isBackupAddress({ IsBackup: 0 })).toBeFalse();
    expect(addressCol.detail?.({ NvaKind: 'device', IsBackup: 1 }, (k) => k)).toBe(
      'network.mgmtVpnAddresses.backup',
    );
    expect(addressCol.detail?.({ NvaKind: 'device', IsBackup: 0 }, (k) => k)).toBe('');
    expect(addressCol.detail?.({ NvaKind: 'gateway_source', IsBackup: 1 }, (k) => k)).toBe(
      'network.mgmtVpn.kind.gateway_source',
    );
  });
});

describe('Device form on the management VPN path', () => {
  const addresses = [
    { NvaUUID: '1', NvaAddress: '10.200.1.1', NetworkDeviceNwdUUID: null },
    { NvaUUID: '2', NvaAddress: '10.200.1.2', NetworkDeviceNwdUUID: 'D1' },
    { NvaUUID: '3', NvaAddress: '10.200.1.3', NetworkDeviceNwdUUID: 'D2' },
  ];

  it('offers unbound addresses plus the one bound to the edited device', () => {
    expect(selectableMgmtVpnAddresses(addresses, '').map((a) => a.NvaAddress)).toEqual([
      '10.200.1.1',
    ]);
    expect(selectableMgmtVpnAddresses(addresses, 'D1').map((a) => a.NvaAddress)).toEqual([
      '10.200.1.1',
      '10.200.1.2',
    ]);
  });

  it('always offers automatic allocation first, even without assigned addresses', () => {
    expect(mgmtVpnAddressOptions([], '').map((option) => option.value)).toEqual(['']);
    expect(mgmtVpnAddressOptions(addresses, 'D1').map((option) => option.value)).toEqual([
      '',
      '10.200.1.1',
      '10.200.1.2',
    ]);
    const cfg = deviceConfig(
      false,
      () => true,
      (key) => key,
      () => undefined,
      {
        currentUserUUID: () => 'U1',
        canConsole: false,
        canReadRecordings: false,
        showConnection: async () => {},
        showRecording: async () => {},
      },
      () => false,
      () => undefined,
    );
    const field = cfg.fields.find((candidate) => candidate.key === 'mgmtVpnAddress')!;
    expect(field.required).toBeFalsy();
    expect(field.requiredWhen).toBeUndefined();
    expect(field.placeholder).toBe('network.mgmtVpnAutomatic');
  });

  it('uses the address select only for tenant devices on that path', () => {
    expect(usesMgmtVpnAddress(false, { networkPath: 'mgmt_vpn' })).toBeTrue();
    expect(usesMgmtVpnAddress(false, { networkPath: 'public' })).toBeFalse();
    expect(usesMgmtVpnAddress(true, { networkPath: 'mgmt_vpn' })).toBeFalse();
  });

  it('sends the chosen address as management host and the free host elsewhere', () => {
    const values = { managementHost: 'router.example.net', mgmtVpnAddress: '10.200.1.1' };
    expect(devicePayload({ ...values, networkPath: 'mgmt_vpn' })['managementHost']).toBe(
      '10.200.1.1',
    );
    expect(devicePayload({ ...values, networkPath: 'public' })['managementHost']).toBe(
      'router.example.net',
    );
    expect(devicePayload({ ...values, networkPath: 'mgmt_vpn' }, true)['managementHost']).toBe(
      'router.example.net',
    );
    expect(
      devicePayload({
        managementHost: 'router.example.net',
        mgmtVpnAddress: '',
        networkPath: 'mgmt_vpn',
      })['managementHost'],
    ).toBeNull();
  });
});

describe('Device management VPN enrollment script actions', () => {
  const mikrotikV7 = {
    NwdUUID: 'DEV-1',
    NwdName: 'RTR-1',
    NwdNetworkPath: 'mgmt_vpn',
    NwdVendorType: 'mikrotik_routeros',
    NwdOsVersion: '7.16.2',
  };
  const mikrotikV6 = {
    ...mikrotikV7,
    NwdOsVersion: '6.49.10',
  };
  const mikrotikUnknown = {
    ...mikrotikV7,
    NwdOsVersion: '',
  };
  const mikrotikUnreadable = {
    ...mikrotikV7,
    NwdOsVersion: 'RouterOS',
  };
  const publicMikrotik = {
    ...mikrotikV7,
    NwdNetworkPath: 'public',
  };
  const huaweiMgmtVpn = {
    ...mikrotikV7,
    NwdVendorType: 'huawei_vrp',
  };

  it('shows enrollment actions for MikroTik mgmt_vpn devices and shows peer-key for 7.x or unknown/unreadable OS versions while hiding for 6.x', () => {
    expect(isMikrotikMgmtVpnDevice(mikrotikV7)).toBeTrue();
    expect(isMikrotikMgmtVpnDevice(mikrotikV6)).toBeTrue();
    expect(isMikrotikMgmtVpnDevice(publicMikrotik)).toBeFalse();
    expect(isMikrotikMgmtVpnDevice(huaweiMgmtVpn)).toBeFalse();

    expect(inferRouterOsMajor('7.16.2')).toBe(7);
    expect(inferRouterOsMajor('v6.49.10')).toBe(6);
    expect(inferRouterOsMajor('')).toBeNull();
    expect(inferRouterOsMajor('RouterOS')).toBeNull();

    // Show 'Submit public key' for 7.x or empty/unreadable version; hide only for 6.x (SSTP).
    expect(canShowPeerKeyAction(mikrotikV7)).toBeTrue();
    expect(canShowPeerKeyAction(mikrotikUnknown)).toBeTrue();
    expect(canShowPeerKeyAction(mikrotikUnreadable)).toBeTrue();
    expect(canShowPeerKeyAction(mikrotikV6)).toBeFalse();
    expect(canShowPeerKeyAction(publicMikrotik)).toBeFalse();
    expect(canShowPeerKeyAction(huaweiMgmtVpn)).toBeFalse();

    const cfg = deviceConfig(
      false,
      () => true,
      (k) => k,
      () => undefined,
      {
        currentUserUUID: () => 'U1',
        canConsole: true,
        canReadRecordings: true,
        showConnection: async () => {},
        showRecording: async () => {},
      },
      () => true,
      () => undefined,
    );
    const enrollAction = cfg.rowActions!.find((a) => a.key === 'mgmt-vpn-enroll-script')!;
    const peerKeyAction = cfg.rowActions!.find((a) => a.key === 'mgmt-vpn-peer-key')!;
    expect(enrollAction.visible?.(mikrotikV7)).toBeTrue();
    expect(enrollAction.visible?.(publicMikrotik)).toBeFalse();
    expect(enrollAction.visible?.(huaweiMgmtVpn)).toBeFalse();
    expect(peerKeyAction.visible?.(mikrotikV7)).toBeTrue();
    expect(peerKeyAction.visible?.(mikrotikV6)).toBeFalse();
  });

  it('pre-fills RouterOS version and builds multi-part connection and removal dialogs', () => {
    const onSaved = jasmine.createSpy('onSaved');
    const v6Form = enrollScriptFormConfig('network', mikrotikV6, onSaved);
    expect(v6Form.initialValues['routerOs']).toBe('6');
    expect(v6Form.endpoint).toBe('network/devices/DEV-1/mgmt-vpn/enroll-script');
    expect(v6Form.payload?.({ routerOs: '6' }, false)).toEqual({ routerOs: 6 });

    const onShowRemoval = jasmine.createSpy('onShowRemoval');
    const dialog = enrollScriptDialogData(
      'RTR-1',
      {
        protocol: 'sstp',
        routerOs: 6,
        parts: [
          { key: 'check', title: '1. Verificação', script: '{ :put "ok" }' },
          { key: 'tunnel', title: '2. Túnel SSTP', script: '{ /interface sstp-client add }' },
        ],
        removal: [
          { key: 'removal', title: 'Remoção', script: '{ /interface sstp-client remove }' },
        ],
        needsPublicKey: false,
      },
      onShowRemoval,
    );
    expect(dialog.warning).toBe('network.mgmtVpn.enrollScript.sstpWarning');
    expect(dialog.parts).toEqual([
      { title: '1. Verificação', command: '{ :put "ok" }' },
      { title: '2. Túnel SSTP', command: '{ /interface sstp-client add }' },
    ]);
    expect(dialog.secondaryAction?.label).toBe('network.mgmtVpn.enrollScript.removalButton');
    dialog.secondaryAction?.onClick();
    expect(onShowRemoval).toHaveBeenCalledTimes(1);

    const onBack = jasmine.createSpy('onBack');
    const removal = removalScriptDialogData(
      'RTR-1',
      {
        protocol: 'sstp',
        routerOs: 6,
        parts: [],
        removal: [
          { key: 'removal', title: 'Remoção', script: '{ /interface sstp-client remove }' },
        ],
      },
      onBack,
    );
    expect(removal.parts).toEqual([
      { title: 'Remoção', command: '{ /interface sstp-client remove }' },
    ]);
    removal.secondaryAction?.onClick();
    expect(onBack).toHaveBeenCalledTimes(1);

    const warned = enrollScriptDialogData('RTR-1', {
      protocol: 'sstp',
      routerOs: 6,
      parts: [{ key: 'check', title: '1. Verificação', script: '{ :put "ok" }' }],
      warnings: ['backup_sstp_not_configured', 'backup_unavailable', 'backup_enrollment_failed'],
    });
    expect(warned.warning).toBe('network.mgmtVpn.enrollScript.sstpWarning');
    expect(warned.warnings).toEqual([
      'network.mgmtVpn.enrollScript.backupSstpNotConfiguredWarning',
      'network.mgmtVpn.enrollScript.backupUnavailableWarning',
      'network.mgmtVpn.enrollScript.backupEnrollmentFailedWarning',
    ]);
  });

  it('builds the WireGuard peer-key PUT form payload', () => {
    const form = peerKeyFormConfig('network', mikrotikV7);
    expect(form.createMethod).toBe('put');
    expect(form.endpoint).toBe('network/devices/DEV-1/mgmt-vpn/peer-key');
    expect(form.payload?.({ publicKey: '  ABC=  ' }, false)).toEqual({ publicKey: 'ABC=' });
  });
});

describe('NetworkDevicesPage management VPN enrollment actions', () => {
  const mikrotikV7 = {
    NwdUUID: 'DEV-1',
    NwdName: 'RTR-1',
    NwdNetworkPath: 'mgmt_vpn',
    NwdVendorType: 'mikrotik_routeros',
    NwdOsVersion: '7.16.2',
  };

  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: NetworkDevicesPage, api, snackbar: snack }),
    ).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  it('opens the parts dialog from response.data and switches between removal and connection scripts', async () => {
    const fixture = TestBed.createComponent(NetworkDevicesPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const dialogOpenSpy = spyOn(dialog, 'open').and.callFake(
      () =>
        ({
          afterClosed: () => of(undefined),
          keydownEvents: () => of(),
          updateSize: () => {},
          updatePosition: () => {},
          close: () => {},
        }) as unknown as MatDialogRef<unknown>,
    );

    const openFormSpy = spyOn(
      page as unknown as {
        openFormOnlyDialog: (
          config: { onSaved?: (res: unknown) => void },
          cmp: unknown,
        ) => Promise<void>;
      },
      'openFormOnlyDialog',
    ).and.callFake(async (config) => {
      config.onSaved?.({
        data: {
          protocol: 'wireguard',
          routerOs: 7,
          parts: [
            { key: 'check', title: '1. Verificação', script: '{ :put "ok" }' },
            { key: 'tunnel', title: '2. WireGuard', script: '{ /interface wireguard add }' },
          ],
          removal: [
            { key: 'removal', title: 'Remoção', script: '{ /interface wireguard remove }' },
          ],
          needsPublicKey: true,
        },
      });
    });

    await page.handleRowAction(
      { key: 'mgmt-vpn-enroll-script', label: 'Generate', icon: 'terminal' },
      mikrotikV7,
    );

    expect(openFormSpy).toHaveBeenCalledTimes(1);
    expect(openFormSpy.calls.mostRecent().args[1]).toBe(MgmtVpnEnrollFormDialog);

    expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(InstallCommandDialogComponent);
    const connectData = (
      dialogOpenSpy.calls.mostRecent().args[1] as { data: InstallCommandDialogData }
    ).data;
    expect(connectData.parts).toEqual([
      { title: '1. Verificação', command: '{ :put "ok" }' },
      { title: '2. WireGuard', command: '{ /interface wireguard add }' },
    ]);
    expect(connectData.warning).toBe('network.mgmtVpn.enrollScript.wireguardWarning');
    expect(connectData.secondaryAction?.label).toBe('network.mgmtVpn.enrollScript.removalButton');

    connectData.secondaryAction!.onClick();
    expect(dialogOpenSpy).toHaveBeenCalledTimes(2);
    const removalData = (
      dialogOpenSpy.calls.mostRecent().args[1] as { data: InstallCommandDialogData }
    ).data;
    expect(removalData.parts).toEqual([
      { title: 'Remoção', command: '{ /interface wireguard remove }' },
    ]);
    expect(removalData.secondaryAction?.label).toBe('network.mgmtVpn.enrollScript.backToConnect');

    removalData.secondaryAction!.onClick();
    expect(dialogOpenSpy).toHaveBeenCalledTimes(3);
    const backData = (
      dialogOpenSpy.calls.mostRecent().args[1] as { data: InstallCommandDialogData }
    ).data;
    expect(backData.parts?.length).toBe(2);
  });

  it('dispatches the WireGuard peer-key form dialog', async () => {
    const fixture = TestBed.createComponent(NetworkDevicesPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;

    const openFormSpy = spyOn(
      page as unknown as {
        openFormOnlyDialog: (
          config: { endpoint: string; createMethod?: string },
          cmp: unknown,
        ) => Promise<void>;
      },
      'openFormOnlyDialog',
    ).and.resolveTo();

    await page.handleRowAction(
      { key: 'mgmt-vpn-peer-key', label: 'Submit key', icon: 'key' },
      mikrotikV7,
    );

    expect(openFormSpy).toHaveBeenCalledTimes(1);
    const [config, component] = openFormSpy.calls.mostRecent().args;
    expect(config.endpoint).toBe('network/devices/DEV-1/mgmt-vpn/peer-key');
    expect(config.createMethod).toBe('put');
    expect(component).toBe(MgmtVpnEnrollFormDialog);
  });

  it('shows the management VPN state action only for mgmt_vpn devices and opens a refreshable read-only dialog', async () => {
    const huaweiMgmtVpn = { ...mikrotikV7, NwdVendorType: 'huawei_vrp' };
    const publicDevice = { ...mikrotikV7, NwdNetworkPath: 'public' };
    expect(isMgmtVpnDevice(mikrotikV7)).toBeTrue();
    expect(isMgmtVpnDevice(huaweiMgmtVpn)).toBeTrue();
    expect(isMgmtVpnDevice(publicDevice)).toBeFalse();

    const cfg = deviceConfig(
      false,
      () => false,
      (k) => k,
      () => undefined,
      {
        currentUserUUID: () => 'U1',
        canConsole: false,
        canReadRecordings: false,
        showConnection: async () => {},
        showRecording: async () => {},
      },
      () => false,
      () => undefined,
    );
    const stateAction = cfg.rowActions!.find((a) => a.key === 'mgmt-vpn-state')!;
    expect(stateAction.visible?.(mikrotikV7)).toBeTrue();
    expect(stateAction.visible?.(huaweiMgmtVpn)).toBeTrue();
    expect(stateAction.visible?.(publicDevice)).toBeFalse();

    const statePayload = {
      addressUUID: 'ADDR-1',
      address: '10.200.1.10',
      hubName: 'HUB-1',
      peerProtocol: 'wireguard',
      tunnelState: 'down',
      lastHandshakeAt: '2026-12-13T11:45:00Z',
      rxBytes: 1024,
      txBytes: 2048,
      endpoint: '203.0.113.5:51820',
      sshState: 'failed',
      sshCheckedAt: '2026-12-13T11:46:00Z',
      sshError: 'timeout',
      connectedAt: '2026-12-10T09:00:00Z',
      downSince: '2026-12-13T11:48:00Z',
      alertOpen: true,
      observedAt: '2026-12-13T12:00:00Z',
    };
    api.get.and.callFake((async (url: string) => {
      if (url === 'network/devices/DEV-1/mgmt-vpn/state') {
        return { data: statePayload };
      }
      return { data: { items: [], total: 0 } };
    }) as ApiService['get']);

    const fixture = TestBed.createComponent(NetworkDevicesPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const dialogOpenSpy = spyOn(dialog, 'open').and.callFake(
      () =>
        ({
          afterClosed: () => of(undefined),
          keydownEvents: () => of(),
          updateSize: () => {},
          updatePosition: () => {},
          close: () => {},
        }) as unknown as MatDialogRef<unknown>,
    );

    await page.handleRowAction({ key: 'mgmt-vpn-state', label: 'State', icon: 'lan' }, mikrotikV7);

    expect(api.get).toHaveBeenCalledWith('network/devices/DEV-1/mgmt-vpn/state');
    expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(DataViewerDialogComponent);
    const viewerData = (dialogOpenSpy.calls.mostRecent().args[1] as { data: DataViewerDialogData })
      .data;
    expect(viewerData.headline).toBe('10.200.1.10');
    expect(viewerData.status).toEqual({
      value: 'network.mgmtVpn.tunnelState.down',
      tone: 'danger',
    });
    expect(viewerData.badges).toEqual([
      { value: 'network.mgmtVpn.state.alertOpen', tone: 'danger' },
    ]);
    expect(viewerData.action?.label).toBe('network.mgmtVpn.state.refresh');

    await viewerData.action!.run();
    expect(dialogOpenSpy).toHaveBeenCalledTimes(2);
  });

  it('lists primary and backup addresses with per-address state in the device state dialog', () => {
    const data = mgmtVpnStateDialogData('RTR-1', {
      addressUUID: 'ADDR-1',
      address: '10.200.1.10',
      hubName: 'HUB-1',
      peerProtocol: 'wireguard',
      tunnelState: 'down',
      lastHandshakeAt: '2026-12-13 11:45:00',
      rxBytes: 1024,
      txBytes: 2048,
      endpoint: '203.0.113.5:51820',
      sshState: 'failed',
      sshCheckedAt: '2026-12-13 11:46:00',
      sshError: 'timeout',
      connectedAt: '2026-12-10 09:00:00',
      downSince: '2026-12-13 11:48:00',
      alertOpen: true,
      observedAt: '2026-12-13 12:00:00',
      backups: [
        {
          addressUUID: 'ADDR-2',
          address: '10.201.1.10',
          hubName: 'HUB-2',
          peerProtocol: 'wireguard',
          tunnelState: 'up',
          lastHandshakeAt: '2026-12-13 11:59:30',
          sshState: 'ok',
          connectedAt: '2026-12-10 09:05:00',
          downSince: null,
        },
      ],
    });
    const addressesSection = data.sections?.find(
      (s) => s.title === 'network.mgmtVpn.state.addressesSection',
    );
    expect(addressesSection?.table?.rows).toEqual([
      {
        role: 'network.mgmtVpnAddresses.primary',
        address: '10.200.1.10',
        hubName: 'HUB-1',
        peerProtocol: 'network.mgmtVpn.peerProtocol.wireguard',
        tunnelState: 'network.mgmtVpn.tunnelState.down',
        lastHandshakeAt: '2026-12-13T11:45:00.000Z',
        sshState: 'network.mgmtVpn.sshState.failed',
        connectedAt: '2026-12-10T09:00:00.000Z',
        downSince: '2026-12-13T11:48:00.000Z',
      },
      {
        role: 'network.mgmtVpnAddresses.backup',
        address: '10.201.1.10',
        hubName: 'HUB-2',
        peerProtocol: 'network.mgmtVpn.peerProtocol.wireguard',
        tunnelState: 'network.mgmtVpn.tunnelState.up',
        lastHandshakeAt: '2026-12-13T11:59:30.000Z',
        sshState: 'network.mgmtVpn.sshState.ok',
        connectedAt: '2026-12-10T09:05:00.000Z',
        downSince: null,
      },
    ]);
  });

  it('shows the address table with only the primary row when there are no backups', () => {
    const data = mgmtVpnStateDialogData('RTR-1', {
      address: '10.200.1.10',
      tunnelState: 'up',
      sshState: 'ok',
    } as MgmtVpnDeviceStateResponse);
    const section = data.sections?.find(
      (s) => s.title === 'network.mgmtVpn.state.addressesSection',
    );
    expect(section?.table?.rows.length).toBe(1);
  });
});
