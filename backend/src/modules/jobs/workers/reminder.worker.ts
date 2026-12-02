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
  processReminder,
} from "../processors/reminder.processor";

import type {
  ReminderJobData,
} from "../types/job.types";

export function createReminderWorker() {
  const worker = new Worker<
    ReminderJobData,
    void,
    "task-reminder"
  >(
    QUEUE_NAMES.REMINDERS,

    async (job) => {
      await processReminder(job.data);
    },

    {
      connection: getRedisOptions("worker"),
      prefix: QUEUE_PREFIX,

      concurrency:
        WORKER_CONFIG.REMINDER_CONCURRENCY,

      lockDuration:
        WORKER_CONFIG.LOCK_DURATION_MS,

      stalledInterval:
        WORKER_CONFIG.STALLED_INTERVAL_MS,

      maxStalledCount:
        WORKER_CONFIG.MAX_STALLED_COUNT,
    }
  );

  worker.on("error", () => {
    console.error("Reminder worker error.");
  });

  worker.on("failed", () => {
    console.error("Reminder job failed.");
  });

  return worker;
}