import { z } from "zod";
export const OUTBOX_EVENT_TYPES = {
  INVITATION_EMAIL_REQUESTED: "invitation.email.requested",
  NOTIFICATION_REQUESTED: "notification.requested",
  REMINDER_REQUESTED: "reminder.requested",
  ANALYTICS_REQUESTED: "analytics.requested",
  REALTIME_REQUESTED: "realtime.requested",
} as const;
export const outboxPayloadSchema =
  z.discriminatedUnion("eventType", [
    z.strictObject({
      eventType: z.literal("invitation.email.requested"),
      invitationId: z.uuid(),
      encryptedToken: z.string().regex(
        /^[a-f0-9]{24}\.[a-f0-9]{32}\.[a-f0-9]{128}$/
      ).optional(),
      deliveryState: z.enum([
        "PROCESSING",
        "SENT",
        "UNCERTAIN",
        "CANCELLED",
      ]).optional(),
    }).refine(value => {
      if (
        value.deliveryState === "SENT" ||
        value.deliveryState === "UNCERTAIN" ||
        value.deliveryState === "CANCELLED"
      ) {
        return value.encryptedToken === undefined;
      }
      return value.encryptedToken !== undefined;
    }),
    z.strictObject({
      eventType: z.literal("notification.requested"),
      notificationId: z.uuid(),
    }),
    z.strictObject({
      eventType: z.literal("reminder.requested"),
      projectId: z.uuid(),
      taskId: z.uuid(),
      scheduledAt: z.iso.datetime(),
      taskVersion: z.number().int().positive(),
    }),
    z.strictObject({
      eventType: z.literal("analytics.requested"),
      projectId: z.uuid(),
    }),
    z.strictObject({
      eventType: z.literal("realtime.requested"),
      realtimeEventType: z.enum([
        "task.created",
        "task.updated",
        "task.deleted",
        "project.updated",
        "analytics.updated",
      ]),
      projectId: z.uuid(),
      entityId: z.uuid(),
      occurredAt: z.iso.datetime(),
    }),
  ]);
export type OutboxPayload =
  z.infer<typeof outboxPayloadSchema>;
export const createOutboxEventSchema = z.strictObject({
  organizationId: z.uuid(),
  eventKey: z.string().trim().min(1).max(255),
  aggregateType: z.string().trim().min(1).max(50),
  aggregateId: z.uuid(),
  payload: outboxPayloadSchema,
});
export type CreateOutboxEventInput =
  z.infer<typeof createOutboxEventSchema>;
