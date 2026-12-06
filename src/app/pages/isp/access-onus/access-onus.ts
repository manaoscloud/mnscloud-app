import { Component, inject } from '@angular/core';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { AuthService } from '../../../services/auth.service';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudConfig,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

const deviceLookup = {
  endpoint: 'network/devices?status=1',
  uuidField: 'NwdUUID',
  labelField: 'NwdName',
};

/** Dialog that authorizes one discovered ONU as an access service of a subscription. */
function authorizeForm(row: ConfigurableCrudRecord): ConfigurableCrudConfig {
  return defineCrud({
    endpoint: 'isp/access-services',
    uuidField: 'NxsUUID',
    pageTitle: 'Authorize ONU',
    pageDescription: 'isp.authorizeOnuDescription',
    createTitle: 'Authorize ONU',
    dialogDescription: 'isp.authorizeOnuDescription',
    savedMessage: 'isp.authorizeOnuSaved',
    statusFilter: false,
    canEdit: false,
    canDelete: false,
    columns: [],
    initialValues: {
      serial: row['NodSerial'] ?? '',
      pon: row['NdiName'] ?? '',
      subscriptionUUID: '',
      profileUUID: '',
      onuId: '',
    },
    fields: [
      { key: 'serial', label: 'Serial', disabledWhen: () => true, span: 1 },
      { key: 'pon', label: 'PON', disabledWhen: () => true, span: 1 },
      {
        key: 'subscriptionUUID',
        label: 'Subscription',
        type: 'search-select',
        required: true,
        remoteLookup: {
          endpoint: 'isp/subscriptions',
          uuidField: 'IsbUUID',
          labelField: 'IsbID',
          descriptionField: 'CustomerName',
        },
        quickCreate: false,
        quickCreateExemptReason: 'Subscriptions are created in ISP › Subscriptions.',
        span: 1,
      },
      {
        key: 'profileUUID',
        label: 'Access profile',
        type: 'search-select',
        required: true,
        remoteLookup: {
          endpoint: 'isp/access-profiles?status=1',
          uuidField: 'NapUUID',
          labelField: 'NapName',
        },
        quickCreate: false,
        quickCreateExemptReason: 'Access profiles are managed in ISP › Access profiles.',
        span: 1,
      },
      {
        key: 'onuId',
        label: 'ONU ID',
        type: 'number',
        help: 'isp.authorizeOnuIdHelp',
        span: 1,
      },
    ],
    payload: (values) => ({
      subscriptionUUID: values['subscriptionUUID'],
      deviceUUID: row['NetworkDeviceNwdUUID'],
      interfaceUUID: row['NetworkDeviceInterfaceNdiUUID'],
      serial: row['NodSerial'],
      profileUUID: values['profileUUID'],
      onuId: values['onuId'] === '' || values['onuId'] == null ? null : Number(values['onuId']),
    }),
  });
}

function onusConfig(canProvision: () => boolean) {
  return defineCrud({
    endpoint: 'isp/access-discoveries',
    uuidField: 'NodUUID',
    serverSidePagination: true,
    serverSideSorting: true,
    pageTitle: 'Unconfigured ONUs',
    pageDescription:
      'ONUs found on your OLTs that are not linked to a subscription yet. Authorize each one to a subscription and an access profile.',
    createTitle: 'Authorize ONU',
    editTitle: 'Authorize ONU',
    statusFilter: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    // crud-bulk-delete-exempt: ONUs are authorized to a subscription; they are never deleted.
    bulkDelete: false,
    listFilters: [
      {
        key: 'device',
        label: 'Device',
        paramKey: 'device',
        type: 'search-select',
        span: 1,
        remoteLookup: deviceLookup,
      },
    ],
    initialValues: {},
    columns: [
      { id: 'serial', label: 'Serial', field: 'NodSerial', uuidField: 'NodUUID', kind: 'identity' },
      { id: 'type', label: 'Reported model', field: 'NodReportedType', translateValue: false },
      { id: 'pon', label: 'PON', field: 'NdiName', translateValue: false },
      { id: 'first', label: 'First seen', field: 'NodFirstSeenAt', kind: 'datetime' },
      { id: 'last', label: 'Last seen', field: 'NodLastSeenAt', kind: 'datetime' },
    ],
    fields: [],
    rowActions: [
      {
        key: 'authorize',
        label: 'Authorize',
        icon: 'verified',
        inline: true,
        visible: () => canProvision(),
        form: authorizeForm,
      },
    ],
  });
}

@Component({
  selector: 'app-isp-access-onus',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class IspAccessOnusPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    const auth = inject(AuthService);
    super(
      onusConfig(() =>
        hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.isp.access.provision'),
      ),
    );
  }
}
