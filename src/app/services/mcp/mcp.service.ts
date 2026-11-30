import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api.service';

export type McpProposalLevel = 'write' | 'sensitive' | 'secret';

export type McpProposalStatus =
  | 'proposed'
  | 'executing'
  | 'executed'
  | 'failed'
  | 'rejected'
  | 'expired'
  | 'revealed'
  | string;

export interface McpProposal {
  [key: string]: unknown;
  uuid: string;
  clientName: string;
  operation: string;
  level: McpProposalLevel;
  method: string;
  path: string;
  body: unknown;
  summary: string;
  targetLabel: string | null;
  status: McpProposalStatus;
  expiresAt: string | null;
  createdAt?: string | null;
  resultMessage?: string | null;
}

export interface McpProposalsListData {
  items: McpProposal[];
  total: number;
  limit: number;
  offset: number;
}

export interface McpProposalDecisionResult {
  proposal: McpProposal | null;
  message: string;
}

export interface McpProposalRevealResult {
  proposal: McpProposal | null;
  message: string;
  secretText: string;
}

interface ApiEnvelope<T> {
  status?: string;
  message?: string;
  data?: T;
}

const PROPOSAL_METADATA_KEYS = new Set([
  'uuid',
  'proposalUUID',
  'clientName',
  'operation',
  'tool',
  'level',
  'method',
  'path',
  'body',
  'params',
  'summary',
  'targetLabel',
  'status',
  'expiresAt',
  'createdAt',
  'decidedAt',
  'executedAt',
  'resultMessage',
  'resultCode',
  'proposal',
  'item',
  'message',
  'text',
]);

export function normalizeMcpProposalLevel(value: unknown): McpProposalLevel {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'sensitive' || normalized === 'secret') {
    return normalized;
  }
  return 'write';
}

export function normalizeMcpProposal(raw: unknown): McpProposal {
  const record =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const nested =
    record['proposal'] && typeof record['proposal'] === 'object' && !Array.isArray(record['proposal'])
      ? (record['proposal'] as Record<string, unknown>)
      : record['item'] && typeof record['item'] === 'object' && !Array.isArray(record['item'])
        ? (record['item'] as Record<string, unknown>)
        : null;
  const source = nested ? { ...record, ...nested } : record;

  const targetLabelRaw = source['targetLabel'];
  const expiresAtRaw = source['expiresAt'];
  const createdAtRaw = source['createdAt'];
  const resultMessageRaw = source['resultMessage'] ?? source['message'] ?? source['text'];

  return {
    ...source,
    uuid: String(source['uuid'] ?? source['proposalUUID'] ?? '').trim(),
    clientName: String(source['clientName'] ?? '').trim(),
    operation: String(source['operation'] ?? source['tool'] ?? '').trim(),
    level: normalizeMcpProposalLevel(source['level']),
    method: String(source['method'] ?? '')
      .trim()
      .toUpperCase(),
    path: String(source['path'] ?? '').trim(),
    body: source['body'] !== undefined ? source['body'] : (source['params'] ?? {}),
    summary: String(source['summary'] ?? '').trim(),
    targetLabel:
      targetLabelRaw !== null && targetLabelRaw !== undefined && String(targetLabelRaw).trim()
        ? String(targetLabelRaw).trim()
        : null,
    status:
      String(source['status'] ?? 'proposed')
        .trim()
        .toLowerCase() || 'proposed',
    expiresAt:
      expiresAtRaw !== null && expiresAtRaw !== undefined && String(expiresAtRaw).trim()
        ? String(expiresAtRaw).trim()
        : null,
    createdAt:
      createdAtRaw !== null && createdAtRaw !== undefined && String(createdAtRaw).trim()
        ? String(createdAtRaw).trim()
        : null,
    resultMessage:
      resultMessageRaw !== null && resultMessageRaw !== undefined && String(resultMessageRaw).trim()
        ? String(resultMessageRaw).trim()
        : null,
  };
}

