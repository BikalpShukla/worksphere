import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import type {
  NotificationListInput,
} from "../validations/notification.schema";
function recipientScope(tenant: TenantContext) {
  return {
    organizationId: tenant.organizationId,
    recipientMembershipId: tenant.membershipId,
    status: "SENT" as const,
    channel: "IN_APP" as const,
  };
}
export async function listNotifications(
  tenant: TenantContext,
  input: NotificationListInput
) {
  const where = {
    ...recipientScope(tenant),
    ...(input.unreadOnly ? { readAt: null } : {}),
  };
  const [items, total, unreadCount] =
    await prisma.$transaction([
      prisma.notification.findMany({
        where,
        skip: (input.page - 1) * input.limit,
        take: input.limit,
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          activityEventId: true,
          workflowRuleId: true,
          sentAt: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: {
          ...recipientScope(tenant),
          readAt: null,
        },
      }),
    ], {
      isolationLevel: "RepeatableRead",
    });
  return {
    items,
    unreadCount,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
export async function getUnreadCount(
  tenant: TenantContext
) {
  const count = await prisma.notification.count({
    where: {
      ...recipientScope(tenant),
      readAt: null,
    },
  });
  return { unreadCount: count };
}
export async function markAsRead(
  tenant: TenantContext,
  notificationId: string
) {
  return prisma.$transaction(async (tx) => {
    const where = {
      ...recipientScope(tenant),
      id: notificationId,
    };
    await tx.notification.updateMany({
      where: {
        ...where,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
    const notification =
      await tx.notification.findFirst({
        where,
        select: {
          id: true,
          readAt: true,
        },
      });
    if (!notification) {
      throw new AppError(
        "Notification not found",
        404,
        "NOTIFICATION_NOT_FOUND"
      );
    }
    return notification;
  });
}
export async function markAllAsRead(
  tenant: TenantContext
) {
  const result = await prisma.notification.updateMany({
    where: {
      ...recipientScope(tenant),
      readAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });
  return {
    updatedCount: result.count,
  };
}
