import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/database";
import {
  OUTBOX_EVENT_TYPES,
} from "../types/outbox.types";
const LEASE_DURATION_MS = 60000;
const supportedEvents = Object.values(
  OUTBOX_EVENT_TYPES
);
export async function recoverExpiredOutboxEvents() {
  const expiredBefore = new Date(
    Date.now() - LEASE_DURATION_MS
  );
  return prisma.$executeRaw`
    UPDATE outbox_events
    SET
      status = CASE
        WHEN attempts >= "maxAttempts"
          THEN 'DEAD_LETTER'::"OutboxEventStatus"
        ELSE 'FAILED'::"OutboxEventStatus"
      END,
      "lockedAt" = NULL,
      "lockedBy" = NULL,
      "availableAt" = NOW(),
      "lastError" = 'OUTBOX_LEASE_EXPIRED',
      "updatedAt" = NOW()
    WHERE status = 'PROCESSING'
      AND "lockedAt" <= ${expiredBefore}
      AND "eventType" IN (
        'notification.requested',
        'reminder.requested',
        'analytics.requested',
        'realtime.requested',
        'invitation.email.requested'
      )
  `;
}
export async function claimNextOutboxEvent(
  workerId: string
) {
  const now = new Date();
  const candidates = await prisma.outboxEvent.findMany({
    where: {
      status: {
        in: ["PENDING", "FAILED"],
      },
      eventType: {
        in: supportedEvents,
      },
      availableAt: {
        lte: now,
      },
    },
    orderBy: [
      { createdAt: "asc" },
      { id: "asc" },
    ],
    take: 20,
  });
  for (const candidate of candidates) {
    if (candidate.attempts >= candidate.maxAttempts) {
      await prisma.outboxEvent.updateMany({
        where: {
          id: candidate.id,
          organizationId: candidate.organizationId,
          status: candidate.status,
          attempts: candidate.attempts,
        },
        data: {
          status: "DEAD_LETTER",
          lastError: "OUTBOX_ATTEMPTS_EXHAUSTED",
          lockedAt: null,
          lockedBy: null,
        },
      });
      continue;
    }
    const lockToken = `${workerId}-${randomUUID()}`;
    const claimed = await prisma.outboxEvent.updateMany({
      where: {
        id: candidate.id,
        organizationId: candidate.organizationId,
        status: candidate.status,
        attempts: candidate.attempts,
        availableAt: {
          lte: now,
        },
      },
      data: {
        status: "PROCESSING",
        attempts: {
          increment: 1,
        },
        lockedAt: now,
        lockedBy: lockToken,
      },
    });
    if (claimed.count === 1) {
      return {
        ...candidate,
        attempts: candidate.attempts + 1,
        lockToken,
      };
    }
  }
  return null;
}
export type ClaimedOutboxEvent = NonNullable<
  Awaited<ReturnType<typeof claimNextOutboxEvent>>
>;
export async function markOutboxProcessed(
  event: ClaimedOutboxEvent
) {
  const result = await prisma.outboxEvent.updateMany({
    where: {
      id: event.id,
      organizationId: event.organizationId,
      status: "PROCESSING",
      lockedBy: event.lockToken,
    },
    data: {
      status: "PROCESSED",
      processedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      lastError: null,
    },
  });
  return result.count === 1;
}
export async function markOutboxFailed(
  event: ClaimedOutboxEvent,
  failureCode: string,
  permanent = false
) {
  const exhausted =
    permanent || event.attempts >= event.maxAttempts;
  const retryDelay = Math.min(
    1000 * 2 ** Math.min(event.attempts - 1, 10),
    60000
  );
  return prisma.outboxEvent.updateMany({
    where: {
      id: event.id,
      organizationId: event.organizationId,
      status: "PROCESSING",
      lockedBy: event.lockToken,
    },
    data: {
      status: exhausted ? "DEAD_LETTER" : "FAILED",
      availableAt: new Date(
        Date.now() + retryDelay
      ),
      lockedAt: null,
      lockedBy: null,
      lastError: failureCode,
    },
  });
}
