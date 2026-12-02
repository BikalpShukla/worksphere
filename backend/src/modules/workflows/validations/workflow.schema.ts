import { z } from "zod";
export const workflowTriggerSchema = z.enum([
  "TASK_CREATED",
  "TASK_STATUS_CHANGED",
  "TASK_ASSIGNED",
  "TASK_COMPLETED",
  "TASK_DUE_SOON",
  "TASK_OVERDUE",
  "PROJECT_STATUS_CHANGED",
]);
export const workflowConditionsSchema = z.strictObject({
  projectStatus: z.enum([
    "PLANNED",
    "IN_PROGRESS",
    "ON_HOLD",
    "COMPLETED",
    "CANCELLED",
    "ARCHIVED",
  ]).optional(),
  status: z.enum([
    "TODO",
    "IN_PROGRESS",
    "IN_REVIEW",
    "BLOCKED",
    "COMPLETED",
    "CANCELLED",
  ]).optional(),
  priority: z.enum([
    "LOW",
    "MEDIUM",
    "HIGH",
    "URGENT",
  ]).optional(),
});
export const workflowActionsSchema = z.array(
  z.strictObject({
    type: z.literal("SEND_NOTIFICATION"),
    recipient: z.enum(["ASSIGNEE", "CREATOR"]),
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(2000),
  })
).min(1).max(5);
export const createWorkflowSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).optional(),
  triggerType: workflowTriggerSchema,
  conditions: workflowConditionsSchema,
  actions: workflowActionsSchema,
  isActive: z.boolean().default(true),
});
export const updateWorkflowSchema =
  createWorkflowSchema.partial().extend({
    version: z.number().int().positive(),
  }).refine(
    value => Object.keys(value).length > 1,
    "At least one field must be updated"
  );
export const workflowListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateWorkflowInput =
  z.infer<typeof createWorkflowSchema>;
export type UpdateWorkflowInput =
  z.infer<typeof updateWorkflowSchema>;
export type WorkflowListInput =
  z.infer<typeof workflowListSchema>;
