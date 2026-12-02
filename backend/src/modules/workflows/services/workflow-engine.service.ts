import {
  enqueueEmailNotification,
} from "../../email/services/email-outbox.service";
import { createHash } from "node:crypto";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  WorkflowTriggerType,
} from "../../../generated/prisma/enums";
import {
  workflowConditionsSchema,
  workflowActionsSchema,
} from "../validations/workflow.schema";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
interface TaskState {
  id: string;
  organizationId: string;
  projectId: string;
  createdByMembershipId: string;
  assigneeMembershipId: string | null;
  status: string;
  priority: string;
  version: number;
}
function detectTriggers(
  task: TaskState,
  previous?: TaskState
): WorkflowTriggerType[] {
  const triggers: WorkflowTriggerType[] = [];
  if (!previous) {
    triggers.push("TASK_CREATED");
  }
  if (
    task.assigneeMembershipId &&
    task.assigneeMembershipId !==
      previous?.assigneeMembershipId
  ) {
    triggers.push("TASK_ASSIGNED");
  }
  if (
    previous &&
    task.status !== previous.status
  ) {
    triggers.push("TASK_STATUS_CHANGED");
    if (task.status === "COMPLETED") {
      triggers.push("TASK_COMPLETED");
    }
  }
  return triggers;
}
export async function executeTaskWorkflows(
  tx: Prisma.TransactionClient,
  task: TaskState,
  previous?: TaskState,
  forcedTriggers?: WorkflowTriggerType[]
): Promise<void> {
  const triggers =
    forcedTriggers ?? detectTriggers(task, previous);
  if (triggers.length === 0) {
    return;
  }
  const rules = await tx.workflowRule.findMany({
    where: {
      organizationId: task.organizationId,
      projectId: task.projectId,
      isActive: true,
      triggerType: { in: triggers },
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
      console.warn("Invalid workflow rule skipped.");
      continue;
    }

    if (conditions.data.projectStatus) {
      continue;
    }
    if (
      conditions.data.status &&
      conditions.data.status !== task.status
    ) {
      continue;
    }
    if (
      conditions.data.priority &&
      conditions.data.priority !== task.priority
    ) {
      continue;
    }
    for (const [index, action] of actions.data.entries()) {
      const recipientId =
        action.recipient === "ASSIGNEE"
          ? task.assigneeMembershipId
          : task.createdByMembershipId;
      if (!recipientId) {
        continue;
      }
      const recipient = await tx.membership.findFirst({
        where: {
          id: recipientId,
          organizationId: task.organizationId,
          isActive: true,
          user: { isActive: true },
          role: {
            in: [
              "ORGANIZATION_OWNER",
              "PROJECT_MANAGER",
              "TEAM_MEMBER",
            ],
          },
        },
      });
      if (!recipient) {
        continue;
      }
      const project = await tx.project.findFirst({
        where: {
          id: task.projectId,
          organizationId: task.organizationId,
          OR: [
            { managerMembershipId: recipientId },
            {
              projectMembers: {
                some: { membershipId: recipientId },
              },
            },
            ...(recipient.role === "ORGANIZATION_OWNER"
              ? [{ id: task.projectId }]
              : []),
          ],
        },
        select: { id: true },
      });
      if (!project) {
        continue;
      }
      const hash = createHash("sha256")
        .update(JSON.stringify([
          rule.id,
          task.id,
          task.version,
          rule.triggerType,
          recipientId,
          index,
        ]))
        .digest("hex");
      const deduplicationKey = `workflow-${hash}`;
      const inserted = await tx.notification.createMany({
        data: {
          organizationId: task.organizationId,
          recipientMembershipId: recipientId,
          workflowRuleId: rule.id,
          type: "WORKFLOW_NOTIFICATION",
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
            organizationId: task.organizationId,
            recipientMembershipId: recipientId,
            channel: "IN_APP",
            deduplicationKey,
          },
          select: { id: true },
        });
      await createOutboxEvent(tx, {
        organizationId: task.organizationId,
        eventKey: `notification-${deduplicationKey}`,
        aggregateType: "notification",
        aggregateId: notification.id,
        payload: {
          eventType: "notification.requested",
          notificationId: notification.id,
        },
      });
      await enqueueEmailNotification(tx, {
        organizationId: task.organizationId,
        recipientMembershipId: recipientId,
        type: "WORKFLOW_NOTIFICATION",
        title: action.title,
        message: action.message,
        eventKey: deduplicationKey,
      });
    }
  }
}
