/** Stable API codes of the network device groups (remote support AI scope) and their texts. */
const messages: Record<string, string> = {
  NETWORK_DEVICE_GROUP_BOUNDARY: 'network.deviceGroup.error.boundary',
  NETWORK_DEVICE_GROUP_BOUNDARY_IMMUTABLE: 'network.deviceGroup.error.boundaryImmutable',
  NETWORK_DEVICE_GROUP_IN_USE: 'network.deviceGroup.error.inUse',
};

/** Translation key of a device group error code, or null for any other error. */
export function networkDeviceGroupErrorKey(error: unknown): string | null {
  const code = (error as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === 'string' ? (messages[code] ?? null) : null;
}
