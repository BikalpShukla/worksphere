"use client";
import { TaskDetails } from "./TaskDetails";
import { useMemberships } from "@/hooks/useMemberships";
import { canManageTasks, canMoveTask } from "./task-permissions";
import { useState } from "react";
import { Plus, LayoutGrid, List, RefreshCw } from "lucide-react";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import {
  taskStatusSchema,
  taskPrioritySchema,
  updateTaskSchema,
  type Task,
  type TaskStatus,
  type TaskPriority,
} from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
import { TaskForm } from "./TaskForm";
import { TaskCard } from "./TaskCard";
import { KanbanBoard } from "./KanbanBoard";
import { useOperationKey } from "./useOperationKey";
export function TasksPanel({
  organizationId,
  projectId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  workspace: string;
}) {
  const [view, setView] = useState<"board" | "list">("board");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Task | "create" | null>(null);
  const memberships = useMemberships();
  const membership = memberships.isSuccess
    ? memberships.data.find(item =>
        item.organizationId === organizationId &&
        item.role === "TEAM_MEMBER"
      )
    : undefined;
  const canManage = canManageTasks(workspace);
  function canMove(task: Task) {
    return canMoveTask(
      workspace,
      task,
      membership?.membershipId
    );
  }
  const tasks = useTasks(organizationId, projectId, {
    page,
    limit: 50,
    status: status || undefined,
    priority: priority || undefined,
  });
  const update = useUpdateTask(organizationId, projectId);
  const operation = useOperationKey();
  const items = tasks.data?.items ?? [];
  const pagination = tasks.data?.pagination;
  const filtered = items.filter(task =>
    `${task.title} ${task.description ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  async function move(task: Task, nextStatus: TaskStatus) {
    if (!canMove(task) || update.isPending || editor || task.status === nextStatus) {
      return;
    }
    setError("");
    try {
      const input = updateTaskSchema.parse({
        version: task.version,
        status: nextStatus,
      });
      await update.mutateAsync({
        taskId: task.id,
        input,
        idempotencyKey: operation.getKey({
          taskId: task.id,
          input,
        }),
      });
      operation.reset();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <div className="space-y-6">
      {editor && (
        <TaskForm
          key={editor === "create" ? "create" : editor.id}
          organizationId={organizationId}
          projectId={projectId}
          task={editor === "create" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      {selectedTaskId && (
        <TaskDetails
          key={selectedTaskId}
          organizationId={organizationId}
          projectId={projectId}
          taskId={selectedTaskId}
          workspace={workspace}
          onClose={() => setSelectedTaskId(null)}
        />
      )}      <SectionCard
        title="Tasks"
        description="Organize work, track progress and manage delivery."
        actions={
          canManage && (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={Boolean(editor) || update.isPending}
              onClick={() => setEditor("create")}
            >
              <Plus size={17} aria-hidden="true" />
              Create task
            </button>
          )
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={view === "board"}
              className={view === "board"
                ? primaryButtonClass
                : secondaryButtonClass}
              onClick={() => setView("board")}
            >
              <LayoutGrid size={16} aria-hidden="true" />
              Board
            </button>
            <button
              type="button"
              aria-pressed={view === "list"}
              className={view === "list"
                ? primaryButtonClass
                : secondaryButtonClass}
              onClick={() => setView("list")}
            >
              <List size={16} aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={tasks.isFetching || update.isPending}
              onClick={() => void tasks.refetch()}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <input
              className={fieldClass}
              aria-label="Search tasks on current page"
              placeholder="Search current page..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            <select
              className={fieldClass}
              aria-label="Filter task status"
              value={status}
              onChange={event => {
                setStatus(event.target.value
                  ? taskStatusSchema.parse(event.target.value)
                  : "");
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {taskStatusSchema.options.map(value => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
            <select
              className={fieldClass}
              aria-label="Filter task priority"
              value={priority}
              onChange={event => {
                setPriority(event.target.value
                  ? taskPrioritySchema.parse(event.target.value)
                  : "");
                setPage(1);
              }}
            >
              <option value="">All priorities</option>
              {taskPrioritySchema.options.map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>
          {error && (
            <ErrorState
              message={error}
              onRetry={() => void tasks.refetch()}
            />
          )}
          {tasks.isPending ? (
            <LoadingState />
          ) : tasks.isError ? (
            <ErrorState
              message={errorMessage(tasks.error)}
              onRetry={() => void tasks.refetch()}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No matching tasks"
              description="Create a task or adjust the current filters."
            />
          ) : view === "board" ? (
            <KanbanBoard
              tasks={filtered}
              canEdit={canManage}
              canMove={canMove}
              pending={update.isPending || Boolean(editor)}
              onView={task => setSelectedTaskId(task.id)}
              onEdit={setEditor}
              onMove={(task, status) => void move(task, status)}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map(task => (
                <TaskCard
                  key={task.id}
                  task={task}
                  canEdit={canManage}
                  canMove={canMove(task)}
                  pending={update.isPending || Boolean(editor)}
                  onView={task => setSelectedTaskId(task.id)}
                  onEdit={setEditor}
                  onMove={(task, status) => void move(task, status)}
                />
              ))}
            </div>
          )}
          {pagination && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Showing {filtered.length} tasks on page {page} of{" "}
                {Math.max(1, pagination.totalPages)}.
                {" "}{pagination.total} matching tasks.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={page <= 1 || tasks.isFetching}
                  onClick={() => setPage(value => Math.max(1, value - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={
                    page >= pagination.totalPages || tasks.isFetching
                  }
                  onClick={() => setPage(value => value + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
