import {
  createAttachmentRecoveryService,
} from "./modules/attachments/services/attachment-recovery.service";
import {
  createScheduledWorkflowService,
} from "./modules/workflows/services/scheduled-workflow.service";
import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database";
import {
  checkRedisHealth,
} from "./config/redis";
import {
  createQueues,
} from "./modules/jobs/queues/queues";
import {
  createJobProducer,
} from "./modules/jobs/producers/job.producer";
import {
  createNotificationWorker,
} from "./modules/jobs/workers/notification.worker";
import {
  createReminderWorker,
} from "./modules/jobs/workers/reminder.worker";
import {
  createAnalyticsWorker,
} from "./modules/jobs/workers/analytics.worker";
import {
  getAnalyticsConfig,
} from "./modules/jobs/clients/analytics.client";
import {
  createOutboxDispatcher,
} from "./modules/outbox/services/outbox.dispatcher";
import {
  createDeadLetterService,
} from "./modules/jobs/services/dead-letter.service";
async function main(): Promise<void> {
  let queues:
    | ReturnType<typeof createQueues>
    | undefined;
  let notificationWorker:
    | ReturnType<typeof createNotificationWorker>
    | undefined;
  let reminderWorker:
    | ReturnType<typeof createReminderWorker>
    | undefined;
  let analyticsWorker:
    | ReturnType<typeof createAnalyticsWorker>
    | undefined;
  let dispatcher:
    | ReturnType<typeof createOutboxDispatcher>
    | undefined;
  let deadLetterService:
    | ReturnType<typeof createDeadLetterService>
    | undefined;
  let scheduledWorkflowService:
    | ReturnType<typeof createScheduledWorkflowService>
    | undefined;
  let attachmentRecoveryService:
    | ReturnType<typeof createAttachmentRecoveryService>
    | undefined;
  let shuttingDown = false;
  async function shutdown(
    exitCode = 0
  ): Promise<void> {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log("Worker shutdown started.");
    const timeout = setTimeout(() => {
      console.error("Worker shutdown timed out.");
      process.exit(1);
    }, 30000);
    try {
      const serviceResults =
        await Promise.allSettled([
          dispatcher?.stop(),
          deadLetterService?.stop(),
          scheduledWorkflowService?.stop(),
          attachmentRecoveryService?.stop(),
        ]);
      const workerResults =
        await Promise.allSettled([
          notificationWorker?.close(),
          reminderWorker?.close(),
          analyticsWorker?.close(),
        ]);
      if (
        [...serviceResults, ...workerResults].some(
          (result) => result.status === "rejected"
        )
      ) {
        exitCode = 1;
      }
      await queues?.close();
    } catch {
      exitCode = 1;
    } finally {
      try {
        await disconnectDatabase();
      } catch {
        exitCode = 1;
      }
      clearTimeout(timeout);
      process.exitCode = exitCode;
      console.log("Worker shutdown completed.");
    }
  }
  const startupTimeout = setTimeout(() => {
    console.error("Worker startup timed out.");
    process.exit(1);
  }, 20000);
  try {
    getAnalyticsConfig();
    console.log("Analytics configuration validated.");
    await connectDatabase();
    if (!(await checkRedisHealth())) {
      throw new Error("REDIS_UNAVAILABLE");
    }
    console.log("Redis connectivity verified.");
    queues = createQueues();
    await queues.waitUntilReady();
    console.log("BullMQ queues initialized.");
    const producer = createJobProducer(queues);
    notificationWorker = createNotificationWorker();
    reminderWorker = createReminderWorker();
    analyticsWorker = createAnalyticsWorker();
    await Promise.all([
      notificationWorker.waitUntilReady(),
      reminderWorker.waitUntilReady(),
      analyticsWorker.waitUntilReady(),
    ]);
    console.log("Notification worker ready.");
    console.log("Reminder worker ready.");
    console.log("Analytics worker ready.");
    dispatcher = createOutboxDispatcher(producer);
    deadLetterService =
      createDeadLetterService(queues);
    dispatcher.start();
    deadLetterService.start();
    scheduledWorkflowService =
      createScheduledWorkflowService();
    scheduledWorkflowService.start();
    attachmentRecoveryService =
      createAttachmentRecoveryService();
    attachmentRecoveryService.start();
    console.log("Attachment recovery service started.");
    process.once("SIGINT", () => {
      void shutdown();
    });
    process.once("SIGTERM", () => {
      void shutdown();
    });
    console.log("WorkSphere workers started.");
  } catch {
    console.error("Worker startup failed.");
    await shutdown(1);
  } finally {
    clearTimeout(startupTimeout);
  }
}
void main();

