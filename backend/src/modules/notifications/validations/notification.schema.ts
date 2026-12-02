import { z } from "zod";
export const notificationListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z.enum(["true", "false"]).default("false")
    .transform(value => value === "true"),
});
export type NotificationListInput =
  z.infer<typeof notificationListSchema>;
