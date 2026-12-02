import type {
  Prisma,
} from "../../../generated/prisma/client";
import {
  createHash,
} from "node:crypto";
import {
  isEmailEnabled,
} from "../config/email.config";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
interface EmailNotificationInput {
  organizationId: string;
  recipientMembershipId: string;
  type: string;
  title: string;
  message: string;
  eventKey: string;
}
export async function enqueueEmailNotification(
  tx: Prisma.TransactionClient,
  input: EmailNotificationInput
): Promise<void> {
  if (!isEmailEnabled()) {
    return;
  }
  const recipient = await tx.membership.findFirst({
    where: {
      id: input.recipientMembershipId,
      organizationId: input.organizationId,
      isActive: true,
      organization: {
        isActive: true,
      },
      user: {
        isActive: true,
        emailVerifiedAt: {
          not: null,
        },
      },
    },
    select: {
      id: true,
    },
  });
  if (!recipient) {
    return;
  }
  const hash = createHash("sha256")
    .update(JSON.stringify([
      input.organizationId,
      input.recipientMembershipId,
      input.eventKey,
      input.type,
    ]))
    .digest("hex");
  const deduplicationKey = `email-${hash}`;
  const inserted = await tx.notification.createMany({
    data: {
      organizationId: input.organizationId,
      recipientMembershipId:
        input.recipientMembershipId,
      type: input.type,
      channel: "EMAIL",
      title: input.title,
      message: input.message,
      deduplicationKey,
      status: "PENDING",
    },
    skipDuplicates: true,
  });
  if (inserted.count === 0) {
    return;
  }
  const notification =
    await tx.notification.findFirstOrThrow({
      where: {
        organizationId: input.organizationId,
        recipientMembershipId:
          input.recipientMembershipId,
        channel: "EMAIL",
        deduplicationKey,
      },
      select: {
        id: true,
      },
    });
  await createOutboxEvent(tx, {
    organizationId: input.organizationId,
    eventKey: `notification-${deduplicationKey}`,
    aggregateType: "notification",
    aggregateId: notification.id,
    payload: {
      eventType: "notification.requested",
      notificationId: notification.id,
    },
  });
}
