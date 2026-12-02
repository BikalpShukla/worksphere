import {
  processInvitationEmail,
} from "../processors/invitation-email.processor";
import type {
  InvitationEmailJobData,
} from "../processors/invitation-email.processor";
import { Worker } from "bullmq";

import {
  getRedisOptions,
} from "../../../config/redis";

import {
  QUEUE_NAMES,
  QUEUE_PREFIX,
  WORKER_CONFIG,
} from "../config/queue.config";

import {
  processNotification,
} from "../processors/notification.processor";

import type {
  NotificationJobData,
} from "../types/job.types";

export function createNotificationWorker() {
  const worker = new Worker<
    NotificationJobData | InvitationEmailJobData,
    void,
    "send-notification" | "send-invitation-email"
  >(
    QUEUE_NAMES.NOTIFICATIONS,

    async (job) => {
      if (job.name === "send-invitation-email") {
        await processInvitationEmail(job.data);
      } else {
        await processNotification(job.data);
      }
    },

    {
      connection: getRedisOptions("worker"),
      prefix: QUEUE_PREFIX,

      concurrency:
        WORKER_CONFIG.NOTIFICATION_CONCURRENCY,

      lockDuration:
        WORKER_CONFIG.LOCK_DURATION_MS,

      stalledInterval:
        WORKER_CONFIG.STALLED_INTERVAL_MS,

      maxStalledCount:
        WORKER_CONFIG.MAX_STALLED_COUNT,
    }
  );

  worker.on("error", () => {
    console.error("Notification worker error.");
  });

  worker.on("failed", () => {
    console.error("Notification job failed.");
  });

  return worker;
}
