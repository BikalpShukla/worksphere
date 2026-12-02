import { randomUUID } from "node:crypto";
import type {
  Prisma,
} from "../../generated/prisma/client";
import type {
  TenantContext,
} from "../../modules/authorization/types/tenant-context.types";
import {
  createOutboxEvent,
} from "../../modules/outbox/services/outbox.service";
interface ActivityInput {
  projectId: string;
  entityId: string;
  entityType: string;
  eventType: string;
  previousData?: Prisma.InputJsonValue;
  newData?: Prisma.InputJsonValue;
}
export async function recordProjectActivity(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  input: ActivityInput
) {
  const eventKey = randomUUID();
  const activity = await tx.activityEvent.create({
    data: {
      organizationId: tenant.organizationId,
      projectId: input.projectId,
      actorMembershipId: tenant.membershipId,
      entityId: input.entityId,
      entityType: input.entityType,
      eventType: input.eventType,
      eventKey,
      ...(input.previousData !== undefined
        ? { previousData: input.previousData }
        : {}),
      ...(input.newData !== undefined
        ? { newData: input.newData }
        : {}),
    },
  });
  await createOutboxEvent(tx, {
    organizationId: tenant.organizationId,
    eventKey: `analytics-${eventKey}`,
    aggregateType: "project",
    aggregateId: input.projectId,
    payload: {
      eventType: "analytics.requested",
      projectId: input.projectId,
    },
  });
  return activity;
}
