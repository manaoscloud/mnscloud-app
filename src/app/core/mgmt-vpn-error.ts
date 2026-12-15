const messages: Record<string, string> = {
  NETWORK_MGMT_VPN_PEER_INVALID: 'network.mgmtVpn.error.peerInvalid',
  NETWORK_MGMT_VPN_PEER_IN_USE: 'network.mgmtVpn.error.peerInUse',
  NETWORK_MGMT_VPN_ADDRESS_IN_USE: 'network.mgmtVpn.error.addressInUse',
  NETWORK_MGMT_VPN_POOL_NOT_CONFIGURED: 'network.mgmtVpn.error.poolNotConfigured',
  NETWORK_MGMT_VPN_NETWORK_EXHAUSTED: 'network.mgmtVpn.error.networkExhausted',
  NETWORK_MGMT_VPN_ADDRESS_EXCLUDED: 'network.mgmtVpn.error.addressExcluded',
  NETWORK_MGMT_VPN_RECONCILE_NOT_CONFIGURED: 'network.mgmtVpn.error.reconcileNotConfigured',
  NETWORK_MGMT_VPN_RECONCILE_INVALID: 'network.mgmtVpn.error.reconcileInvalid',
  NETWORK_MGMT_VPN_ADDRESS_NOT_FOUND: 'network.mgmtVpn.error.addressNotFound',
  NETWORK_MGMT_VPN_ENROLLMENT_NOT_CONFIGURED: 'network.mgmtVpn.error.enrollmentNotConfigured',
  NETWORK_MGMT_VPN_SCRIPT_UNSUPPORTED: 'network.mgmtVpn.error.scriptUnsupported',
  NETWORK_MGMT_VPN_NOT_CONFIGURED: 'network.mgmtVpn.error.notConfigured',
  NETWORK_MGMT_VPN_POOL_EXHAUSTED: 'network.mgmtVpn.error.poolExhausted',
};

/** Translate stable API codes without exposing database messages. */
export function mgmtVpnErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
