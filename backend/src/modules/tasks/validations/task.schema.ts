import { z } from "zod";
export const taskStatusSchema = z.enum([
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "BLOCKED",
  "COMPLETED",
  "CANCELLED",
]);
export const taskPrioritySchema = z.enum([
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);
export const createTaskSchema = z.strictObject({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(10000)
    .nullable().optional(),
  priority: taskPrioritySchema.default("MEDIUM"),
  milestoneId: z.uuid().nullable().optional(),
  parentTaskId: z.uuid().nullable().optional(),
  assigneeMembershipId: z.uuid().nullable().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
});
export const updateTaskSchema = z.strictObject({
  version: z.number().int().positive().max(2147483646),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(10000)
    .nullable().optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  milestoneId: z.uuid().nullable().optional(),
  assigneeMembershipId: z.uuid().nullable().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
}).refine(
  (data) => Object.keys(data).some(
    (key) => key !== "version"
  ),
  "At least one update field is required"
);
export const taskListSchema = z.strictObject({
  page: z.coerce.number().int().min(1)
    .max(10000).default(1),
  limit: z.coerce.number().int().min(1)
    .max(100).default(20),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  assigneeMembershipId: z.uuid().optional(),
  milestoneId: z.uuid().optional(),
  parentTaskId: z.uuid().optional(),
  search: z.string().trim().min(1).max(200).optional(),
});
export const idempotencyKeySchema = z.string()
  .trim()
  .min(8)
  .max(255)
  .regex(/^[A-Za-z0-9._-]+$/);
export type CreateTaskInput =
  z.infer<typeof createTaskSchema>;
export type UpdateTaskInput =
  z.infer<typeof updateTaskSchema>;
export type TaskListInput =
  z.infer<typeof taskListSchema>;
