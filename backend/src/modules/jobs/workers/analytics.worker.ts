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
  processAnalytics,
} from "../processors/analytics.processor";

import type {
  AnalyticsJobData,
} from "../types/job.types";

type AnalyticsResult = Awaited<
  ReturnType<typeof processAnalytics>
>;

export function createAnalyticsWorker() {
  const worker = new Worker<
    AnalyticsJobData,
    AnalyticsResult,
    "refresh-project-analytics"
  >(
    QUEUE_NAMES.ANALYTICS,

    async (job) => {
      return processAnalytics(job.data);
    },

    {
      connection: getRedisOptions("worker"),

      prefix: QUEUE_PREFIX,

      concurrency:
        WORKER_CONFIG.ANALYTICS_CONCURRENCY,

      lockDuration:
        WORKER_CONFIG.LOCK_DURATION_MS,

      stalledInterval:
        WORKER_CONFIG.STALLED_INTERVAL_MS,

      maxStalledCount:
        WORKER_CONFIG.MAX_STALLED_COUNT,
    }
  );

  worker.on("error", () => {
    console.error("Analytics worker error.");
  });

  worker.on("failed", () => {
    console.error("Analytics job failed.");
  });

  return worker;
}