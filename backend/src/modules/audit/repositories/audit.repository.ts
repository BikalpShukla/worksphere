import { prisma } from "../../../config/database";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  AuditListInput,
} from "../validations/audit.schema";
export async function listAuditEvents(
  organizationId: string,
  input: AuditListInput
) {
  const where: Prisma.AuditEventWhereInput = {
    organizationId,
    ...(input.action
      ? { action: input.action }
      : {}),
    ...(input.outcome
      ? { outcome: input.outcome }
      : {}),
    ...(input.actorUserId
      ? { actorUserId: input.actorUserId }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.auditEvent.findMany({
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
        actorUserId: true,
        actorMembershipId: true,
        action: true,
        resourceType: true,
        resourceId: true,
        outcome: true,
        requestId: true,
        createdAt: true,
      },
    }),
    prisma.auditEvent.count({ where }),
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
