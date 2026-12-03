import type { ApiService } from '../../../../services/api.service';

export type ImportMapping = {
  name: string;
  customerUUID: string;
  planUUID: string;
  hostingDnsRegisterUUID: string;
  username: string;
};
export type ImportPreview = {
  digest: string;
  mapping: ImportMapping;
  manifest: Record<string, unknown>;
  warnings: unknown[];
};

export function isObservedHost(row: Record<string, unknown>): boolean {
  return (
    row['HwhOrigin'] === 'adopted' || row['origin'] === 'adopted' || row['observationOnly'] === true
  );
}

export async function importAvailable(api: Pick<ApiService, 'get'>): Promise<boolean> {
  try {
    const response = await api.get<{ data?: { enabled?: boolean; observationOnly?: boolean } }>(
      'hosting/webhost/imports/capabilities',
      { silent: true },
    );
    return response?.data?.enabled === true && response.data.observationOnly === true;
  } catch {
    return false;
  }
}

/** One preview owns one key, including retries after an uncertain network result. */
export class WebhostImportSession {
  private readonly scope: string;
  private preview?: ImportPreview;
  private key?: string;
  private pending = false;
  private readonly api: Pick<ApiService, 'post'>;
  private readonly currentScope: () => string;
  constructor(api: Pick<ApiService, 'post'>, currentScope: () => string) {
    this.api = api;
    this.currentScope = currentScope;
    this.scope = currentScope();
  }
  isCurrent(): boolean {
    return !!this.scope && this.scope === this.currentScope();
  }
  accept(response: unknown): ImportPreview {
    const preview = (response as { data?: { preview?: ImportPreview } })?.data?.preview;
    if (
      !this.isCurrent() ||
      typeof preview?.digest !== 'string' ||
      !preview.digest.trim() ||
      !preview.mapping ||
      !preview.manifest ||
      preview.manifest['schemaVersion'] !== 1 ||
      !Array.isArray(preview.warnings) ||
      !['name', 'customerUUID', 'planUUID', 'hostingDnsRegisterUUID', 'username'].every(
        (key) =>
          typeof preview.mapping[key as keyof ImportMapping] === 'string' &&
          preview.mapping[key as keyof ImportMapping].trim(),
      )
    )
      throw new Error('webhostImport.invalidPreview');
    this.preview = structuredClone(preview);
    this.key = crypto.randomUUID();
    return structuredClone(preview);
  }
  async confirm(): Promise<void> {
    if (!this.isCurrent() || !this.preview || !this.key || this.pending)
      throw new Error('webhostImport.invalidPreview');
    this.pending = true;
    try {
      const { name, customerUUID, planUUID, hostingDnsRegisterUUID, username } =
        this.preview.mapping;
      await this.api.post(
        'hosting/webhost/imports',
        {
          name,
          customerUUID,
          planUUID,
          hostingDnsRegisterUUID,
          username,
          digest: this.preview.digest,
        },
        { idempotencyKey: this.key },
      );
      if (!this.isCurrent()) throw new Error('webhostImport.invalidPreview');
    } finally {
      this.pending = false;
    }
  }
}

/** Dedicated local unlink; never falls through to ordinary host deletion. */
export async function unlinkObservedHost(
  api: Pick<ApiService, 'post'>,
  row: Record<string, unknown>,
): Promise<void> {
  const uuid = row['HwhUUID'];
  const revision = row['HwhRevision'];
  if (!isObservedHost(row) || typeof uuid !== 'string' || !uuid || revision == null)
    throw new Error('webhostImport.invalidPreview');
  await api.post(`hosting/webhost/imports/${encodeURIComponent(uuid)}/unlink`, { revision });
}
