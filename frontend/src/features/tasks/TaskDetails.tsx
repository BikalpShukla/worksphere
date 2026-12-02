"use client";
import { useState } from "react";
import { useTask } from "@/hooks/useTasks";
import { CommentsPanel } from "@/features/comments/CommentsPanel";
import { AttachmentsPanel } from "@/features/attachments/AttachmentsPanel";
import { TaskActivityPanel } from "@/features/activity/ActivityPanels";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
const tabs = [
  { id: "comments", label: "Comments" },
  { id: "attachments", label: "Attachments" },
  { id: "activity", label: "Activity" },
] as const;
type DetailTab = (typeof tabs)[number]["id"];
export function TaskDetails({
  organizationId,
  projectId,
  taskId,
  workspace,
  onClose,
}: {
  organizationId: string;
  projectId: string;
  taskId: string;
  workspace: string;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DetailTab>("comments");
  const task = useTask(
    organizationId,
    projectId,
    taskId
  );
  const scope = {
    organizationId,
    projectId,
    taskId,
  };
  return (
    <section
      aria-label="Task details"
      className="space-y-5 rounded-2xl border border-indigo-200 bg-indigo-50/30 p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Task details
        </h2>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={onClose}
        >
          Close details
        </button>
      </div>
      {task.isPending && <LoadingState rows={3} />}
      {task.isError && (
        <ErrorState
          message={errorMessage(task.error)}
          onRetry={() => void task.refetch()}
        />
      )}
      {task.isSuccess && (
        <>
          <SectionCard title={task.data.title}>
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={task.data.status} />
                <StatusBadge status={task.data.priority} />
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
                {task.data.description || "No description provided."}
              </p>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-slate-500">Start date</dt>
                  <dd className="font-medium text-slate-800">
                    {task.data.startDate?.slice(0, 10) || "Not scheduled"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Due date</dt>
                  <dd className="font-medium text-slate-800">
                    {task.data.dueDate?.slice(0, 10) || "Not scheduled"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Version</dt>
                  <dd className="font-medium text-slate-800">
                    {task.data.version}
                  </dd>
                </div>
              </dl>
            </div>
          </SectionCard>
          <div
            role="group"
            aria-label="Task collaboration sections"
            className="flex flex-wrap gap-2"
          >
            {tabs.map(item => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  tab === item.id
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div hidden={tab !== "comments"}>
            <CommentsPanel {...scope} workspace={workspace} />
          </div>
          <div hidden={tab !== "attachments"}>
            <AttachmentsPanel {...scope} workspace={workspace} />
          </div>
          <div hidden={tab !== "activity"}>
            <TaskActivityPanel {...scope} />
          </div>
        </>
      )}
    </section>
  );
}
