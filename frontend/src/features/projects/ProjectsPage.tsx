"use client";
import { useState } from "react";
import Link from "next/link";
import { FolderKanban, Plus, ArrowUpRight, Pencil } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { useProjects } from "@/hooks/useProjects";
import {
  projectStatusSchema,
  type Project,
  type ProjectStatus,
} from "@/types/business.types";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ProjectForm } from "./ProjectForm";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
type WorkspaceRole = "organization" | "manager" | "member" | "auditor";
function ProjectsContent({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: WorkspaceRole;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [editor, setEditor] = useState<Project | "create" | null>(null);
  const canCreate = workspace === "organization";
  const canEdit = workspace === "organization" || workspace === "manager";
  const projects = useProjects(organizationId, {
    page,
    limit: 20,
    status: status || undefined,
  });
  const items = projects.data?.items ?? [];
  const pagination = projects.data?.pagination;
  const filtered = items.filter(project =>
    `${project.name} ${project.key} ${project.description ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Project management"
        title="Projects"
        description="Plan, organize and track your workspace projects."
        actions={canCreate && (
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => setEditor("create")}
            disabled={editor !== null}
          >
            <Plus size={18} aria-hidden="true" />
            Create project
          </button>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Matching projects"
          value={pagination?.total ?? "--"}
          icon={<FolderKanban size={22} />}
        />
        <MetricCard
          label="In progress on this page"
          value={projects.isSuccess
            ? items.filter(item => item.status === "IN_PROGRESS").length
            : "--"}
          tone="blue"
        />
        <MetricCard
          label="Completed on this page"
          value={projects.isSuccess
            ? items.filter(item => item.status === "COMPLETED").length
            : "--"}
          tone="emerald"
        />
      </div>
      {editor && (
        <ProjectForm
          key={editor === "create" ? "create" : editor.id}
          organizationId={organizationId}
          project={editor === "create" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      <SectionCard title="Project directory">
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <input
            aria-label="Search projects on current page"
            className={fieldClass}
            placeholder="Search current page..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          <select
            aria-label="Filter project status"
            className={fieldClass}
            value={status}
            onChange={event => {
              const value = event.target.value;
              setStatus(value ? projectStatusSchema.parse(value) : "");
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {projectStatusSchema.options.map(value => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
        {projects.isPending ? (
          <LoadingState />
        ) : projects.isError ? (
          <ErrorState
            message={errorMessage(projects.error)}
            onRetry={() => void projects.refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState title="No matching projects" />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {filtered.map(project => (
              <article
                key={project.id}
                className="ws-project-card rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-lg"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                    <FolderKanban size={24} aria-hidden="true" />
                  </div>
                  <StatusBadge status={project.status} />
                </div>
                <p className="mt-5 text-xs font-semibold tracking-wider text-indigo-600">
                  {project.key}
                </p>
                <h3 className="mt-1 break-words text-lg font-semibold">
                  {project.name}
                </h3>
                <p className="mt-3 min-h-12 break-words text-sm text-slate-500">
                  {project.description || "No description provided."}
                </p>
                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <Link
                    href={`/${workspace}/projects/${project.id}`}
                    className={primaryButtonClass}
                  >
                    Open project
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  {canEdit && (
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() => setEditor(project)}
                      disabled={editor !== null}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        {pagination && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-500">
              Page {page} of {Math.max(1, pagination.totalPages)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page <= 1 || projects.isFetching}
                onClick={() => setPage(value => Math.max(1, value - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page >= pagination.totalPages || projects.isFetching}
                onClick={() => setPage(value => value + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
export function ProjectsPage({
  workspace,
}: {
  workspace: WorkspaceRole;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return <ErrorState message="Select an organization first." />;
  }
  return (
    <ProjectsContent
      key={organizationId}
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
