/** Above the worker's change_plan request timeout (8 min); mirrors the API stall window. */
export const VPS_RESIZE_STALL_MS = 15 * 60_000;

const RUNNING_INSTANCE_STATUSES = ['resize_queued', 'resizing', 'powering_on'];
const RUNNING_RESIZE_STATUSES = ['resize_queued', 'queued', 'resizing', 'powering_on'];

export function isResizeInProgressStatus(value: unknown): boolean {
  return RUNNING_RESIZE_STATUSES.includes(
    String(value ?? '')
      .trim()
      .toLowerCase(),
  );
}

/**
 * Whether a plan change still blocks a new one. A change marked running for longer than the stall
 * window may have been cut off (a platform VM rebooted by its own resize): the action is offered
 * again and the API resumes it only when its operation is blocked, answering "already in progress"
 * while it still runs.
 */
export function isPlanChangeInProgress(
  instanceStatus: unknown,
  resize: { status?: string | null; requestedAt?: string | null } | null | undefined,
  now: number = Date.now(),
): boolean {
  const status = String(instanceStatus ?? '')
    .trim()
    .toLowerCase();
  const resizeStatus = String(resize?.status ?? '')
    .trim()
    .toLowerCase();
  const running = RUNNING_INSTANCE_STATUSES.includes(status) || isResizeInProgressStatus(resizeStatus);
  if (!running) return false;
  const requestedAt = Date.parse(String(resize?.requestedAt ?? ''));
  return !(Number.isFinite(requestedAt) && now - requestedAt >= VPS_RESIZE_STALL_MS);
}
