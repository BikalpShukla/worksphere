import { z } from "zod";
export const paginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export function responseSchema<T>(schema: z.ZodType<T>) {
  return z.object({
    success: z.literal(true),
    data: schema,
  });
}
export function paginatedSchema<T>(schema: z.ZodType<T>) {
  return z.object({
    items: z.array(schema),
    pagination: paginationSchema,
  });
}
export const organizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  isActive: z.boolean(),
});
export const projectStatusSchema = z.enum([
  "PLANNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
  "ARCHIVED",
]);
export const projectSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  key: z.string(),
  description: z.string().nullable(),
  status: projectStatusSchema,
});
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
export const taskSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  projectId: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  version: z.number().int().positive(),
  parentTaskId: z.uuid().nullable(),
  milestoneId: z.uuid().nullable(),
  assigneeMembershipId: z.uuid().nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
});
export const createTaskSchema = z.strictObject({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(10000).nullable().optional(),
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
  description: z.string().trim().max(10000).nullable().optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  milestoneId: z.uuid().nullable().optional(),
  assigneeMembershipId: z.uuid().nullable().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
}).refine(
  data => Object.entries(data).some(
    ([key, value]) => key !== "version" && value !== undefined
  ),
  "At least one update field is required"
);export type Organization = z.infer<typeof organizationSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Task = z.infer<typeof taskSchema>;
export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