function formatSecretPayload(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function extractRevealedSecretText(data: unknown): string {
  if (data === null || data === undefined) return '';
  if (typeof data === 'string') return data;
  if (typeof data !== 'object' || Array.isArray(data)) {
    return formatSecretPayload(data);
  }

  const record = data as Record<string, unknown>;
  for (const key of [
    'secretValue',
    'secret',
    'value',
    'revealed',
    'credential',
    'credentials',
    'data',
    'result',
  ]) {
    if (record[key] !== undefined && record[key] !== null) {
      return formatSecretPayload(record[key]);
    }
  }

  const remaining: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (!PROPOSAL_METADATA_KEYS.has(key) && val !== undefined) {
      remaining[key] = val;
    }
  }

  const remainingKeys = Object.keys(remaining);
  if (remainingKeys.length === 1 && typeof remaining[remainingKeys[0]] === 'string') {
    return String(remaining[remainingKeys[0]]);
  }
  if (remainingKeys.length > 0) {
    return formatSecretPayload(remaining);
  }
  return '';
}

function extractDecisionEnvelope(response: ApiEnvelope<unknown> | null | undefined): {
  proposal: McpProposal | null;
  message: string;
} {
  const data = response?.data;
  const record =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;

  const normalized = record ? normalizeMcpProposal(record) : null;
  const hasProposalFields = Boolean(
    normalized && (normalized.uuid || record?.['status'] || record?.['proposal'] || record?.['item']),
  );

  const messageCandidate =
    record?.['resultMessage'] ??
    record?.['message'] ??
    record?.['text'] ??
    (record?.['proposal'] as Record<string, unknown> | undefined)?.['resultMessage'] ??
    response?.message ??
    '';

  return {
    proposal: hasProposalFields ? normalized : null,
    message: String(messageCandidate ?? '').trim(),
  };
}

@Injectable({ providedIn: 'root' })
export class McpService {
  private readonly api = inject(ApiService);

  async listProposals(): Promise<McpProposalsListData> {
    const response =
      await this.api.get<ApiEnvelope<Partial<McpProposalsListData> | McpProposal[]>>(
        'mcp/proposals',
      );
    const data = response?.data;
    const rawItems = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : [];
    const items = rawItems.map((item) => normalizeMcpProposal(item));
    const envelope = !Array.isArray(data) ? data : undefined;
    return {
      items,
      total: Number(envelope?.total ?? items.length) || 0,
      limit: Number(envelope?.limit ?? (items.length || 50)) || 50,
      offset: Number(envelope?.offset ?? 0) || 0,
    };
  }

  async getProposal(uuid: string): Promise<McpProposal> {
    const response = await this.api.get<ApiEnvelope<unknown>>(
      `mcp/proposals/${encodeURIComponent(uuid)}`,
      { silent: true },
    );
    return normalizeMcpProposal(response?.data);
  }

  async confirmProposal(
    uuid: string,
    payload: { password?: string } = {},
  ): Promise<McpProposalDecisionResult> {
    const body = payload.password !== undefined ? { password: payload.password } : {};
    const response = await this.api.post<ApiEnvelope<unknown>>(
      `mcp/proposals/${encodeURIComponent(uuid)}/confirm`,
      body,
      { silent: true },
    );
    return extractDecisionEnvelope(response);
  }

  async rejectProposal(uuid: string): Promise<McpProposalDecisionResult> {
    const response = await this.api.post<ApiEnvelope<unknown>>(
      `mcp/proposals/${encodeURIComponent(uuid)}/reject`,
      {},
      { silent: true },
    );
    return extractDecisionEnvelope(response);
  }

  /**
   * One-time reveal for `secret` level proposals.
   * Never stores or caches the returned secret in this service.
   */
  async revealProposal(uuid: string, password: string): Promise<McpProposalRevealResult> {
    const response = await this.api.post<ApiEnvelope<unknown>>(
      `mcp/proposals/${encodeURIComponent(uuid)}/reveal`,
      { password },
      { silent: true },
    );
    const { proposal, message } = extractDecisionEnvelope(response);
    return {
      proposal,
      message,
      secretText: extractRevealedSecretText(response?.data),
    };
  }
}
