"use client";
import { useState } from "react";
import { Workflow as WorkflowIcon } from "lucide-react";
import { useWorkflows } from "@/hooks/useWorkflows";
import type { Workflow } from "@/types/business.types";
import { WorkflowForm } from "./WorkflowForm";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function WorkflowsPanel({
  organizationId,
  projectId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  workspace: string;
}) {
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Workflow | "create" | null>(null);
  const workflows = useWorkflows(
    organizationId,
    projectId,
    { page, limit: 20 }
  );
  const canManage =
    workspace === "organization" || workspace === "manager";
  return (
    <div className="space-y-4">
      {editor && canManage && (
        <WorkflowForm
          key={editor === "create" ? "create" : editor.id}
          organizationId={organizationId}
          projectId={projectId}
          workflow={editor === "create" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      <SectionCard
        title="Workflow automation"
        description="Automate notifications when project events occur."
        actions={canManage && (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={Boolean(editor)}
            onClick={() => setEditor("create")}
          >
            Create workflow
          </button>
        )}
      >
        <div className="space-y-4">
          {workflows.isPending && <LoadingState rows={3} />}
          {workflows.isError && (
            <ErrorState
              message={errorMessage(workflows.error)}
              onRetry={() => void workflows.refetch()}
            />
          )}
          {workflows.data && (
            <>
              {workflows.data.items.length === 0 ? (
                <EmptyState
                  title="No workflows yet"
                  description="Configure automation rules for this project."
                  icon={<WorkflowIcon size={24} />}
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {workflows.data.items.map(workflow => (
                    <article
                      key={workflow.id}
                      className="ws-workflow-card space-y-3 rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {workflow.name}
                        </h3>
                        <StatusBadge
                          status={workflow.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </div>
                      {workflow.description && (
                        <p className="break-words text-sm text-slate-600">
                          {workflow.description}
                        </p>
                      )}
                      <dl className="space-y-2 text-sm">
                        <div>
                          <dt className="text-slate-500">Trigger</dt>
                          <dd className="font-medium">
                            {workflow.triggerType.replaceAll("_", " ")}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Conditions</dt>
                          <dd>
                            Status: {workflow.conditions.status ?? "Any"}
                            {" | "}
                            Priority: {workflow.conditions.priority ?? "Any"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Actions</dt>
                          <dd>{workflow.actions.length} notification action(s)</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Version</dt>
                          <dd>{workflow.version}</dd>
                        </div>
                      </dl>
                      {canManage && (
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          disabled={Boolean(editor)}
                          onClick={() => setEditor(workflow)}
                        >
                          Edit workflow
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={page <= 1 || Boolean(editor)}
                  onClick={() => setPage(value => value - 1)}
                >
                  Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {page} of {Math.max(1, workflows.data.pagination.totalPages)}
                </span>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={
                    page >= workflows.data.pagination.totalPages ||
                    Boolean(editor)
                  }
                  onClick={() => setPage(value => value + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
