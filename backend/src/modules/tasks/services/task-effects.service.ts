import {
  enqueueEmailNotification,
} from "../../email/services/email-outbox.service";
import {
  enqueueRealtimeEvent,
} from "../../realtime/services/realtime-outbox.service";
import { randomUUID } from "node:crypto";
import type {
  Prisma,
  Task,
} from "../../../generated/prisma/client";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
export function taskSnapshot(
  task: Task
): Prisma.InputJsonObject {
  return {
    ...task,
    startDate: task.startDate?.toISOString() ?? null,
    dueDate: task.dueDate?.toISOString() ?? null,
    completedAt: task.completedAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}
export async function recordTaskEffects(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  task: Task,
  previous?: Task
) {
  const eventKey = randomUUID();
  const activity = await tx.activityEvent.create({
    data: {
      organizationId: tenant.organizationId,
      projectId: task.projectId,
      taskId: task.id,
      actorMembershipId: tenant.membershipId,
      entityType: "task",
      entityId: task.id,
      eventType: previous
        ? "task.updated"
        : "task.created",
      eventKey,
      newData: taskSnapshot(task),
      ...(previous
        ? { previousData: taskSnapshot(previous) }
        : {}),
    },
  });
  const assignmentChanged =
    task.assigneeMembershipId !==
    (previous?.assigneeMembershipId ?? null);
  const statusChanged =
    previous !== undefined &&
    previous.status !== task.status;
  if (
    task.assigneeMembershipId &&
    task.assigneeMembershipId !== tenant.membershipId &&
    (assignmentChanged || statusChanged)
  ) {
    const notification = await tx.notification.create({
      data: {
        organizationId: tenant.organizationId,
        recipientMembershipId: task.assigneeMembershipId,
        activityEventId: activity.id,
        type: assignmentChanged
          ? "TASK_ASSIGNED"
          : "TASK_STATUS_CHANGED",
        channel: "IN_APP",
        title: assignmentChanged
          ? "Task assigned"
          : "Task status updated",
        message: `${task.title}: ${task.status}`,
        deduplicationKey: `task-${task.id}-${task.version}`,
        status: "PENDING",
      },
    });
    await createOutboxEvent(tx, {
      organizationId: tenant.organizationId,
      eventKey: `notification-${eventKey}`,
      aggregateType: "notification",
      aggregateId: notification.id,
      payload: {
        eventType: "notification.requested",
        notificationId: notification.id,
      },
    });
    await enqueueEmailNotification(tx, {
      organizationId: tenant.organizationId,
      recipientMembershipId: task.assigneeMembershipId,
      type: "TASK_NOTIFICATION",
      title: notification.title,
      message: notification.message,
      eventKey,
    });
  }
  if (
    task.assigneeMembershipId &&
    task.dueDate &&
    task.status !== "COMPLETED" &&
    task.status !== "CANCELLED"
  ) {
    const dueAt = task.dueDate.getTime() + 86400000;
    if (dueAt > Date.now()) {
      const scheduledAt = new Date(
        Math.max(Date.now(), dueAt - 86400000)
      ).toISOString();
      await createOutboxEvent(tx, {
        organizationId: tenant.organizationId,
        eventKey: `reminder-${eventKey}`,
        aggregateType: "task",
        aggregateId: task.id,
        payload: {
          eventType: "reminder.requested",
          projectId: task.projectId,
          taskId: task.id,
          scheduledAt,
          taskVersion: task.version,
        },
      });
    }
  }
  await createOutboxEvent(tx, {
    organizationId: tenant.organizationId,
    eventKey: `analytics-${eventKey}`,
    aggregateType: "project",
    aggregateId: task.projectId,
    payload: {
      eventType: "analytics.requested",
      projectId: task.projectId,
    },
  });
  await enqueueRealtimeEvent(tx, {
    organizationId: tenant.organizationId,
    projectId: task.projectId,
    entityId: task.id,
    eventKey,
    eventType: previous
      ? "task.updated"
      : "task.created",
  });
  return activity;
}
