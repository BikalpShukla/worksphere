import type {
  Prisma,
} from "../../../generated/prisma/client";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
interface ProjectEventInput {
  organizationId: string;
  projectId: string;
  entityId: string;
  eventKey: string;
  eventType:
    | "task.created"
    | "task.updated"
    | "task.deleted"
    | "project.updated"
    | "analytics.updated";
}
export async function enqueueRealtimeEvent(
  tx: Prisma.TransactionClient,
  input: ProjectEventInput
) {
  return createOutboxEvent(tx, {
    organizationId: input.organizationId,
    eventKey: `realtime-${input.eventKey}`,
    aggregateType: "project",
    aggregateId: input.projectId,
    payload: {
      eventType: "realtime.requested",
      realtimeEventType: input.eventType,
      projectId: input.projectId,
      entityId: input.entityId,
      occurredAt: new Date().toISOString(),
    },
  });
}
