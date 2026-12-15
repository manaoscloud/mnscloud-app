import { ConfigurableCrudRecord } from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { portalGrantCrud } from '../../../../shared/crud/configurable-crud/portal-grant-crud';

// Dialog opened from the rows of customer PABX accounts (Customer Portal, PX3).
// Calls and extension self-service require Extensions; recordings require Calls (enforced in DB).
const GRANTS: readonly [string, string][] = [
  ['VagExtensions', 'voipPabx.grantExtensions'],
  ['VagCalls', 'voipPabx.grantCalls'],
  ['VagExtensionManage', 'voipPabx.grantExtensionManage'],
  ['VagRecordings', 'voipPabx.grantRecordings'],
];

/** Customer Portal users of the account's customer and the PABX operations of each one. */
export function portalAccessConfig(row: ConfigurableCrudRecord) {
  return portalGrantCrud({
    base: `voip/pabx/accounts/${row['VpaUUID']}`,
    uuidField: 'VagUUID',
    statusField: 'VagStatus',
    revisionField: 'VagRevision',
    labels: {
      pageTitle: 'voipPabx.portalAccess',
      pageDescription: 'voipPabx.portalAccessDescription',
      createTitle: 'voipPabx.portalAccessCreate',
      editTitle: 'voipPabx.portalAccessEdit',
      emptyLabel: 'voipPabx.portalAccessEmpty',
      portalUser: 'voipPabx.portalUser',
      portalRole: 'voipPabx.portalRole',
      roleOwner: 'voipPabx.portalRoleOwner',
      roleAdmin: 'voipPabx.portalRoleAdmin',
      roleUser: 'voipPabx.portalRoleUser',
    },
    grants: GRANTS,
    // Reading extensions and calls is on by default; self-service actions and recordings are opt-in.
    initialValues: {
      VagExtensions: 1,
      VagCalls: 1,
      VagExtensionManage: 0,
      VagRecordings: 0,
    },
  });
}
