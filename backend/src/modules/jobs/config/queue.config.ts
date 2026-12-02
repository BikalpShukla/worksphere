import type { JobsOptions } from "bullmq";
import { env } from "../../../config/env";

export const QUEUE_NAMES = {
  NOTIFICATIONS: "notifications",
  REMINDERS: "reminders",
  ANALYTICS: "analytics",
  DEAD_LETTER: "dead-letter",
} as const;

export const QUEUE_PREFIX =
  `worksphere-${env.NODE_ENV}`;

export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,

  backoff: {
    type: "exponential",
    delay: 1000,
  },

  removeOnComplete: {
    age: 86400,
    count: 10000,
  },

  removeOnFail: false,
};

export const WORKER_CONFIG = {
  NOTIFICATION_CONCURRENCY: 5,
  REMINDER_CONCURRENCY: 5,
  ANALYTICS_CONCURRENCY: 2,

  LOCK_DURATION_MS: 30000,
  STALLED_INTERVAL_MS: 30000,
  MAX_STALLED_COUNT: 2,
} as const;