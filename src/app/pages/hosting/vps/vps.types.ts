export type VpsProvider =
  'digitalocean' | 'lightsail' | 'proxmox' | 'vmware_vcenter' | 'sangfor_scp';

export type VpsPlatformNetwork = {
  bridge: string;
  vlanTag?: number;
  cidr: string;
  gateway: string;
  allocationStart: string;
  allocationEnd: string;
  nameservers: string[];
  ipv6: 'auto' | 'none';
};

export type VpsNetworkProfile = 'infrastructure' | 'isolated';

export type VpsProviderConfig = {
  /** Network of the platform's own servers (master only); customers never see it. */
  platformNetwork?: VpsPlatformNetwork | null;
  sdn?: {
    zone: string;
    cidrPool: string[];
    tagRange?: [number, number] | null;
    snat?: boolean;
    tenantZones?: {
      controller: string;
      vrfVniRange: [number, number];
      vniRange: [number, number];
      gateway: {
        templateVmid: number;
        node: string;
        transitBridge?: string;
        transitVlan: number;
        transitCidr: string;
        transitPool?: string;
        placement?: 'spread' | 'fixed';
        /** Router engine of new gateways: 2 = revisioned router (template 9021). Absent = 1. */
        engine?: 1 | 2;
      };
      mtu?: number;
      defaultCidr?: string;
      nameservers?: string[];
    } | null;
  } | null;
  vlanTag?: number | null;
  customerProvisioning?: boolean;
  /** Proxmox placement policy (PL1 shadow mode; API services/proxmoxPlacementService.ts). */
  placement?: {
    policy?: 'spread' | 'pack';
    nodes?: string[];
    drainNodes?: string[];
    cpuRatio?: number;
    memoryRatio?: number;
    hostReserveMb?: number;
    diskFullRatio?: number;
    imageFallback?: boolean;
  } | null;
  region?: string;
  projectId?: string;
  accessKeyId?: string;
  apiUrl?: string;
  node?: string;
  storage?: string;
  bridge?: string;
  templateVmid?: string | number;
  fullClone?: boolean;
  vcenterUrl?: string;
  datacenter?: string;
  cluster?: string;
  resourcePool?: string;
  folder?: string;
  datastore?: string;
  network?: string;
  templateVm?: string;
  templateVmId?: string;
  customizationSpec?: string;
  guestOs?: string;
  verifyTls?: boolean;
  apiVersion?: string;
  authPath?: string;
  validatePath?: string;
  resourcePoolId?: string;
  clusterId?: string;
  networkId?: string;
  datastoreId?: string;
  storagePoolId?: string;
  imageId?: string;
  timeoutSeconds?: number | string;
  catalogPaths?: {
    regions?: string | null;
    sizes?: string | null;
    images?: string | null;
  };
  flavors?: Array<Record<string, unknown>>;
};

export type VpsProviderCredentials = {
  apiToken?: string;
  secretAccessKey?: string;
  tokenId?: string;
  tokenSecret?: string;
  username?: string;
  password?: string;
};

export type HostingVpsProvider = {
  HvrUUID: string;
  HvrName: string;
  HvrProvider: VpsProvider;
  HvrConfig?: VpsProviderConfig | null;
  credentials?: VpsProviderCredentials | null;
  HvrIsActive: number;
  HvrIsDefault: number;
};

/** Root-disk QoS limits for Proxmox plans (not an I/O performance guarantee). */
export type HostingVpsDiskLimits = {
  iopsRd: number;
  iopsWr: number;
  iopsRdMax: number;
  iopsWrMax: number;
  mbpsRd: number;
  mbpsWr: number;
  mbpsRdMax: number;
  mbpsWrMax: number;
  burstSeconds: number;
};

export type HostingVpsPlanConfig = {
  cpu?: number | null;
  memoryMb?: number | null;
  diskGb?: number | null;
  transferGb?: number | null;
  providerSizeId?: string | null;
  providerRegionId?: string | null;
  /** Lightsail availability zone (e.g. us-east-1a); same as providerRegionId when AZ-scoped. */
  availabilityZone?: string | null;
  /** Parent AWS region for Lightsail SDK/provision (e.g. us-east-1). */
  awsRegion?: string | null;
  sizeFamily?: string | null;
  sizeCategory?: string | null;
  backupEnabled?: boolean | null;
  ipv6Enabled?: boolean | null;
  monitoringEnabled?: boolean | null;
  /** Disk media of the plan (ssd, nvme, hdd). */
  diskType?: 'ssd' | 'nvme' | 'hdd' | null;
  /** Only when published by the provider or measured (diskIopsSource); never estimated. */
  diskIops?: number | null;
  diskIopsSource?: 'provider' | 'measured' | null;
  /** Proxmox root-disk QoS limits; omitted when no limits are configured. */
  diskLimits?: HostingVpsDiskLimits | null;
  /** True only for dedicated vCPU sizes; shared/burstable plans never advertise it. */
  dedicatedCpu?: boolean | null;
  publicIpv4?: boolean | null;
  notes?: string | null;
};

