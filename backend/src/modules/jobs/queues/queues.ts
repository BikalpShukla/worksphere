import type {
  InvitationEmailJobData,
} from "../processors/invitation-email.processor";
import { Queue } from "bullmq";

import {
  getRedisOptions,
} from "../../../config/redis";

import {
  QUEUE_NAMES,
  QUEUE_PREFIX,
  DEFAULT_JOB_OPTIONS,
} from "../config/queue.config";

import type {
  NotificationJobData,
  ReminderJobData,
  AnalyticsJobData,
  DeadLetterJobData,
} from "../types/job.types";

export function createQueues() {
  const options = {
    connection: getRedisOptions("producer"),
    prefix: QUEUE_PREFIX,
    defaultJobOptions: DEFAULT_JOB_OPTIONS,
  };

  // Notification queue

  const notifications = new Queue<
    NotificationJobData | InvitationEmailJobData,
    unknown,
    "send-notification" | "send-invitation-email",
    NotificationJobData | InvitationEmailJobData,
    unknown,
    "send-notification" | "send-invitation-email"
  >(
    QUEUE_NAMES.NOTIFICATIONS,
    options
  );

  // Reminder queue

  const reminders = new Queue<
    ReminderJobData,
    unknown,
    "task-reminder",
    ReminderJobData,
    unknown,
    "task-reminder"
  >(
    QUEUE_NAMES.REMINDERS,
    options
  );

  // Analytics queue

  const analytics = new Queue<
    AnalyticsJobData,
    unknown,
    "refresh-project-analytics",
    AnalyticsJobData,
    unknown,
    "refresh-project-analytics"
  >(
    QUEUE_NAMES.ANALYTICS,
    options
  );

  // Dead-letter queue

  const deadLetter = new Queue<
    DeadLetterJobData,
    unknown,
    "failed-job",
    DeadLetterJobData,
    unknown,
    "failed-job"
  >(
    QUEUE_NAMES.DEAD_LETTER,
    {
      ...options,

      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: false,
        removeOnFail: false,
      },
    }
  );

  const queues = [
    notifications,
    reminders,
    analytics,
    deadLetter,
  ];

  for (const queue of queues) {
    queue.on("error", () => {
      console.error(
        `Queue ${queue.name} error.`
      );
    });
  }

  async function waitUntilReady(): Promise<void> {
    await Promise.all(
      queues.map((queue) =>
        queue.waitUntilReady()
      )
    );
  }

  async function close(): Promise<void> {
    const results = await Promise.allSettled(
      queues.map((queue) => queue.close())
    );

    if (
      results.some(
        (result) => result.status === "rejected"
      )
    ) {
      throw new Error("Queue shutdown failed");
    }
  }

  return {
    notifications,
    reminders,
    analytics,
    deadLetter,
    waitUntilReady,
    close,
  };
}

export type WorkSphereQueues =
  ReturnType<typeof createQueues>;
