"use client";
import { AnalyticsPanel } from "@/features/analytics/AnalyticsPanel";
import { WorkflowsPanel } from "@/features/workflows/WorkflowsPanel";
import { ProjectActivityPanel } from "@/features/activity/ActivityPanels";
import ProjectRealtimeStatus from "@/components/realtime/ProjectRealtimeStatus";
import { MilestonesPanel } from "@/features/milestones/MilestonesPanel";
import { ProjectMembersPanel } from "@/features/projects/ProjectMembersPanel";
import { TasksPanel } from "@/features/tasks/TasksPanel";
import Link from "next/link";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { useProject } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { errorMessage } from "@/components/business/form-styles";
function ProjectContent({
  organizationId,
  projectId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  workspace: string;
}) {
  const project = useProject(organizationId, projectId);
  const tasks = useTasks(organizationId, projectId, {
    page: 1,
    limit: 1,
  });
  if (project.isPending) {
    return <LoadingState />;
  }
  if (project.isError || !project.data) {
    return (
      <ErrorState
        message={errorMessage(project.error)}
        onRetry={() => void project.refetch()}
      />
    );
  }
  return (
    <div className="ws-project-details space-y-8">
      <Link
        href={`/${workspace}/projects`}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        All projects
      </Link>
      <PageHeader
        eyebrow={project.data.key}
        title={project.data.name}
        description={project.data.description ?? "Project overview"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ProjectRealtimeStatus
              organizationId={organizationId}
              projectId={projectId}
            />
            <StatusBadge status={project.data.status} />
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <MetricCard
          label="Accessible tasks"
          value={tasks.data?.pagination.total ?? "--"}
          icon={<FolderKanban size={22} />}
        />
        <MetricCard
          label="Project key"
          value={project.data.key}
          tone="blue"
        />
      </div>
      {tasks.isError && (
        <ErrorState
          message={errorMessage(tasks.error)}
          onRetry={() => void tasks.refetch()}
        />
      )}
      <SectionCard title="Project overview">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">
          {project.data.description || "No description provided."}
        </p>
      </SectionCard>
      <MilestonesPanel
        organizationId={organizationId}
        projectId={projectId}
        workspace={workspace}
      />
      <ProjectMembersPanel
        organizationId={organizationId}
        projectId={projectId}
        workspace={workspace}
      />
      <TasksPanel
        organizationId={organizationId}
        projectId={projectId}
        workspace={workspace}
      />
            {(workspace === "organization" || workspace === "manager" || workspace === "auditor") && (
        <WorkflowsPanel
          organizationId={organizationId}
          projectId={projectId}
          workspace={workspace}
        />
      )}      <AnalyticsPanel
        organizationId={organizationId}
        projectId={projectId}
        workspace={workspace}
      />
      <ProjectActivityPanel
        organizationId={organizationId}
        projectId={projectId}
      />
    </div>
  );
}
export function ProjectDetails({
  projectId,
  workspace,
}: {
  projectId: string;
  workspace: string;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return <ErrorState message="Select an organization first." />;
  }
  return (
    <ProjectContent
      key={`${organizationId}:${projectId}`}
      organizationId={organizationId}
      projectId={projectId}
      workspace={workspace}
    />
  );
}
