import { Component } from '@angular/core';
import { CONFIGURABLE_CRUD_IMPORTS, ConfigurableCrudPageBase, ConfigurableCrudRecord } from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../../shared/crud/configurable-crud/define-crud';

export const WEBHOST_SERVICE_DOMAINS_CONFIG = defineCrud({
  endpoint: 'hosting/webhost/service-domains',
  uuidField: 'HsdUUID',
  pageTitle: 'webhost.serviceDomains.title',
  pageDescription: 'webhost.serviceDomains.description',
  createTitle: 'webhost.serviceDomains.new',
  editTitle: 'webhost.serviceDomains.edit',
  dialogDescription: 'webhost.serviceDomains.help',
  emptyLabel: 'webhost.serviceDomains.empty',
  deleteTitle: 'webhost.serviceDomains.delete',
  deleteMessage: 'webhost.serviceDomains.deleteMessage',
  deleteSelectedTitle: 'webhost.serviceDomains.deleteSelected',
  deleteSelectedMessage: 'webhost.serviceDomains.deleteSelectedMessage',
  savedMessage: 'webhost.serviceDomains.saved',
  deletedMessage: 'webhost.serviceDomains.deleted',
  deleteFailedMessage: 'webhost.serviceDomains.deleteFailed',
  initialValues: { domain: '', zoneUUID: '', isDefault: 0, status: 'active', revision: 0 },
  columns: [
    { id: 'domain', label: 'webhost.serviceDomains.domain', field: 'HsdDomain', kind: 'identity' },
    { id: 'zone', label: 'webhost.serviceDomains.zone', field: 'ZoneName' },
    { id: 'default', label: 'webhost.serviceDomains.default', field: 'HsdIsDefault', kind: 'status' },
    { id: 'status', label: 'webhost.serviceDomains.status', field: 'HsdStatus', kind: 'status' },
  ],
  fields: [
    { key: 'domain', source: 'HsdDomain', payloadKey: 'domain', label: 'webhost.serviceDomains.domain', help: 'webhost.serviceDomains.domainHelp', required: true, span: 1 },
    {
      key: 'zoneUUID', source: 'HostingDnsDomainHddUUID', payloadKey: 'zoneUUID', label: 'webhost.serviceDomains.zone', help: 'webhost.serviceDomains.zoneHelp', type: 'search-select', required: true, span: 1,
      remoteLookup: { endpoint: 'hosting/dns/domains?status=1', uuidField: 'HddUUID', labelField: 'HddName', selectedLabelField: 'DomainName' },
      quickCreate: false, quickCreateExemptReason: 'DNS zones are managed in Hosting › DNS › Domains.',
    },
    { key: 'isDefault', source: 'HsdIsDefault', payloadKey: 'isDefault', label: 'webhost.serviceDomains.default', type: 'select', options: [{ value: 1, label: 'webhost.serviceDomains.yes' }, { value: 0, label: 'webhost.serviceDomains.no' }], span: 1 },
    { key: 'status', source: 'HsdStatus', payloadKey: 'status', label: 'webhost.serviceDomains.status', type: 'select', options: [{ value: 'active', label: 'webhost.serviceDomains.active' }, { value: 'disabled', label: 'webhost.serviceDomains.disabled' }], span: 1 },
    { key: 'revision', source: 'HsdRevision', payloadKey: 'revision', label: 'webhost.serviceDomains.revision', hidden: true },
  ],
  payload: (values, editing) => ({
    domain: String(values['domain'] ?? '').trim().toLowerCase(),
    zoneUUID: values['zoneUUID'],
    isDefault: Number(values['isDefault']) === 1,
    status: values['status'] ?? 'active',
    ...(editing ? { revision: values['revision'] } : {}),
  }),
});

@Component({
  selector: 'app-hosting-webhost-service-domains',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class HostingWebhostServiceDomainsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(WEBHOST_SERVICE_DOMAINS_CONFIG);
  }
}
