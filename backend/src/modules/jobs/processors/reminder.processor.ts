import {
  enqueueEmailNotification,
} from "../../email/services/email-outbox.service";
import { UnrecoverableError } from "bullmq";

import { prisma } from "../../../config/database";

import {
  reminderJobSchema,
} from "../types/job.types";

export async function processReminder(
  input: unknown
): Promise<void> {
  const parsed =
    reminderJobSchema.safeParse(input);

  if (!parsed.success) {
    throw new UnrecoverableError(
      "INVALID_REMINDER_JOB"
    );
  }

  const data = parsed.data;

  if (Date.parse(data.scheduledAt) > Date.now()) {
    throw new Error("REMINDER_NOT_DUE");
  }

  await prisma.$transaction(
    async (transaction) => {
      const task = await transaction.task.findFirst({
        where: {
          id: data.taskId,
          organizationId: data.organizationId,
          projectId: data.projectId,
        },

        include: {
          assignee: true,
          organization: true,
        },
      });

      if (!task) {
        return;
      }

      if (task.version !== data.taskVersion) {
        return;
      }

      if (
        task.status === "COMPLETED" ||
        task.status === "CANCELLED"
      ) {
        return;
      }

      if (
        !task.organization.isActive ||
        !task.assigneeMembershipId ||
        !task.assignee?.isActive
      ) {
        return;
      }

      const deduplicationKey = [
        "task-reminder",
        task.id,
        task.version,
        new Date(data.scheduledAt).toISOString(),
      ].join("-");

      await transaction.notification.createMany({
        data: [
          {
            organizationId: data.organizationId,

            recipientMembershipId:
              task.assigneeMembershipId,

            type: "TASK_REMINDER",
            channel: "IN_APP",

            title: "Task reminder",

            message: `Reminder for task: ${task.title}`,

            deduplicationKey,

            status: "SENT",

            scheduledAt: new Date(
              data.scheduledAt
            ),

            sentAt: new Date(),
          },
        ],

        skipDuplicates: true,
      });
      await enqueueEmailNotification(transaction, {
        organizationId: data.organizationId,
        recipientMembershipId: task.assigneeMembershipId,
        type: "TASK_REMINDER",
        title: "Task reminder",
        message: `Reminder for task: ${task.title}`,
        eventKey: deduplicationKey,
      });
    },

    {
      isolationLevel: "Serializable",
    }
  );
}
