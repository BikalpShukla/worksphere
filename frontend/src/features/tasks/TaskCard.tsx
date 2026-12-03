"use client";
import { CalendarDays, Pencil, GitBranch } from "lucide-react";
import {
  taskStatusSchema,
  type Task,
  type TaskStatus,
} from "@/types/business.types";
import { StatusBadge } from "@/components/business/StatusBadge";
import {
  fieldClass,
  secondaryButtonClass,
} from "@/components/business/form-styles";
export function TaskCard({
  task,
  canEdit,
  canMove = canEdit,
  pending,
  onView,
  onEdit,
  onMove,
}: {
  task: Task;
  canEdit: boolean;
  canMove?: boolean;
  pending: boolean;
  onView?: (task: Task) => void;
  onEdit: (task: Task) => void;
  onMove: (task: Task, status: TaskStatus) => void;
}) {
  return (
    <article className="ws-task-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow-md">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={task.priority} />
        <StatusBadge status={task.status} />
      </div>
      <h3 className="mt-3 break-words text-sm font-semibold leading-relaxed text-slate-900">
        {task.title}
      </h3>
      {task.description && (
        <p className="mt-2 line-clamp-3 break-words text-xs leading-relaxed text-slate-500">
          {task.description}
        </p>
      )}
      {task.parentTaskId && (
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <GitBranch size={14} aria-hidden="true" />
          Subtask
        </div>
      )}
      <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <CalendarDays size={14} aria-hidden="true" />
        {task.dueDate
          ? `Due ${task.dueDate.slice(0, 10)}`
          : "No due date"}
      </div>
      {(canEdit || canMove) && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
          <select
            aria-label={`Change status of ${task.title}`}
            className={fieldClass}
            value={task.status}
            disabled={pending || !canMove}
            onChange={event =>
              onMove(task, taskStatusSchema.parse(event.target.value))
            }
          >
            {taskStatusSchema.options.map(status => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          {canEdit && (
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={pending}
            onClick={() => onEdit(task)}
          >
            <Pencil size={14} aria-hidden="true" />
            Edit task
          </button>
          )}
        </div>
      )}
      {onView && (
        <button
          type="button"
          className={`${secondaryButtonClass} mt-3 w-full`}
          disabled={pending}
          aria-label={`View details of ${task.title}`}
          onClick={() => onView(task)}
        >
          View details
        </button>
      )}
    </article>
  );
}
