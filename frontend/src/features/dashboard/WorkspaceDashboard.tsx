"use client";
import { useAppSelector } from "@/store/hooks";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { DashboardQuickLinks } from "./DashboardQuickLinks";
import { ProjectOverview } from "./ProjectOverview";
import { NotificationSummary } from "./NotificationSummary";
import { AuditSummary } from "./AuditSummary";
import { MemberTasksOverview } from "./MemberTasksOverview";
type Workspace =
  | "organization"
  | "manager"
  | "member"
  | "auditor";
const configurations = {
  organization: {
    title: "Organization Owner Dashboard",
    description:
      "Manage your organization, teams, projects and security.",
  },
  manager: {
    title: "Project Manager Dashboard",
    description:
      "Monitor your projects and coordinate project delivery.",
  },
  member: {
    title: "Team Member Dashboard",
    description:
      "Track your assigned work and project updates.",
  },
  auditor: {
    title: "Auditor Dashboard",
    description:
      "Review project information and organization audit records.",
  },
};
function DashboardContent({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: Workspace;
}) {
  const configuration = configurations[workspace];
  const links = [
    {
      title: "Projects",
      description: "Browse accessible projects and their progress.",
      href: `/${workspace}/projects`,
    },
    ...(workspace === "organization"
      ? [
          {
            title: "Teams",
            description: "Manage organization teams.",
            href: "/organization/teams",
          },
          {
            title: "Invitations",
            description: "Manage workspace invitations.",
            href: "/organization/invitations",
          },
          {
            title: "Organization settings",
            description: "Manage organization information.",
            href: "/organization/settings",
          },
        ]
      : []),
    ...(workspace !== "auditor"
      ? [
          {
            title: "Notifications",
            description: "Review your workspace updates.",
            href: `/${workspace}/notifications`,
          },
        ]
      : []),
    ...(workspace === "organization" ||
    workspace === "auditor"
      ? [
          {
            title: "Audit logs",
            description: "Review security and operational records.",
            href: `/${workspace}/audit-logs`,
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace overview"
        title={configuration.title}
        description={configuration.description}
      />
      {workspace === "auditor" && (
        <p
          role="note"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"
        >
          Auditor access is read-only.
        </p>
      )}
      <ProjectOverview
        organizationId={organizationId}
        workspace={workspace}
      />
      {workspace === "member" && (
        <MemberTasksOverview
          organizationId={organizationId}
        />
      )}
      <NotificationSummary
        organizationId={organizationId}
        workspace={workspace}
      />
      <AuditSummary
        organizationId={organizationId}
        workspace={workspace}
      />
      <DashboardQuickLinks links={links} />
    </div>
  );
}
export function WorkspaceDashboard({
  workspace,
}: {
  workspace: Workspace;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Select an organization to open your dashboard."
      />
    );
  }
  return (
    <DashboardContent
      key={`${organizationId}:${workspace}`}
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