export type HostingVpsPlan = {
  /** Prepaid terms of the plan price (JSON array of {months, discountPercent, ...}). */
  TermsJson?: string | null;
  HvpUUID: string;
  HvpName: string;
  HostingVpsProviderHvrUUID: string;
  HvpProvider: VpsProvider;
  HvpRegion?: string | null;
  HvpSize?: string | null;
  HvpImage?: string | null;
  HvpCurrency: string;
  HvpPrice: number;
  HvpSetupFee?: number | null;
  BillingPriceBpcUUID?: string | null;
  HvpConfig?: HostingVpsPlanConfig | null;
  HvpIsActive: number;
  /** Master-only reseller cost model; null for tenants. Converted cost and minimum are DB computed. */
  HvpSku?: string | null;
  HvpProviderCostAmount?: number | null;
  HvpProviderCostCurrency?: string | null;
  HvpFxRate?: number | null;
  HvpFxRateDate?: string | null;
  HvpProviderCostLocal?: number | null;
  HvpTaxReservePct?: number | null;
  HvpTargetMarginPct?: number | null;
  HvpMinimumPrice?: number | null;
  HvpCostSource?: string | null;
  HvpCostCheckedOn?: string | null;
  HvpIsPromotional?: number | null;
  HvpPromotionalReason?: string | null;
};

export type HostingVpsInstanceConfig = {
  /** Prepaid term chosen at creation (3 to 36 months); absent = monthly. */
  billingTermMonths?: number;
  /** FA3: set when the VM was created outside the platform and only linked. */
  adopted?: {
    at?: string | null;
    node?: string | null;
    source?: string | null;
    bridge?: string | null;
    vlanTag?: number | null;
  } | null;
  agentName?: string | null;
  agentUUID?: string | null;
  /** Proxmox node recorded for the VM (PL0, adoption); a migration does not rewrite it. */
  proxmoxNode?: string | null;
  /** FA4: automatic Agent install of a platform server. */
  agentEnrollment?: {
    status?: 'installing' | 'enrolled' | 'failed' | string | null;
    at?: string | null;
    agentName?: string | null;
    message?: string | null;
  } | null;
  /** FA5: runtime of the server role (DNS) installed by the platform after the Agent. */
  runtimeInstall?: {
    runtime?: string | null;
    status?: 'installing' | 'operational' | 'failed' | string | null;
    at?: string | null;
    serverUUID?: string | null;
    message?: string | null;
  } | null;
  providerImageId?: string | null;
  /** Placement group `spread` (Proxmox automatic placement): same group = different nodes. */
  placementGroup?: string | null;
  /** FA2: `name` = automatic from the platform name convention, `manual` = chosen. */
  placementGroupSource?: 'name' | 'manual' | null;
  /** Network profile of an internal (platform) VPS. */
  networkProfile?: VpsNetworkProfile | null;
  authMethod?: 'ssh_key' | 'password' | string | null;
  username?: string | null;
  password?: string | null;
  sshKey?: string;
  notes?: string;
  provisionError?: string | null;
  /** Provisioning stage while queued/provisioning (preparing, cloning, configuring, starting...). */
  provisionStage?: string | null;
  provisionStageAt?: string | null;
  provisionRetryCount?: number | null;
  lastProvisionRetryAt?: string | null;
  publicIpv4?: string | null;
  privateIpv4?: string | null;
  publicIpv6?: string | null;
  runtimeSyncedAt?: string | null;
  runtime?: {
    diskLimits?: HostingVpsDiskLimits | null;
    providerStatus?: string | null;
    region?: string | null;
    size?: string | null;
    image?: string | null;
    vcpus?: number | null;
    memoryMb?: number | null;
    diskGb?: number | null;
    tags?: string[] | null;
  } | null;
  resize?: {
    sourcePlanUUID?: string | null;
    targetPlanUUID?: string | null;
    providerActionId?: string | null;
    status?: string | null;
    diskResize?: boolean | null;
    requestedAt?: string | null;
    completedAt?: string | null;
    error?: string | null;
  } | null;
  /** Automatic placement record (API): node, policy and, for a group, whether it was softened. */
  placement?: {
    mode?: string;
    node?: string;
    policy?: string | null;
    at?: string;
    group?: string | null;
    groupSoftened?: boolean;
  } | null;
};

