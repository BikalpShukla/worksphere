import { z } from "zod";
export const activityListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  eventType: z.string().trim().min(1).max(100).optional(),
  entityType: z.string().trim().min(1).max(50).optional(),
});
export type ActivityListInput =
  z.infer<typeof activityListSchema>;
