import type {
  Prisma,
} from "../../../generated/prisma/client";

import {
  createOutboxEventSchema,
} from "../types/outbox.types";

import type {
  CreateOutboxEventInput,
} from "../types/outbox.types";

export async function createOutboxEvent(
  transaction: Prisma.TransactionClient,
  input: CreateOutboxEventInput
) {
  const data = createOutboxEventSchema.parse(input);

  return transaction.outboxEvent.create({
    data: {
      organizationId: data.organizationId,
      eventKey: data.eventKey,
      eventType: data.payload.eventType,
      aggregateType: data.aggregateType,
      aggregateId: data.aggregateId,
      payload: data.payload,
      status: "PENDING",
      attempts: 0,
      maxAttempts: 5,
      availableAt: new Date(),
    },
  });
}