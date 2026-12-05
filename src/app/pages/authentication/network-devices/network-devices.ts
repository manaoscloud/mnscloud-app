import { authenticationPayload } from '../authentication-input';
import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const NAS_DEVICE_READ_PERMISSION = 'tenant.network.devices.read';
export const NAS_DEFAULT_DICTIONARY = 'mikrotik';
const NAS_DICTIONARIES = ['mikrotik', 'huawei', 'juniper', 'accel-ppp'];

/**
 * Dictionary to fill after a Network equipment is picked: only on create and only while the
 * field still holds the form default; never on edit and never an unknown dictionary.
 */
export function suggestedDictionaryToApply(
  suggestion: unknown,
  editing: boolean,
  current: unknown,
): string | null {
  const dictionary = typeof suggestion === 'string' ? suggestion.trim().toLowerCase() : '';
  if (editing || !NAS_DICTIONARIES.includes(dictionary)) return null;
  return String(current ?? '') === NAS_DEFAULT_DICTIONARY ? dictionary : null;
}

function networkDevicesConfig(canReadDevices: () => boolean) {
  return defineCrud({
    endpoint: 'authentication/network-devices',
    uuidField: 'AanUUID',
    pageTitle: 'authentication.network-devices',
    pageDescription: 'authentication.networkDevicesDescription',
    serverSidePagination: true,
    bulkDelete: 'per-row',
    deletePayload: (row) => ({ revision: Number(row['AanRevision']) }),
    initialValues: {
      name: '',
      notes: '',
      status: 1,
      revision: 1,
      AuthenticationAccountAacUUID: '',
      address: '',
      secret: '',
      radiusDictionary: NAS_DEFAULT_DICTIONARY,
      networkDeviceUUID: '',
      coaPort: 3799,
    },
    payload: (values, editing) => authenticationPayload(values, editing),
    fields: [
      { key: 'status', source: 'AanStatus', label: 'Status', type: 'status', span: 1 },
      { key: 'revision', source: 'AanRevision', label: 'Revision', type: 'number', hidden: true },
      {
        key: 'AuthenticationAccountAacUUID',
        source: 'AuthenticationAccountAacUUID',
        label: 'authentication.accounts',
        span: 1,
        required: true,
        type: 'search-select',
        remoteLookup: {
          endpoint: 'authentication/accounts',
          uuidField: 'AacUUID',
          labelField: 'AacName',
        },
        disabledWhen: ({ editing }) => editing,
        help: 'authentication.scopeHelp',
      },
      { key: 'name', source: 'AanName', label: 'Name', required: true, span: 1 },
      {
        key: 'networkDeviceUUID',
        source: 'NetworkDeviceUUID',
        label: 'authentication.networkDevice',
        tab: 'authentication',
        span: 1,
        type: 'search-select',
        hiddenWhen: () => !canReadDevices(),
        remoteLookup: {
          endpoint: 'network/devices?status=1',
          uuidField: 'NwdUUID',
          labelField: 'NwdName',
          selectedLabelField: 'NetworkDeviceName',
        },
        quickCreate: false,
        quickCreateExemptReason:
          'A Network device needs a site, class and access path; it is registered in Rede › Inventário.',
        help: 'authentication.networkDeviceHelp',
      },
      {
        key: 'address',
        source: 'AanAddress',
        label: 'authentication.address',
        tab: 'authentication',
        span: 1,
        required: true,
        type: 'text',
      },
      {
        key: 'secret',
        source: 'AanSecretEncrypted',
        label: 'authentication.secret',
        tab: 'authentication',
        span: 1,
        required: false,
        type: 'password',
        requiredWhen: ({ editing }) => !editing,
        help: 'authentication.credentialHelp',
        autocomplete: 'new-password',
        generatedPasswordLength: 32,
      },
      {
        key: 'radiusDictionary',
        source: 'AanRadiusDictionary',
        label: 'Dicionário RADIUS',
        tab: 'authentication',
        span: 1,
        type: 'select',
        options: [
          { value: 'mikrotik', label: 'MikroTik' },
          { value: 'huawei', label: 'Huawei' },
          { value: 'juniper', label: 'Juniper' },
          { value: 'accel-ppp', label: 'Accel-PPP' },
        ],
      },
      {
        key: 'coaPort',
        source: 'AanCoaPort',
        label: 'Porta CoA (RFC 5176)',
        tab: 'authentication',
        span: 1,
        type: 'number',
      },
      {
        key: 'notes',
        source: 'AanNotes',
        label: 'Notes',
        type: 'textarea',
        tab: 'notes',
        span: 4,
        rows: 4,
      },
    ],
    columns: [
      { id: 'name', field: 'AanName', label: 'Name', kind: 'identity' },
      { id: 'address', field: 'AanAddress', label: 'authentication.address', kind: 'text' },
      {
        id: 'account',
        field: 'AccountName',
        label: 'authentication.accounts',
        kind: 'related',
        uuidField: 'AuthenticationAccountAacUUID',
      },
      {
        id: 'networkDevice',
        field: 'NetworkDeviceName',
        label: 'authentication.networkDeviceColumn',
        kind: 'related',
        uuidField: 'NetworkDeviceUUID',
        hiddenWhen: () => !canReadDevices(),
      },
      { id: 'status', field: 'AanStatus', label: 'Status', kind: 'status' },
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
export class AuthenticationNasPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private suggestionToken = 0;

  constructor() {
    const auth = inject(AuthService);
    super(
      networkDevicesConfig(() =>
        hasEffectivePermission(auth.user()?.permissions ?? [], NAS_DEVICE_READ_PERMISSION),
      ),
    );
  }

  protected override onFieldValueChanged(key: string, value: unknown): void {
    if (key !== 'networkDeviceUUID') return;
    const token = ++this.suggestionToken;
    const uuid = String(value ?? '').trim();
    if (!uuid || this.editingRecord()) return;
    void this.suggestDictionary(uuid, token);
  }

  private async suggestDictionary(uuid: string, token: number): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { dictionary?: string | null } }>(
        `authentication/network-devices/radius-suggestion?networkDeviceUUID=${encodeURIComponent(uuid)}`,
        { silent: true },
      );
      if (token !== this.suggestionToken || this.editingRecord()) return;
      const next = suggestedDictionaryToApply(
        response?.data?.dictionary,
        false,
        this.formValues()['radiusDictionary'],
      );
      if (next) this.setFieldValue('radiusDictionary', next);
    } catch {
      // The suggestion is optional; the operator keeps the default dictionary.
    }
  }
}
