import type {
  OrganizationRole,
} from "@/types/auth.types";

export const ROLE_DASHBOARD_PATHS = Object.freeze({
  ORGANIZATION_OWNER: "/organization/dashboard",
  PROJECT_MANAGER: "/manager/dashboard",
  TEAM_MEMBER: "/member/dashboard",
  AUDITOR: "/auditor/dashboard",
} satisfies Record<OrganizationRole, string>);

export const ROLE_LABELS = Object.freeze({
  ORGANIZATION_OWNER: "Organization Owner",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Team Member",
  AUDITOR: "Auditor",
} satisfies Record<OrganizationRole, string>);

export function getDashboardPath(
  role: OrganizationRole
): string {
  return ROLE_DASHBOARD_PATHS[role];
}