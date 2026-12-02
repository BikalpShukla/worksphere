import { prisma } from "../../../config/database";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  ActivityListInput,
} from "../validations/activity.schema";
export async function listActivity(
  organizationId: string,
  projectId: string,
  input: ActivityListInput,
  taskId?: string
) {
  const where: Prisma.ActivityEventWhereInput = {
    organizationId,
    projectId,
    ...(taskId ? { taskId } : {}),
    ...(input.eventType
      ? { eventType: input.eventType }
      : {}),
    ...(input.entityType
      ? { entityType: input.entityType }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.activityEvent.findMany({
      where,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
      select: {
        id: true,
        organizationId: true,
        projectId: true,
        taskId: true,
        actorMembershipId: true,
        eventType: true,
        entityType: true,
        entityId: true,
        createdAt: true,
      },
    }),
    prisma.activityEvent.count({ where }),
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