export const createOrganizationSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().toLowerCase()
    .min(2).max(150)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(5000).optional(),
});
export const updateOrganizationSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
}).refine(
  data => Object.values(data).some(value => value !== undefined),
  "At least one field is required"
);
export const createProjectSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  key: z.string().trim().toUpperCase()
    .min(2).max(20)
    .regex(/^[A-Z][A-Z0-9_-]*$/),
  description: z.string().trim().max(10000).nullable().optional(),
  teamId: z.uuid().nullable().optional(),
  managerMembershipId: z.uuid().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
});
export const updateProjectSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(10000).nullable().optional(),
  status: projectStatusSchema.optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
}).refine(
  data => Object.values(data).some(value => value !== undefined),
  "At least one field is required"
);
export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>;
export type CreateProjectInput = z.input<typeof createProjectSchema>;
export type UpdateProjectInput = z.input<typeof updateProjectSchema>;
export type ProjectStatus = z.infer<typeof projectStatusSchema>;
export const teamSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  _count: z.object({
    members: z.number().int().nonnegative(),
    projects: z.number().int().nonnegative(),
  }).optional(),
});
export const createTeamSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
});
export const updateTeamSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(
  data => Object.values(data).some(value => value !== undefined),
  "At least one field is required"
);
export const milestoneStatusSchema = z.enum([
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);
export const milestoneSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  status: milestoneStatusSchema,
  startDate: z.string().nullable(),
  dueDate: z.string(),
  _count: z.object({
    tasks: z.number().int().nonnegative(),
  }).optional(),
});
export const createMilestoneSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).nullable().optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date(),
});
export const updateMilestoneSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  status: milestoneStatusSchema.optional(),
  startDate: z.iso.date().nullable().optional(),
  dueDate: z.iso.date().optional(),
}).refine(
  data => Object.values(data).some(value => value !== undefined),
  "At least one field is required"
);
export type Team = z.infer<typeof teamSchema>;
export type Milestone = z.infer<typeof milestoneSchema>;
export type CreateTeamInput = z.input<typeof createTeamSchema>;
export type UpdateTeamInput = z.input<typeof updateTeamSchema>;
export type CreateMilestoneInput = z.input<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.input<typeof updateMilestoneSchema>;
export const invitationRoleSchema = z.enum([
  "PROJECT_MANAGER",
  "TEAM_MEMBER",
  "AUDITOR",
]);
export const invitationStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "REVOKED",
  "EXPIRED",
]);
export const invitationSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  email: z.email(),
  role: invitationRoleSchema,
  status: invitationStatusSchema,
  expiresAt: z.string(),
  acceptedAt: z.string().nullable(),
  createdAt: z.string(),
});
export const createInvitationSchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(255),
  role: invitationRoleSchema,
});
export const acceptInvitationSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
export const projectMemberSchema = z.object({
  id: z.uuid(),
  membershipId: z.uuid(),
});
export type Invitation = z.infer<typeof invitationSchema>;
export type CreateInvitationInput = z.input<typeof createInvitationSchema>;
export type ProjectMember = z.infer<typeof projectMemberSchema>;
export const commentSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  taskId: z.uuid(),
  authorMembershipId: z.uuid(),
  content: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const createCommentSchema = z.strictObject({
  content: z.string().trim().min(1).max(10000),
});
export const attachmentSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  taskId: z.uuid(),
  uploadedByMembershipId: z.uuid(),
  fileName: z.string(),
  mimeType: z.string(),
  fileSize: z.number().int().nonnegative(),
  checksum: z.string(),
  status: z.literal("AVAILABLE"),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const activitySchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  projectId: z.uuid().nullable(),
  taskId: z.uuid().nullable(),
  actorMembershipId: z.uuid().nullable(),
  eventType: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  createdAt: z.string(),
});
export const ALLOWED_ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "text/csv",
] as const;
export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
export const paginationInputSchema = z.strictObject({
  page: z.number().int().min(1).max(10000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
export const idempotencyKeySchema = z.string()
  .trim()
  .min(8)
  .max(255)
  .regex(/^[A-Za-z0-9._-]+$/);
export type Comment = z.infer<typeof commentSchema>;
export type Attachment = z.infer<typeof attachmentSchema>;
export type Activity = z.infer<typeof activitySchema>;
export type CreateCommentInput = z.input<typeof createCommentSchema>;
export type PaginationInput = z.input<typeof paginationInputSchema>;
export const notificationSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  title: z.string(),
  message: z.string(),
  activityEventId: z.uuid().nullable(),
  workflowRuleId: z.uuid().nullable(),
  sentAt: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export const notificationListSchema = z.object({
  items: z.array(notificationSchema),
  pagination: paginationSchema,
  unreadCount: z.number().int().nonnegative(),
});
export const notificationFiltersSchema =
  paginationInputSchema.extend({
    unreadOnly: z.boolean().optional(),
  });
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
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
});
export const workflowActionsSchema = z.array(
  z.strictObject({
    type: z.literal("SEND_NOTIFICATION"),
    recipient: z.enum(["ASSIGNEE", "CREATOR"]),
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(2000),
  })
).min(1).max(5);
export const workflowSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  triggerType: workflowTriggerSchema,
  conditions: workflowConditionsSchema,
  actions: workflowActionsSchema,
  isActive: z.boolean(),
  version: z.number().int().positive(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const createWorkflowSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).optional(),
  triggerType: workflowTriggerSchema,
  conditions: workflowConditionsSchema,
  actions: workflowActionsSchema,
  isActive: z.boolean().default(true),
});
export const updateWorkflowSchema = z.strictObject({
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(5000).optional(),
  triggerType: workflowTriggerSchema.optional(),
  conditions: workflowConditionsSchema.optional(),
  actions: workflowActionsSchema.optional(),
  isActive: z.boolean().optional(),
  version: z.number().int().positive().max(2147483646),
}).refine(
  data => Object.entries(data).some(
    ([key, value]) => key !== "version" && value !== undefined
  ),
  "At least one field must be updated"
);
export type Notification = z.infer<typeof notificationSchema>;
export type NotificationFilters = z.input<typeof notificationFiltersSchema>;
export type Workflow = z.infer<typeof workflowSchema>;
export type CreateWorkflowInput = z.input<typeof createWorkflowSchema>;
export type UpdateWorkflowInput = z.input<typeof updateWorkflowSchema>;
export const analyticsReportSchema = z.enum([
  "project-health",
  "workload",
  "cycle-time",
  "delivery",
]);
export const analyticsResponseSchema = z.object({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  report: analyticsReportSchema,
  generatedAt: z.iso.datetime(),
  results: z.record(z.string(), z.json()),
});
export const auditOutcomeSchema = z.enum([
  "SUCCESS",
  "FAILURE",
  "DENIED",
]);
export const auditEventSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid().nullable(),
  actorUserId: z.uuid().nullable(),
  actorMembershipId: z.uuid().nullable(),
  action: z.string(),
  resourceType: z.string().nullable(),
  resourceId: z.uuid().nullable(),
  outcome: auditOutcomeSchema,
  requestId: z.string().nullable(),
  createdAt: z.string(),
});
export const auditFiltersSchema =
  paginationInputSchema.extend({
    action: z.string().trim().min(1).max(100).optional(),
    outcome: auditOutcomeSchema.optional(),
    actorUserId: z.uuid().optional(),
  });
export type AnalyticsReport = z.infer<typeof analyticsReportSchema>;
export type AnalyticsResponse = z.infer<typeof analyticsResponseSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type AuditFilters = z.input<typeof auditFiltersSchema>;
export type AuditOutcome = z.infer<typeof auditOutcomeSchema>;
