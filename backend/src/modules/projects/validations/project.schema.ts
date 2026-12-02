import { z } from "zod";
export const projectStatusSchema = z.enum([
  "PLANNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
  "ARCHIVED",
]);
export const createProjectSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  key: z.string().trim().toUpperCase()
    .min(2).max(20)
    .regex(/^[A-Z][A-Z0-9_-]*$/),
  description: z.string().trim().max(5000)
    .nullable().optional(),
  teamId: z.uuid().nullable().optional(),
  managerMembershipId: z.uuid().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
});
export const updateProjectSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000)
    .nullable().optional(),
  status: projectStatusSchema.optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);
export const projectMemberSchema = z.strictObject({
  membershipId: z.uuid(),
});
export const projectListSchema = z.strictObject({
  page: z.coerce.number().int().min(1)
    .max(10000).default(1),
  limit: z.coerce.number().int().min(1)
    .max(100).default(20),
  status: projectStatusSchema.optional(),
});
export type CreateProjectInput =
  z.infer<typeof createProjectSchema>;
export type UpdateProjectInput =
  z.infer<typeof updateProjectSchema>;
export type ProjectListInput =
  z.infer<typeof projectListSchema>;
