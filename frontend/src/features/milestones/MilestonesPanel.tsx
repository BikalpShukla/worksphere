"use client";
import { useState } from "react";
import { Flag, Plus, CalendarDays, Pencil } from "lucide-react";
import { useMilestones } from "@/hooks/useMilestones";
import type { Milestone } from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { ProgressBar } from "@/components/business/ProgressBar";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MilestoneForm } from "./MilestoneForm";
import {
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function MilestonesPanel({
  organizationId,
  projectId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  workspace: string;
}) {
  const [editor, setEditor] = useState<Milestone | "create" | null>(null);
  const milestones = useMilestones(organizationId, projectId);
  const canManage =
    workspace === "organization" || workspace === "manager";
  const items = milestones.data ?? [];
  const completed = items.filter(item => item.status === "COMPLETED").length;
  const progress = items.length
    ? Math.round(completed / items.length * 100)
    : 0;
  return (
    <div className="space-y-5">
      {editor && (
        <MilestoneForm
          key={editor === "create" ? "create" : editor.id}
          organizationId={organizationId}
          projectId={projectId}
          milestone={editor === "create" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      <SectionCard
        title="Milestones"
        description="Track project delivery checkpoints."
        actions={canManage && (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={Boolean(editor)}
            onClick={() => setEditor("create")}
          >
            <Plus size={16} aria-hidden="true" />
            Add milestone
          </button>
        )}
      >
        {milestones.isPending ? (
          <LoadingState />
        ) : milestones.isError ? (
          <ErrorState
            message={errorMessage(milestones.error)}
            onRetry={() => void milestones.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No milestones"
            description="Milestones help organize project delivery."
          />
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="mb-3 text-sm font-medium">
                {completed} of {items.length} loaded milestones completed
              </p>
              <ProgressBar value={progress} label="Milestone completion" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {items.map(milestone => (
                <article
                  key={milestone.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
                      <Flag size={22} aria-hidden="true" />
                    </div>
                    <StatusBadge status={milestone.status} />
                  </div>
                  <h3 className="mt-4 break-words font-semibold">
                    {milestone.name}
                  </h3>
                  <p className="mt-2 break-words text-sm text-slate-500">
                    {milestone.description || "No description provided."}
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                    <CalendarDays size={16} aria-hidden="true" />
                    Due {milestone.dueDate.slice(0, 10)}
                  </div>
                  {milestone._count && (
                    <p className="mt-2 text-sm text-slate-500">
                      {milestone._count.tasks} linked tasks
                    </p>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={`${secondaryButtonClass} mt-4`}
                      disabled={Boolean(editor)}
                      onClick={() => setEditor(milestone)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit milestone
                    </button>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
