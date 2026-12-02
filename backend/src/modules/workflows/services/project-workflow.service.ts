import {
  enqueueEmailNotification,
} from "../../email/services/email-outbox.service";
import { createHash, randomUUID } from "node:crypto";
import type {
  Prisma,
  Project,
} from "../../../generated/prisma/client";
import {
  workflowConditionsSchema,
  workflowActionsSchema,
} from "../validations/workflow.schema";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
export async function executeProjectWorkflows(
  tx: Prisma.TransactionClient,
  project: Project,
  previous: Project
): Promise<void> {
  if (project.status === previous.status) {
    return;
  }
  const eventId = randomUUID();
  const rules = await tx.workflowRule.findMany({
    where: {
      organizationId: project.organizationId,
      projectId: project.id,
      isActive: true,
      triggerType: "PROJECT_STATUS_CHANGED",
    },
    orderBy: { id: "asc" },
  });
  for (const rule of rules) {
    const conditions =
      workflowConditionsSchema.safeParse(
        rule.conditions
      );
    const actions =
      workflowActionsSchema.safeParse(
        rule.actions
      );
    if (!conditions.success || !actions.success) {
      continue;
    }
    if (
      conditions.data.status ||
      conditions.data.priority
    ) {
      continue;
    }
    if (
      conditions.data.projectStatus &&
      conditions.data.projectStatus !== project.status
    ) {
      continue;
    }
    for (const [index, action] of actions.data.entries()) {
      const recipientId =
        action.recipient === "ASSIGNEE"
          ? project.managerMembershipId
          : project.createdByMembershipId;
      const recipient = await tx.membership.findFirst({
        where: {
          id: recipientId,
          organizationId: project.organizationId,
          isActive: true,
          user: { isActive: true },
          organization: { isActive: true },
          role: {
            in: [
              "ORGANIZATION_OWNER",
              "PROJECT_MANAGER",
            ],
          },
        },
      });
      if (!recipient) {
        continue;
      }
      if (
        recipient.role !== "ORGANIZATION_OWNER" &&
        recipient.id !== project.managerMembershipId
      ) {
        const member = await tx.projectMember.findFirst({
          where: {
            organizationId: project.organizationId,
            projectId: project.id,
            membershipId: recipientId,
          },
          select: { id: true },
        });
        if (!member) {
          continue;
        }
      }
      const hash = createHash("sha256")
        .update(JSON.stringify([
          eventId,
          rule.id,
          project.id,
          recipientId,
          index,
        ]))
        .digest("hex");
      const deduplicationKey =
        `project-workflow-${hash}`;
      const inserted = await tx.notification.createMany({
        data: {
          organizationId: project.organizationId,
          recipientMembershipId: recipientId,
          workflowRuleId: rule.id,
          type: "PROJECT_STATUS_CHANGED",
          channel: "IN_APP",
          title: action.title,
          message: action.message,
          deduplicationKey,
          status: "PENDING",
        },
        skipDuplicates: true,
      });
      if (inserted.count === 0) {
        continue;
      }
      const notification =
        await tx.notification.findFirstOrThrow({
          where: {
            organizationId: project.organizationId,
            recipientMembershipId: recipientId,
            channel: "IN_APP",
            deduplicationKey,
          },
          select: { id: true },
        });
      await createOutboxEvent(tx, {
        organizationId: project.organizationId,
        eventKey: `notification-${deduplicationKey}`,
        aggregateType: "notification",
        aggregateId: notification.id,
        payload: {
          eventType: "notification.requested",
          notificationId: notification.id,
        },
      });
      await enqueueEmailNotification(tx, {
        organizationId: project.organizationId,
        recipientMembershipId: recipientId,
        type: "PROJECT_STATUS_CHANGED",
        title: action.title,
        message: action.message,
        eventKey: deduplicationKey,
      });
    }
  }
}
