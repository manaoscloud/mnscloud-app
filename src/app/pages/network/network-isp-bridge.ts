import type {
  ConfigurableCrudConfig,
  ConfigurableCrudField,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../shared/crud/configurable-crud/define-crud';
import { quickCreateFor } from '../../shared/crud/configurable-crud/quick-create';
import { validListItem } from '../../shared/forms/list-field-value';

type Can = (permission: string) => boolean;
const text = (value: unknown) => String(value ?? '').trim();
const alive = (value: unknown) => value === 0 || value === 1 || value === '0' || value === '1';

/** Never resolve a hostname or turn a URL, CIDR or scoped address into an ISP IP. */
export function ispManagementIp(value: unknown): string {
  const host = text(value);
  return !host.includes('/') && validListItem(host, 'ip-cidr') ? host : '';
}

function actionForm(
  row: ConfigurableCrudRecord,
  resource: 'sites' | 'devices',
  fields: readonly ConfigurableCrudField[],
  initialValues: ConfigurableCrudRecord,
  payload: (values: ConfigurableCrudRecord) => ConfigurableCrudRecord,
): ConfigurableCrudConfig {
  const prefix = resource === 'sites' ? 'Nws' : 'Nwd';
  // Capture the displayed precondition when opening; never refresh it for a stale retry.
  const revision = row[`${prefix}Revision`];
  const description =
    resource === 'sites' ? 'network.ispLink.siteDescription' : 'network.ispLink.deviceDescription';
  return defineCrud({
    endpoint: `network/${resource}/${encodeURIComponent(text(row[`${prefix}UUID`]))}/isp-link`,
    uuidField: `${prefix}UUID`,
    pageTitle: 'network.ispLink.action',
    pageDescription: description,
    createTitle: 'network.ispLink.action',
    dialogDescription: description,
    savedMessage: 'network.ispLink.saved',
    statusFilter: false,
    canEdit: false,
    canDelete: false,
    columns: [],
    fields: [
      {
        key: 'ispAccountUUID',
        label: 'ispAccount.context',
        help: 'ispAccount.contextHelp',
        type: 'search-select',
        required: true,
        remoteLookup: {
          endpoint: 'isp/accounts?status=1',
          uuidField: 'IanUUID',
          labelField: 'IanName',
        },
        quickCreate: false,
        quickCreateExemptReason: 'ISP accounts are administered in ISP resale accounts.',
      },
      ...fields,
    ],
    initialValues: { ...initialValues, ispAccountUUID: '' },
    requestApiForSave: (values, api) => api.withIspAccount(String(values['ispAccountUUID'])),
    payload: (values) => ({ ...payload(values), revision }),
  });
}

/** Tenant-only registration: the platform Network permission helper grants all platform actions. */
export function networkSiteIspActions(platform: boolean, can: Can): ConfigurableCrudRowAction[] {
  if (platform) return [];
  return [
    {
      key: 'isp-link',
      label: 'network.ispLink.action',
      icon: 'link',
      visible: (row) =>
        can('tenant.isp.accounts.read') &&
        can('tenant.network.sites.write') &&
        can('tenant.isp.pops.write') &&
        row['NwsKind'] === 'pop' &&
        alive(row['NwsStatus']),
      form: (row) =>
        actionForm(
          row,
          'sites',
          [
            { key: 'city', label: 'City', required: true, help: 'network.ispLink.cityHelp' },
            { key: 'state', label: 'State', required: true, help: 'network.ispLink.stateHelp' },
          ],
          { city: text(row['NwsCity']), state: '' },
          (values) => ({
            city: text(values['city']),
            state: text(values['state']),
          }),
        ),
    },
  ];
}

export function networkDeviceIspActions(platform: boolean, can: Can): ConfigurableCrudRowAction[] {
  if (platform) return [];
  return [
    {
      key: 'isp-link',
      label: 'network.ispLink.action',
      icon: 'link',
      visible: (row) =>
        can('tenant.isp.accounts.read') &&
        can('tenant.network.devices.write') &&
        Number(row['ManagedByHosting'] ?? 0) !== 1 &&
        alive(row['NwdStatus']) &&
        ((row['NwdDeviceClass'] === 'router' && can('tenant.isp.nas.write')) ||
          (row['NwdDeviceClass'] === 'olt' && can('tenant.isp.olts.write'))),
      disabledReason: (row) => (text(row['IspPopIppUUID']) ? '' : 'network.ispLink.popRequired'),
      form: (row) => {
        const router = row['NwdDeviceClass'] === 'router';
        const type = router ? 'NAS' : 'OLT';
        const fields: ConfigurableCrudField[] = [
          { key: 'ip', label: 'IP', required: true, help: 'network.ispLink.ipHelp' },
          {
            key: 'vendorUUID',
            label: 'Vendor',
            type: 'search-select',
            required: true,
            remoteLookup: {
              endpoint: 'network/vendors?status=1',
              uuidField: 'VendorUUID',
              labelField: 'VendorName',
            },
            quickCreate: quickCreateFor('IspVendorIveUUID'),
          },
          {
            key: 'vendorModelUUID',
            label: 'Model',
            type: 'search-select',
            required: true,
            remoteLookup: {
              endpoint: `network/vendor-models?type=${type}&status=1`,
              uuidField: 'VendorModelUUID',
              labelField: 'VendorModelName',
              parameters: { vendorUUID: 'vendorUUID' },
            },
            quickCreate: quickCreateFor('IspVendorModelIvmUUID', {
              initialValues: ({ values }) => ({ vendorUUID: values['vendorUUID'], type }),
              enabled: ({ values }) => Boolean(values['vendorUUID']),
            }),
          },
        ];
        if (router)
          fields.push({
            key: 'authenticationNasUUID',
            label: 'isp.authenticationNas',
            help: 'network.ispLink.authenticationHelp',
            type: 'search-select',
            remoteLookup: {
              endpoint: 'authentication/network-devices',
              uuidField: 'AanUUID',
              labelField: 'AanName',
            },
            quickCreate: false,
            quickCreateExemptReason:
              'This integration links an existing RADIUS NAS only; provisioning accounts or credentials belongs to Authentication.',
          });
        return actionForm(
          row,
          'devices',
          fields,
          {
            ip: ispManagementIp(row['NwdManagementHost']),
            vendorUUID: '',
            vendorModelUUID: '',
            ...(router ? { authenticationNasUUID: '' } : {}),
          },
          (values) => ({
            ip: text(values['ip']),
            vendorUUID: values['vendorUUID'],
            vendorModelUUID: values['vendorModelUUID'],
            ...(router && text(values['authenticationNasUUID'])
              ? { authenticationNasUUID: text(values['authenticationNasUUID']) }
              : {}),
          }),
        );
      },
    },
  ];
}
