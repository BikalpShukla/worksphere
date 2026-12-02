"use client";
import { useState } from "react";
import {
  useProjectActivity,
  useTaskActivity,
} from "@/hooks/useActivity";
import { ActivityTimeline } from "./ActivityTimeline";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  errorMessage,
  secondaryButtonClass,
} from "@/components/business/form-styles";
function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        className={secondaryButtonClass}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </button>
      <span className="text-xs text-slate-500">
        Page {page} of {Math.max(1, totalPages)}
      </span>
      <button
        type="button"
        className={secondaryButtonClass}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
export function ProjectActivityPanel({
  organizationId,
  projectId,
}: {
  organizationId: string;
  projectId: string;
}) {
  const [page, setPage] = useState(1);
  const activity = useProjectActivity(
    organizationId,
    projectId,
    { page, limit: 20 }
  );
  if (activity.isPending) return <LoadingState rows={3} />;
  if (activity.isError || !activity.data) {
    return (
      <ErrorState
        message={errorMessage(activity.error)}
        onRetry={() => void activity.refetch()}
      />
    );
  }
  return (
    <div className="space-y-3">
      <ActivityTimeline
        title="Project activity"
        items={activity.data.items}
      />
      <Pagination
        page={page}
        totalPages={activity.data.pagination.totalPages}
        onChange={setPage}
      />
    </div>
  );
}
export function TaskActivityPanel({
  organizationId,
  projectId,
  taskId,
}: {
  organizationId: string;
  projectId: string;
  taskId: string;
}) {
  const [page, setPage] = useState(1);
  const activity = useTaskActivity(
    organizationId,
    projectId,
    taskId,
    { page, limit: 20 }
  );
  if (activity.isPending) return <LoadingState rows={3} />;
  if (activity.isError || !activity.data) {
    return (
      <ErrorState
        message={errorMessage(activity.error)}
        onRetry={() => void activity.refetch()}
      />
    );
  }
  return (
    <div className="space-y-3">
      <ActivityTimeline
        title="Task activity"
        items={activity.data.items}
      />
      <Pagination
        page={page}
        totalPages={activity.data.pagination.totalPages}
        onChange={setPage}
      />
    </div>
  );
}