export type VpsCatalogOption = {
  id: string;
  label: string;
  source?: string | null;
  name?: string | null;
  version?: string | null;
  architecture?: string | null;
  type?: string | null;
  slug?: string | null;
  cpu?: number | null;
  memoryMb?: number | null;
  diskGb?: number | null;
  transferGb?: number | null;
  regions?: string[] | null;
  minDiskGb?: number | null;
  minPower?: number | null;
  platform?: string | null;
  power?: number | null;
  family?: string | null;
  category?: string | null;
  priceMonthly?: number | null;
  setupFee?: number | null;
  priceCurrency?: string | null;
};

export type VpsProviderCatalog = {
  provider: VpsProvider;
  regions: VpsCatalogOption[];
  sizes: VpsCatalogOption[];
  images: VpsCatalogOption[];
};

export type HostingVpsInstance = {
  UserUsrUUID?: string | null;
  HviUUID: string;
  HviName: string;
  HviConfig?: HostingVpsInstanceConfig | null;
  /** FA3: when the VM was adopted (created outside the platform); null otherwise. */
  HviAdoptedAt?: string | null;
  RegCustomerRcuUUID?: string | null;
  CustomerName?: string | null;
  HviExternalId?: string | null;
  HviStatus?: string | null;
  HviIsActive: number;
  HviBillingPowerState?: 'STOP_PENDING' | 'STOPPED' | 'START_PENDING' | 'DESTROY_PENDING' | null;
  HviBillingPowerError?: string | null;
  /** Power held by the tenant's collection of its customer (customer billing contract). */
  HviCustomerPowerState?: 'STOP_PENDING' | 'STOPPED' | 'START_PENDING' | null;
  HostingVpsProviderHvrUUID: string;
  ProviderName?: string | null;
  ProviderCode?: string | null;
  HostingVpsPlanHvpUUID: string;
};

export type HostingVpsSnapshotStatus =
  | 'queued'
  | 'creating'
  | 'available'
  | 'restoring'
  | 'deleting'
  | 'failed'
  | 'deleted'
  | 'queue_failed'
  | string;

export type HostingVpsSnapshot = {
  HvsUUID: string;
  HvsName: string;
  HostingVpsInstanceHviUUID: string;
  HviName?: string | null;
  InstanceExternalId?: string | null;
  InstanceStatus?: string | null;
  RegCustomerRcuUUID?: string | null;
  CustomerName?: string | null;
  HostingVpsProviderHvrUUID?: string | null;
  ProviderName?: string | null;
  ProviderCode?: string | null;
  HvsExternalId?: string | null;
  HvsStatus?: HostingVpsSnapshotStatus | null;
  HvsSizeGb?: number | null;
  HvsRegion?: string | null;
  HvsIncludeMemory: number;
  HvsQuiesce: number;
  HvsConfig?: Record<string, unknown> | string | null;
  HvsIsActive: number;
  UserUsrUUID?: string | null;
  HvsDateCreated?: string | null;
  HvsDateUpdated?: string | null;
  HvsDateCompleted?: string | null;
};

export type HostingVpsNetworkStatus =
  'queued' | 'creating' | 'available' | 'deleting' | 'failed' | 'deleted';

export type HostingVpsNetwork = {
  HvnUUID: string;
  HvnName: string;
  HostingVpsProviderHvrUUID: string;
  ProviderName?: string | null;
  ProviderCode?: VpsProvider | null;
  /** Provider region; `*` = provider-wide network (Proxmox SDN). */
  HvnRegion: string;
  HvnCidr: string;
  HvnGateway?: string | null;
  HvnStatus: HostingVpsNetworkStatus;
  HvnIsDefault: number;
  HvnIsActive: number;
  UserUsrUUID?: string | null;
  /** Provider settings; `tenantDefaultZone` marks the default network of the account. */
  HvnConfig?: unknown;
  /** Default network of the account, decided by the database (tenant scope T5). */
  HvnIsZoneDefault?: number;
  /** Rights of the caller decided by the server. */
  CanEdit?: number;
  CanDelete?: number;
};

/**
 * Default network of the customer's account (created with the first Proxmox VPS, always attached):
 * HvnIsZoneDefault from the server (HvnConfig.tenantDefaultZone for older responses).
 */
export function isAccountDefaultNetwork(network: {
  HvnConfig?: unknown;
  HvnIsZoneDefault?: unknown;
}): boolean {
  if (network.HvnIsZoneDefault !== undefined && network.HvnIsZoneDefault !== null) {
    return Number(network.HvnIsZoneDefault) === 1;
  }
  let config = network.HvnConfig;
  if (typeof config === 'string') {
    try {
      config = JSON.parse(config);
    } catch {
      return false;
    }
  }
  const zone = (config as { tenantDefaultZone?: unknown } | null | undefined)?.tenantDefaultZone;
  return typeof zone === 'string' && zone.length > 0;
}

