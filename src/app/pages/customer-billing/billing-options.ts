// Shared options of the customer billing pages (tenant bills its own customers, any module).

export const CONTRACT_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const BILLING_CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

export const ITEM_KINDS = [
  { value: 'recurring', label: 'Recurring' },
  { value: 'one_off', label: 'One-off' },
  { value: 'usage', label: 'Usage' },
];

/** The nature of an item chooses its fiscal document (goods NF-e, communication NFCom, services NFS-e). */
export const ITEM_NATURES = [
  { value: 'communication', label: 'Communication (NFCom)' },
  { value: 'telephony', label: 'Telephony (NFCom)' },
  { value: 'sva', label: 'Value-added service (NFS-e)' },
  { value: 'hosting', label: 'Hosting (NFS-e)' },
  { value: 'processing', label: 'Data processing (NFS-e)' },
  { value: 'storage', label: 'Storage (NFS-e)' },
  { value: 'licensing', label: 'Software licensing (NFS-e)' },
  { value: 'support', label: 'Support (NFS-e)' },
  { value: 'goods', label: 'Goods (NF-e)' },
  { value: 'other', label: 'Other (no fiscal document)' },
];

/** Usage metrics reported by Cyber Security per customer account and closed month. */
export const CYBER_SECURITY_METRICS = [
  { value: 'cyber_security.protected_servers', label: 'cyberSecurity.metricProtectedServers' },
  { value: 'cyber_security.vaults', label: 'cyberSecurity.metricVaults' },
];

/** What an ISP contract item bills: a subscriber connection or a whole customer ISP account. */
export const ISP_RESOURCE_KINDS = [
  { value: 'subscription', label: 'isp.resourceKindSubscription' },
  { value: 'account', label: 'isp.resourceKindAccount' },
];

/** What a VoIP contract item bills: a customer PABX account or a customer DID number. */
export const VOIP_RESOURCE_KINDS = [
  { value: 'pabx_account', label: 'voipPabx.contractKindAccount' },
  { value: 'did', label: 'voipDid.contractKindDid' },
];

/** Single usage metric of an ISP customer account: subscriptions active in the closed month. */
export const ISP_ACCOUNT_METRIC = 'isp.active_subscriptions';

/** Single usage metric of managed support: devices with remote support on in the customer's sites. */
export const SUPPORT_REMOTE_METRIC = 'support_remote.managed_devices';

/** Usage metrics reported by Contracts per customer account and closed month. */
export const CONTRACT_USAGE_METRICS = [
  { value: 'contracts.envelopes_completed', label: 'contracts.metricEnvelopes' },
  { value: 'contracts.timestamps_applied', label: 'contracts.metricTimestamps' },
  { value: 'contracts.verifications_used', label: 'contracts.metricVerifications' },
];

export const CHARGE_STATUSES = [
  { value: 'issued', label: 'Issued' },
  { value: 'partial', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const USAGE_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'billed', label: 'Billed' },
  { value: 'unmatched', label: 'Unmatched' },
  { value: 'void', label: 'Void' },
];

export const ADJUSTMENT_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'applied', label: 'Applied' },
  { value: 'void', label: 'Void' },
];

export const LIFECYCLE_EVENTS = [
  { value: 'charge.overdue', label: 'Charge overdue' },
  { value: 'contract.suspend_requested', label: 'Suspend requested' },
  { value: 'contract.reactivate_requested', label: 'Reactivate requested' },
  { value: 'contract.cancelled', label: 'Contract cancelled' },
];

export const EVENT_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'acknowledged', label: 'Acknowledged' },
];

export const MODULE_LOOKUP = {
  endpoint: 'customer-billing/modules',
  uuidField: 'BsmCode',
  labelField: 'BsmName',
  descriptionField: 'BsmCode',
  selectedLabelField: 'ModuleName',
};
