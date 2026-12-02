import {
  enqueueRealtimeEvent,
} from "../../realtime/services/realtime-outbox.service";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  assertActiveActor,
} from "../../projects/repositories/project.repository";
import {
  executeIdempotent,
} from "../../../shared/idempotency/idempotency.util";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
import type {
  CreateCommentInput,
  CommentListInput,
} from "../validations/comment.schema";
export async function listComments(
  tenant: TenantContext,
  taskId: string,
  input: CommentListInput
) {
  const where = {
    organizationId: tenant.organizationId,
    taskId,
    deletedAt: null,
  };
  const [items, total] = await prisma.$transaction([
    prisma.comment.findMany({
      where,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
    }),
    prisma.comment.count({ where }),
  ], {
    isolationLevel: "RepeatableRead",
  });
  return {
    items,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
export function createComment(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  input: CreateCommentInput,
  idempotencyKey: string
) {
  return prisma.$transaction(async (tx) => {
    await assertActiveActor(tx, tenant);
    const task = await tx.task.findFirst({
      where: {
        id: taskId,
        organizationId: tenant.organizationId,
        projectId,
      },
      include: {
        project: {
          include: {
            projectMembers: {
              where: {
                membershipId: tenant.membershipId,
              },
              take: 1,
            },
          },
        },
      },
    });
    if (!task) {
      throw new AppError(
        "Task not found",
        404,
        "TASK_NOT_FOUND"
      );
    }
    const canComment =
      tenant.role === "ORGANIZATION_OWNER" ||
      (
        (
          tenant.role === "PROJECT_MANAGER" ||
          tenant.role === "TEAM_MEMBER"
        ) &&
        (
          task.project.managerMembershipId === tenant.membershipId ||
          task.project.projectMembers.length > 0
        )
      );
    if (!canComment) {
      throw new AppError(
        "Comment access denied",
        403,
        "COMMENT_ACCESS_DENIED"
      );
    }
    return executeIdempotent(tx, tenant, {
      key: idempotencyKey,
      operation: `comment.create.${taskId}`,
      payload: { projectId, taskId, ...input },
      responseStatus: 201,
    }, async () => {
      const comment = await tx.comment.create({
        data: {
          organizationId: tenant.organizationId,
          taskId,
          authorMembershipId: tenant.membershipId,
          content: input.content,
        },
      });
      const snapshot = {
        ...comment,
        deletedAt: null,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: comment.updatedAt.toISOString(),
      };
      const activity = await tx.activityEvent.create({
        data: {
          organizationId: tenant.organizationId,
          projectId,
          taskId,
          actorMembershipId: tenant.membershipId,
          entityType: "comment",
          entityId: comment.id,
          eventType: "comment.created",
          eventKey: randomUUID(),
          newData: {
            commentId: comment.id,
          },
        },
      });
      if (
        task.assigneeMembershipId &&
        task.assigneeMembershipId !== tenant.membershipId
      ) {
        const recipient = await tx.membership.findFirst({
          where: {
            id: task.assigneeMembershipId,
            organizationId: tenant.organizationId,
            isActive: true,
            user: { isActive: true },
          },
        });
        if (recipient) {
          const notification = await tx.notification.create({
            data: {
              organizationId: tenant.organizationId,
              recipientMembershipId: recipient.id,
              activityEventId: activity.id,
              type: "COMMENT_CREATED",
              channel: "IN_APP",
              title: "New task comment",
              message: `A comment was added to ${task.title}`,
              deduplicationKey: `comment-${comment.id}`,
              status: "PENDING",
            },
          });
          await createOutboxEvent(tx, {
            organizationId: tenant.organizationId,
            eventKey: `notification-comment-${comment.id}`,
            aggregateType: "notification",
            aggregateId: notification.id,
            payload: {
              eventType: "notification.requested",
              notificationId: notification.id,
            },
          });
        }
      }
      await enqueueRealtimeEvent(tx, {
        organizationId: tenant.organizationId,
        projectId,
        entityId: taskId,
        eventKey: `comment-${comment.id}`,
        eventType: "task.updated",
      });
      return snapshot;
    });
  }, {
    isolationLevel: "Serializable",
  });
}

