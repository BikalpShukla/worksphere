import { z } from "zod";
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
export interface ProjectSubscription {
  organizationId: string;
  projectId: string;
}
export type SocketResponse =
  | { success: true }
  | { success: false; code: string };
export interface ServerToClientEvents {
  "project:event": (event: RealtimeEvent) => void;
}
export interface ClientToServerEvents {
  "project:subscribe": (
    input: ProjectSubscription,
    callback: (response: SocketResponse) => void
  ) => void;
  "project:unsubscribe": (
    input: ProjectSubscription,
    callback: (response: SocketResponse) => void
  ) => void;
}
