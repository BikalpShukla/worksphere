import { createHash } from "node:crypto";
import { z } from "zod";
import type {
  WorkSphereQueues,
} from "../queues/queues";
import {
  deadLetterJobSchema,
} from "../types/job.types";
const POLL_INTERVAL_MS = 5000;
const BATCH_SIZE = 100;
export function createDeadLetterService(
  queues: WorkSphereQueues
) {
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let activeRun: Promise<void> | undefined;
  const sourceQueues = [
    queues.notifications,
    queues.reminders,
    queues.analytics,
  ];
  async function reconcile(): Promise<void> {
    for (const queue of sourceQueues) {
      let offset = 0;
      while (running) {
        const jobs = await queue.getFailed(
          offset,
          offset + BATCH_SIZE - 1
        );
        if (jobs.length === 0) {
          break;
        }
        for (const job of jobs) {
          if (!running) {
            return;
          }
          if (!job.id || !job.finishedOn) {
            continue;
          }
          if ((await job.getState()) !== "failed") {
            continue;
          }
          const organizationId = z.uuid().safeParse(
            job.data.organizationId
          );
          if (!organizationId.success) {
            console.error(
              "Invalid tenant in failed job."
            );
            continue;
          }
          const deadLetterId = createHash("sha256")
            .update(
              JSON.stringify([
                queue.name,
                job.id,
                job.finishedOn,
              ])
            )
            .digest("hex");
          const data = deadLetterJobSchema.parse({
            sourceQueue: queue.name,
            sourceJobId: job.id,
            organizationId: organizationId.data,
            attemptsMade: job.attemptsMade,
            failureCode: "JOB_TERMINALLY_FAILED",
            failedAt: new Date(
              job.finishedOn
            ).toISOString(),
          });
          await queues.deadLetter.add(
            "failed-job",
            data,
            {
              jobId: `dead-letter-${deadLetterId}`,
            }
          );
        }
        offset += jobs.length;
        if (jobs.length < BATCH_SIZE) {
          break;
        }
      }
    }
  }
  function schedule(): void {
    if (!running) {
      return;
    }
    timer = setTimeout(() => {
      activeRun = reconcile()
        .catch(() => {
          console.error(
            "Dead-letter reconciliation failed."
          );
        })
        .finally(() => {
          activeRun = undefined;
          schedule();
        });
    }, POLL_INTERVAL_MS);
  }
  function start(): void {
    if (running) {
      return;
    }
    running = true;
    schedule();
    console.log("Dead-letter service started.");
  }
  async function stop(): Promise<void> {
    running = false;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    await activeRun;
    console.log("Dead-letter service stopped.");
  }
  return {
    start,
    stop,
  };
}
