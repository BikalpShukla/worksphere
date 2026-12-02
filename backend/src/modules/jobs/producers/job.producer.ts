import { createHash } from "node:crypto";
import type {
  WorkSphereQueues,
} from "../queues/queues";
import {
  notificationJobSchema,
  reminderJobSchema,
  analyticsJobSchema,
} from "../types/job.types";
import type {
  NotificationJobData,
  ReminderJobData,
  AnalyticsJobData,
} from "../types/job.types";
import {
  invitationEmailJobSchema,
} from "../processors/invitation-email.processor";
import type {
  InvitationEmailJobData,
} from "../processors/invitation-email.processor";
function createJobId(
  operation: string,
  ...parts: string[]
): string {
  const hash = createHash("sha256")
    .update(JSON.stringify(parts))
    .digest("hex");
  return `${operation}-${hash}`;
}
export function createJobProducer(
  queues: WorkSphereQueues
) {
  async function enqueueNotification(
    input: NotificationJobData
  ) {
    const data = notificationJobSchema.parse(input);
    return queues.notifications.add(
      "send-notification",
      data,
      {
        jobId: createJobId(
          "notification",
          data.organizationId,
          data.notificationId
        ),
      }
    );
  }
  async function enqueueInvitationEmail(
    input: InvitationEmailJobData
  ) {
    const data = invitationEmailJobSchema.parse(input);
    return queues.notifications.add(
      "send-invitation-email",
      data,
      {
        jobId: createJobId(
          "invitation-email",
          data.organizationId,
          data.invitationId,
          data.outboxEventId
        ),
      }
    );
  }
  async function enqueueReminder(
    input: ReminderJobData
  ) {
    const data = reminderJobSchema.parse(input);
    const delay = Math.max(
      0,
      Date.parse(data.scheduledAt) - Date.now()
    );
    return queues.reminders.add(
      "task-reminder",
      data,
      {
        jobId: createJobId(
          "reminder",
          data.organizationId,
          data.taskId,
          String(data.taskVersion),
          data.scheduledAt
        ),
        delay,
      }
    );
  }
  async function enqueueAnalytics(
    input: AnalyticsJobData
  ) {
    const data = analyticsJobSchema.parse(input);
    return queues.analytics.add(
      "refresh-project-analytics",
      data,
      {
        jobId: createJobId(
          "analytics",
          data.organizationId,
          data.projectId,
          data.outboxEventId
        ),
      }
    );
  }
  return {
    enqueueNotification,
    enqueueInvitationEmail,
    enqueueReminder,
    enqueueAnalytics,
  };
}
export type JobProducer =
  ReturnType<typeof createJobProducer>;
