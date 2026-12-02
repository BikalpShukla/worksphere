import { randomUUID } from "node:crypto";
import type {
  JobProducer,
} from "../../jobs/producers/job.producer";
import {
  createRealtimePublisher,
} from "../../realtime/services/realtime.publisher";
import {
  outboxPayloadSchema,
} from "../types/outbox.types";
import {
  claimNextOutboxEvent,
  markOutboxProcessed,
  markOutboxFailed,
  recoverExpiredOutboxEvents,
} from "../repositories/outbox.repository";
export function createOutboxDispatcher(
  producer: JobProducer
) {
  const workerId = randomUUID();
  let publisher:
    | ReturnType<typeof createRealtimePublisher>
    | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let activeRun: Promise<void> | undefined;
  async function dispatchBatch(): Promise<void> {
    await recoverExpiredOutboxEvents();
    for (let index = 0; index < 20; index++) {
      if (!running) {
        break;
      }
      const event =
        await claimNextOutboxEvent(workerId);
      if (!event) {
        break;
      }
      const parsed = outboxPayloadSchema.safeParse(
        event.payload
      );
      if (
        !parsed.success ||
        parsed.data.eventType !== event.eventType
      ) {
        await markOutboxFailed(
          event,
          "INVALID_OUTBOX_PAYLOAD",
          true
        );
        continue;
      }
      const payload = parsed.data;
      try {
        switch (payload.eventType) {
          case "invitation.email.requested":
            await producer.enqueueInvitationEmail({
              organizationId: event.organizationId,
              invitationId: payload.invitationId,
              outboxEventId: event.id,
            });
            break;
          case "notification.requested":
            await producer.enqueueNotification({
              organizationId: event.organizationId,
              notificationId: payload.notificationId,
            });
            break;
          case "reminder.requested":
            await producer.enqueueReminder({
              organizationId: event.organizationId,
              projectId: payload.projectId,
              taskId: payload.taskId,
              scheduledAt: payload.scheduledAt,
              taskVersion: payload.taskVersion,
            });
            break;
          case "analytics.requested":
            await producer.enqueueAnalytics({
              organizationId: event.organizationId,
              projectId: payload.projectId,
              outboxEventId: event.id,
            });
            break;
          case "realtime.requested":
            publisher ??= createRealtimePublisher();
            await publisher.publish({
              eventId: event.id,
              eventType: payload.realtimeEventType,
              organizationId: event.organizationId,
              projectId: payload.projectId,
              entityId: payload.entityId,
              occurredAt: payload.occurredAt,
            });
            break;
        }
        const processed =
          await markOutboxProcessed(event);
        if (!processed) {
          console.warn("Outbox event lease lost.");
        }
      } catch {
        await markOutboxFailed(
          event,
          "OUTBOX_PUBLISH_FAILED"
        );
      }
    }
  }
  function schedule(): void {
    if (!running) {
      return;
    }
    timer = setTimeout(() => {
      activeRun = dispatchBatch()
        .catch(() => {
          console.error("Outbox dispatch failed.");
        })
        .finally(() => {
          activeRun = undefined;
          schedule();
        });
    }, 1000);
  }
  function start(): void {
    if (running) {
      return;
    }
    running = true;
    schedule();
    console.log("Outbox dispatcher started.");
  }
  async function stop(): Promise<void> {
    running = false;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    await activeRun;
    await publisher?.close();
    publisher = undefined;
    console.log("Outbox dispatcher stopped.");
  }
  return {
    start,
    stop,
  };
}
