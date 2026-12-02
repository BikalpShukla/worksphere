import {
  inspectStorageObject,
  deleteObject,
} from "../../storage/services/storage.service";
import {
  findRecoveryCandidates,
  markStaleAttachmentFailed,
} from "../repositories/attachment-recovery.repository";
import type {
  RecoveryCandidate,
} from "../repositories/attachment-recovery.repository";
export const RECOVERY_CONFIG = {
  INTERVAL_MS: 60_000,
  STALE_AFTER_MS: 15 * 60_000,
  MAX_BATCHES: 10,
} as const;
export async function recoverAttachment(
  item: RecoveryCandidate
): Promise<void> {
  const expectedKey = [
    item.organizationId,
    item.task.projectId,
    item.taskId,
    item.id,
  ].join("/");
  if (item.storageKey !== expectedKey) {
    throw new Error("INVALID_RECOVERY_STORAGE_KEY");
  }
  const object = await inspectStorageObject(
    item.storageKey
  );
  if (item.status === "PENDING") {
    if (!object) {
      await markStaleAttachmentFailed(item);
      return;
    }
    // Preserve pending objects until transactional
    // authorization and audit reconciliation.
    return;
  }
  if (
    object &&
    ["FAILED", "DELETED"].includes(item.status)
  ) {
    await deleteObject(item.storageKey);
  }
}
export async function runAttachmentRecovery(
  shouldStop: () => boolean = () => false
): Promise<void> {
  const cutoff = new Date(
    Date.now() - RECOVERY_CONFIG.STALE_AFTER_MS
  );
  let afterId: string | undefined;
  for (
    let batch = 0;
    batch < RECOVERY_CONFIG.MAX_BATCHES;
    batch++
  ) {
    if (shouldStop()) return;
    const items = await findRecoveryCandidates(
      cutoff,
      afterId
    );
    if (!items.length) return;
    for (const item of items) {
      if (shouldStop()) return;
      try {
        await recoverAttachment(item);
      } catch {
        console.error("Attachment recovery failed.");
      }
      afterId = item.id;
    }
    if (items.length < 100) return;
  }
}
export function createAttachmentRecoveryService() {
  let timer: ReturnType<typeof setInterval> | undefined;
  let running: Promise<void> | undefined;
  let stopped = true;
  function tick(): void {
    if (stopped || running) return;
    running = runAttachmentRecovery(() => stopped)
      .catch(() => {
        console.error("Attachment recovery cycle failed.");
      })
      .finally(() => {
        running = undefined;
      });
  }
  function start(): void {
    if (!stopped) return;
    stopped = false;
    timer = setInterval(
      tick,
      RECOVERY_CONFIG.INTERVAL_MS
    );
    tick();
  }
  async function stop(): Promise<void> {
    stopped = true;
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
    await running;
  }
  return {
    start,
    stop,
  };
}