export type HostingVpsNetworkCapabilities = {
  create: boolean;
  delete: boolean;
  attach: boolean;
  attachOnCreate: boolean;
  detach: boolean;
  maxNetworksPerInstance: number;
  regionScoped: boolean;
  gateway: boolean;
  minPrefix: number;
  maxPrefix: number;
};

export type HostingVpsFirewall = {
  HvfUUID: string;
  HvfName: string;
  HvfOutboundPolicy: 'accept' | 'drop';
  HvfRevision: number;
  HvfStatus: string;
  HvfIsActive: number;
  UserUsrUUID?: string | null;
};

export type HostingVpsFirewallCapabilities = {
  apply: boolean;
  detach: boolean;
  outbound: boolean;
  deny: boolean;
  icmpv6: boolean;
  maxRules: number;
  scope: 'profile' | 'instance' | 'none';
};

export type HostingVpsImageVisibility = 'platform' | 'public' | 'selected';

export type HostingVpsImagePublication = 'draft' | 'published' | 'retired';

export type HostingVpsImage = {
  HimUUID: string;
  HostingVpsProviderHvrUUID: string;
  providerName?: string | null;
  HimImageKey: string;
  HimName: string;
  HimVisibility: HostingVpsImageVisibility;
  HimRevision: string;
  HimPublication: HostingVpsImagePublication;
  HimInternalOnly?: boolean | number | null;
  HimDateUpdated?: string | null;
  currentVersionUUID?: string | null;
  buildRevision?: string | null;
  cpu?: number | null;
  memoryMb?: number | null;
  diskGb?: number | null;
  readyReplicas?: number | null;
  totalReplicas?: number | null;
  syncState?: string | null;
  canManageAccess?: boolean | number | null;
  canPublish?: boolean | number | null;
  activeGrantCount?: number | null;
  grantCount?: number | null;
};

export type HostingVpsImageGrant = {
  EnvironmentUUID: string;
  EnvironmentName: string;
  status?: string | number | null;
};

export type HostingVpsImageVersion = {
  versionUUID: string;
  buildRevision: string;
  publication: HostingVpsImagePublication;
  cpu?: number | null;
  memoryMb?: number | null;
  diskGb?: number | null;
};

export type HostingVpsImageReplica = {
  key: string;
  node: string;
  vmid?: number | string | null;
  buildRevision?: string | null;
  state: string;
  observedVisibility?: string | null;
  policyRevision?: string | null;
  desiredRevision?: string | null;
  observedAt?: string | null;
  errorCode?: string | null;
  sourceVmid?: number | string | null;
};

export type HostingVpsImageHistoryEntry = {
  operationUUID: string;
  state: string;
  previousVisibility?: HostingVpsImageVisibility | null;
  visibility: HostingVpsImageVisibility;
  revision: string;
  reason?: string | null;
  actorName?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  errorCode?: string | null;
};

export type HostingVpsImageAccessPreview = {
  revision: string;
  previousVisibility: HostingVpsImageVisibility;
  visibility: HostingVpsImageVisibility;
  addedCount: number;
  removedCount: number;
  targetCount: number;
  unavailableCount: number;
  willPublishPublicly: boolean;
  publication: HostingVpsImagePublication;
  versionUUID?: string | null;
};

export type HostingVpsImageAccessPayload = {
  revision: string;
  visibility: HostingVpsImageVisibility;
  addEnvironmentUUIDs: string[];
  removeEnvironmentUUIDs: string[];
  reason: string;
  publication?: HostingVpsImagePublication;
  versionUUID?: string;
};

/**
 * Edit/delete right of a row decided by the server (`CanEdit`/`CanDelete`); `fallback` only for a
 * response without the field.
 */
export function serverRowRight(
  row: Record<string, unknown>,
  field: 'CanEdit' | 'CanDelete',
  fallback: () => boolean,
): boolean {
  const value = row[field];
  return value === undefined || value === null ? fallback() : Number(value) === 1;
}

/**
 * Instances a network or firewall of this scope may be attached to (the database requires the same
 * owner): a tenant lists only its own instances; /system acts only on platform instances.
 */
export function attachableInstances<T extends { UserUsrUUID?: string | null }>(
  instances: readonly T[],
  platformScope: boolean,
): T[] {
  return platformScope ? instances.filter((instance) => !instance.UserUsrUUID) : [...instances];
}
