import { z } from "zod";
export const createTeamSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
});
export const updateTeamSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim()
    .max(5000).nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);
export const addTeamMemberSchema = z.strictObject({
  membershipId: z.uuid(),
});
export type CreateTeamInput =
  z.infer<typeof createTeamSchema>;
export type UpdateTeamInput =
  z.infer<typeof updateTeamSchema>;
