import { z } from "zod";

import type {
  VerifiedAccessToken,
} from "../../auth/types/jwt.types";

export const projectSubscriptionSchema =
  z.strictObject({
    organizationId: z.uuid(),
    projectId: z.uuid(),
  });

export const realtimeEventSchema = z.strictObject({
  eventId: z.uuid(),

  eventType: z.enum([
    "task.created",
    "task.updated",
    "task.deleted",
    "project.updated",
    "analytics.updated",
  ]),

  organizationId: z.uuid(),

  projectId: z.uuid(),

  entityId: z.uuid(),

  occurredAt: z.iso.datetime(),
});

export type RealtimeEvent = z.infer<
  typeof realtimeEventSchema
>;

export type ProjectSubscription = z.infer<
  typeof projectSubscriptionSchema
>;

export type SocketResponse =
  | {
      success: true;
    }
  | {
      success: false;
      code: string;
    };

export interface ClientToServerEvents {
  "project:subscribe": (
    input: unknown,
    callback: (response: SocketResponse) => void
  ) => void;

  "project:unsubscribe": (
    input: unknown,
    callback: (response: SocketResponse) => void
  ) => void;
}

export interface ServerToClientEvents {
  "project:event": (
    event: RealtimeEvent
  ) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  identity: VerifiedAccessToken;

  lastSubscriptionAt: number;

  subscriptionInProgress: boolean;
}