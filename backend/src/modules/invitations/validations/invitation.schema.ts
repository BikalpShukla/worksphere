import { z } from "zod";
export const createInvitationSchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(255),
  role: z.enum([
    "PROJECT_MANAGER",
    "TEAM_MEMBER",
    "AUDITOR",
  ]),
});
export const acceptInvitationSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
export const invitationIdSchema = z.uuid();
export type CreateInvitationInput =
  z.infer<typeof createInvitationSchema>;
