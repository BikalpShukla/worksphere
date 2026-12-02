export const PERMISSIONS = Object.freeze({
  ORGANIZATION_READ: "organization:read",
  ORGANIZATION_MANAGE: "organization:manage",

  MEMBERSHIP_MANAGE: "membership:manage",
  INVITATION_MANAGE: "invitation:manage",

  TEAM_READ: "team:read",
  TEAM_MANAGE: "team:manage",

  PROJECT_READ: "project:read",
  PROJECT_CREATE: "project:create",
  PROJECT_UPDATE: "project:update",

  MILESTONE_READ: "milestone:read",
  MILESTONE_MANAGE: "milestone:manage",

  TASK_READ: "task:read",
  TASK_CREATE: "task:create",
  TASK_UPDATE: "task:update",

  COMMENT_READ: "comment:read",
  COMMENT_CREATE: "comment:create",

  ATTACHMENT_READ: "attachment:read",
  ATTACHMENT_CREATE: "attachment:create",

  ACTIVITY_READ: "activity:read",

  WORKFLOW_READ: "workflow:read",
  WORKFLOW_MANAGE: "workflow:manage",

  ANALYTICS_READ: "analytics:read",
  AUDIT_READ: "audit:read",

  NOTIFICATION_READ: "notification:read",
} as const);

export type Permission =
  (typeof PERMISSIONS)[keyof typeof PERMISSIONS];