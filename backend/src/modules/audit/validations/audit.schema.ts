import { z } from "zod";
export const auditListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().min(1).max(100).optional(),
  outcome: z.enum([
    "SUCCESS",
    "FAILURE",
    "DENIED",
  ]).optional(),
  actorUserId: z.uuid().optional(),
});
export type AuditListInput =
  z.infer<typeof auditListSchema>;
