const messages: Record<string, string> = {
  NETWORK_MGMT_VPN_POOL_NOT_CONFIGURED: 'network.mgmtVpn.error.poolNotConfigured',
  NETWORK_MGMT_VPN_NETWORK_EXHAUSTED: 'network.mgmtVpn.error.networkExhausted',
  NETWORK_MGMT_VPN_ADDRESS_EXCLUDED: 'network.mgmtVpn.error.addressExcluded',
  NETWORK_MGMT_VPN_INVALID: 'network.mgmtVpn.error.invalid',
};

/** Translate stable API codes without exposing database messages. */
export function mgmtVpnErrorMessage(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
