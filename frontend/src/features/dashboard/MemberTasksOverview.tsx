"use client";
import { useState } from "react";
import Link from "next/link";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useMemberships } from "@/hooks/useMemberships";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { EmptyState } from "@/components/feedback/EmptyState";
import {
  fieldClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
function AssignedTaskList({
  organizationId,
  projectId,
  membershipId,
}: {
  organizationId: string;
  projectId: string;
  membershipId: string;
}) {
  const [page, setPage] = useState(1);
  const query = useTasks(
    organizationId,
    projectId,
    { page, limit: 50, assigneeMembershipId: membershipId }
  );
  if (query.isPending) {
    return <LoadingState rows={3} />;
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const tasks = query.data.items.filter(
    task => task.assigneeMembershipId === membershipId
  );
  return (
    <div className="space-y-4">
      {tasks.length === 0 ? (
        <EmptyState
          title="No assigned tasks"
          description="No assigned tasks were found on this page of the selected project."
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {tasks.map(task => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="font-medium text-slate-800">
                  {task.title}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {task.dueDate
                    ? `Due: ${task.dueDate.slice(0, 10)}`
                    : "No deadline"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={task.priority} />
                <StatusBadge status={task.status} />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Task page {page} of{" "}
          {Math.max(1, query.data.pagination.totalPages)}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={page <= 1 || query.isFetching}
            onClick={() => setPage(current => current - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={
              page >= query.data.pagination.totalPages ||
              page >= 10000 ||
              query.isFetching
            }
            onClick={() => setPage(current => current + 1)}
          >
            Next
          </button>
        </div>
      </div>
      <Link
        href={`/member/projects/${projectId}`}
        className="inline-block text-sm font-semibold text-indigo-600 hover:underline"
      >
        Open project task board
      </Link>
    </div>
  );
}
export function MemberTasksOverview({
  organizationId,
}: {
  organizationId: string;
}) {
  const [selectedProjectId, setSelectedProjectId] =
    useState("");
  const projects = useProjects(organizationId, {
    page: 1,
    limit: 100,
  });
  const memberships = useMemberships();
  const membership = memberships.memberships.find(
    item =>
      item.organizationId === organizationId &&
      item.role === "TEAM_MEMBER"
  );
  const projectId =
    projects.data?.items.find(
      project => project.id === selectedProjectId
    )?.id ??
    projects.data?.items[0]?.id ??
    "";
  return (
    <SectionCard
      title="My assigned tasks"
      description="Review your assigned tasks in a selected project."
    >
      {projects.isPending || memberships.isPending ? (
        <LoadingState rows={3} />
      ) : projects.isError || memberships.isError ? (
        <ErrorState
          message={errorMessage(
            projects.error ?? memberships.error
          )}
          onRetry={() => {
            void projects.refetch();
            void memberships.refetch();
          }}
        />
      ) : !membership ? (
        <ErrorState
          title="Membership unavailable"
          message="A valid team member membership is required."
        />
      ) : !projectId ? (
        <EmptyState
          title="No projects available"
          description="Join a project to view your assigned tasks."
        />
      ) : (
        <div className="space-y-5">
          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Select project
            </span>
            <select
              className={fieldClass}
              value={projectId}
              onChange={event =>
                setSelectedProjectId(event.target.value)
              }
            >
              {projects.data?.items.map(project => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
          {(projects.data?.pagination.total ?? 0) > 100 && (
            <p className="text-xs text-slate-500">
              Showing the first 100 projects. Open the projects
              page to access other projects.
            </p>
          )}
          <AssignedTaskList
            key={`${organizationId}:${projectId}:${membership.membershipId}`}
            organizationId={organizationId}
            projectId={projectId}
            membershipId={membership.membershipId}
          />
        </div>
      )}
    </SectionCard>
  );
}
