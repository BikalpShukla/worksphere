"use client";
import { useState } from "react";
import {
  taskStatusSchema,
  type Task,
  type TaskStatus,
} from "@/types/business.types";
import { TaskCard } from "./TaskCard";
const columnColors: Record<TaskStatus, string> = {
  TODO: "bg-slate-500",
  IN_PROGRESS: "bg-blue-500",
  IN_REVIEW: "bg-violet-500",
  BLOCKED: "bg-red-500",
  COMPLETED: "bg-emerald-500",
  CANCELLED: "bg-slate-400",
};
export function KanbanBoard({
  tasks,
  canEdit,
  canMove = () => canEdit,
  pending,
  onView,
  onEdit,
  onMove,
}: {
  tasks: Task[];
  canEdit: boolean;
  canMove?: (task: Task) => boolean;
  pending: boolean;
  onView?: (task: Task) => void;
  onEdit: (task: Task) => void;
  onMove: (task: Task, status: TaskStatus) => void;
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [target, setTarget] = useState<TaskStatus | null>(null);
  return (
    <div className="ws-kanban overflow-x-auto pb-4">
      <div className="flex min-w-max items-start gap-5">
        {taskStatusSchema.options.map(status => {
          const items = tasks.filter(task => task.status === status);
          return (
            <section
              key={status}
              aria-label={status.replaceAll("_", " ")}
              className={`w-80 shrink-0 rounded-2xl border p-3 transition-colors ${
                target === status
                  ? "border-violet-400 bg-violet-100"
                  : "border-[var(--ws-border)] bg-[#f0f1f6]"
              }`}
              onDragOver={event => {
                if (pending || !draggedId) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setTarget(status);
              }}
              onDrop={event => {
                event.preventDefault();
                const task = tasks.find(item => item.id === draggedId);
                setDraggedId(null);
                setTarget(null);
                if (!pending && task && canMove(task) && task.status !== status) {
                  onMove(task, status);
                }
              }}
            >
              <header className="mb-4 flex items-center gap-2 px-1">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${columnColors[status]}`}
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-slate-700">
                  {status.replaceAll("_", " ")}
                </h3>
                <span className="ml-auto rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-500">
                  {items.length}
                </span>
              </header>
              <div className="min-h-28 space-y-3">
                {items.map(task => (
                  <div
                    key={task.id}
                    draggable={canMove(task) && !pending}
                    onDragStart={event => {
                      if (!canMove(task) || pending) {
                        event.preventDefault();
                        return;
                      }
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", task.id);
                      setDraggedId(task.id);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setTarget(null);
                    }}
                    className={
                      draggedId === task.id
                        ? "opacity-50"
                        : canMove(task) ? "cursor-grab" : ""
                    }
                  >
                    <TaskCard
                      task={task}
                      canEdit={canEdit}
                      canMove={canMove(task)}
                      pending={pending}
                      onView={onView}
                      onEdit={onEdit}
                      onMove={onMove}
                    />
                  </div>
                ))}
                {items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-400">
                    No tasks
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
