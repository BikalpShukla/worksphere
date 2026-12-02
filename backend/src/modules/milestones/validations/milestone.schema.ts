import { z } from "zod";
export const milestoneStatusSchema = z.enum([
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);
export const createMilestoneSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000)
    .nullable().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date(),
});
export const updateMilestoneSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000)
    .nullable().optional(),
  status: milestoneStatusSchema.optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);
export type CreateMilestoneInput =
  z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput =
  z.infer<typeof updateMilestoneSchema>;
