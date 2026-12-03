"use client";
import Link from "next/link";
import { ProjectStatusChart } from "./ProjectStatusChart";
import {
  FolderKanban,
  Activity,
  CheckCircle2,
  PauseCircle,
} from "lucide-react";
import { useProjects } from "@/hooks/useProjects";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  errorMessage,
  secondaryButtonClass,
} from "@/components/business/form-styles";
export function ProjectOverview({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  const projects = useProjects(organizationId, {
    page: 1,
    limit: 5,
  });
  const inProgress = useProjects(organizationId, {
    page: 1,
    limit: 1,
    status: "IN_PROGRESS",
  });
  const completed = useProjects(organizationId, {
    page: 1,
    limit: 1,
    status: "COMPLETED",
  });
  const onHold = useProjects(organizationId, {
    page: 1,
    limit: 1,
    status: "ON_HOLD",
  });
  const queries = [
    projects,
    inProgress,
    completed,
    onHold,
  ];
  const pending = queries.some(query => query.isPending);
  const fetching = queries.some(query => query.isFetching);
  const failed = queries.find(query => query.isError);
  function refresh() {
    void Promise.all(
      queries.map(query => query.refetch())
    );
  }
  if (pending) {
    return <LoadingState />;
  }
  if (failed) {
    return (
      <ErrorState
        message={errorMessage(failed.error)}
        onRetry={refresh}
      />
    );
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Accessible projects"
          value={projects.data?.pagination.total ?? "N/A"}
          description="Projects available to your workspace role"
          icon={<FolderKanban size={22} />}
        />
        <MetricCard
          label="In progress"
          value={inProgress.data?.pagination.total ?? "N/A"}
          description="Projects currently in progress"
          icon={<Activity size={22} />}
          tone="blue"
        />
        <MetricCard
          label="Completed"
          value={completed.data?.pagination.total ?? "N/A"}
          description="Successfully completed projects"
          icon={<CheckCircle2 size={22} />}
          tone="emerald"
        />
        <MetricCard
          label="On hold"
          value={onHold.data?.pagination.total ?? "N/A"}
          description="Projects temporarily paused"
          icon={<PauseCircle size={22} />}
          tone="amber"
        />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <SectionCard
        title="Project overview"
        description="Up to five accessible projects."
        actions={
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={fetching}
            onClick={refresh}
          >
            {fetching ? "Refreshing..." : "Refresh projects"}
          </button>
        }
      >
        {!projects.data?.items.length ? (
          <EmptyState
            title="No projects available"
            description="Projects accessible to your account will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {projects.data.items.map(project => (
              <Link
                key={project.id}
                href={`/${workspace}/projects/${project.id}`}
                className="ws-project-row flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-4 transition-colors hover:bg-violet-50"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">
                    {project.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {project.key}
                  </p>
                </div>
                <StatusBadge status={project.status} />
              </Link>
            ))}
          </div>
        )}
        <Link
          href={`/${workspace}/projects`}
          className="mt-4 inline-block text-sm font-semibold text-indigo-600 hover:underline"
        >
          View all projects
        </Link>
      </SectionCard>
        <ProjectStatusChart
          total={projects.data?.pagination.total}
          inProgress={inProgress.data?.pagination.total}
          completed={completed.data?.pagination.total}
          onHold={onHold.data?.pagination.total}
        />
      </div>
    </div>
  );
}
