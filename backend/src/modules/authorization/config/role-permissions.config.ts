import { OrganizationRole } from "../../../generated/prisma/enums";
import { PERMISSIONS } from "./permissions.config";
import type { Permission } from "./permissions.config";

const P = PERMISSIONS;

export const ROLE_PERMISSIONS: Readonly<
  Record<OrganizationRole, readonly Permission[]>
> = Object.freeze({

  [OrganizationRole.ORGANIZATION_OWNER]:
    Object.freeze(Object.values(P)),

  [OrganizationRole.PROJECT_MANAGER]:
    Object.freeze([
      P.ORGANIZATION_READ,
      P.TEAM_READ,
      P.PROJECT_READ,
      P.PROJECT_CREATE,
      P.PROJECT_UPDATE,
      P.MILESTONE_READ,
      P.MILESTONE_MANAGE,
      P.TASK_READ,
      P.TASK_CREATE,
      P.TASK_UPDATE,
      P.COMMENT_READ,
      P.COMMENT_CREATE,
      P.ATTACHMENT_READ,
      P.ATTACHMENT_CREATE,
      P.ACTIVITY_READ,
      P.WORKFLOW_READ,
      P.WORKFLOW_MANAGE,
      P.ANALYTICS_READ,
      P.NOTIFICATION_READ,
    ]),

  [OrganizationRole.TEAM_MEMBER]:
    Object.freeze([
      P.ORGANIZATION_READ,
      P.TEAM_READ,
      P.PROJECT_READ,
      P.MILESTONE_READ,
      P.TASK_READ,
      P.TASK_UPDATE,
      P.COMMENT_READ,
      P.COMMENT_CREATE,
      P.ATTACHMENT_READ,
      P.ATTACHMENT_CREATE,
      P.ACTIVITY_READ,
      P.NOTIFICATION_READ,
    ]),

  [OrganizationRole.AUDITOR]:
    Object.freeze([
      P.ORGANIZATION_READ,
      P.TEAM_READ,
      P.PROJECT_READ,
      P.MILESTONE_READ,
      P.TASK_READ,
      P.COMMENT_READ,
      P.ATTACHMENT_READ,
      P.ACTIVITY_READ,
      P.WORKFLOW_READ,
      P.ANALYTICS_READ,
      P.AUDIT_READ,
    ]),
});