"use client";

import { useProjectMembers } from "@/hooks/useProjectMembers";
import { useMilestones } from "@/hooks/useMilestones";
import { useTasks } from "@/hooks/useTasks";
import { useState, type FormEvent } from "react";
import { useCreateTask, useUpdateTask } from "@/hooks/useTasks";
import {
  createTaskSchema,
  updateTaskSchema,
  taskStatusSchema,
  taskPrioritySchema,
  type Task,
  type TaskStatus,
  type TaskPriority,
} from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { useOperationKey } from "./useOperationKey";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function TaskForm({
  organizationId,
  projectId,
  task,
  onClose,
}: {
  organizationId: string;
  projectId: string;
  task?: Task;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "MEDIUM"
  );
  const [status, setStatus] = useState<TaskStatus>(
    task?.status ?? "TODO"
  );
  const [startDate, setStartDate] = useState(
    task?.startDate?.slice(0, 10) ?? ""
  );
  const [dueDate, setDueDate] = useState(
    task?.dueDate?.slice(0, 10) ?? ""
  );
  const [assigneeMembershipId, setAssigneeMembershipId] = useState(
    task?.assigneeMembershipId ?? ""
  );
  const [milestoneId, setMilestoneId] = useState(
    task?.milestoneId ?? ""
  );
  const [parentTaskId, setParentTaskId] = useState(
    task?.parentTaskId ?? ""
  );
  const members = useProjectMembers(organizationId, projectId);
  const milestones = useMilestones(organizationId, projectId);
  const parentTasks = useTasks(organizationId, projectId, {
    page: 1,
    limit: 100,
  });
  const [error, setError] = useState("");
  const operation = useOperationKey();
  const create = useCreateTask(organizationId, projectId);
  const update = useUpdateTask(organizationId, projectId);
  const pending = create.isPending || update.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (startDate && dueDate && startDate > dueDate) {
      setError("Due date must not precede the start date.");
      return;
    }
    try {
      const fields = {
        title,
        description: description.trim() || null,
        priority,
        startDate: startDate || null,
        dueDate: dueDate || null,
        assigneeMembershipId: assigneeMembershipId || null,
        milestoneId: milestoneId || null,

      };
      if (task) {
        const input = updateTaskSchema.parse({
          ...fields,
          status,
          version: task.version,
        });
        await update.mutateAsync({
          taskId: task.id,
          input,
          idempotencyKey: operation.getKey({
            taskId: task.id,
            input,
          }),
        });
      } else {
        const input = createTaskSchema.parse({
          ...fields,
          parentTaskId: parentTaskId || null,
        });
        await create.mutateAsync({
          input,
          idempotencyKey: operation.getKey(input),
        });
      }
      operation.reset();
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title={task ? "Edit task" : "Create task"}
      description="Manage task details and delivery requirements."
    >
      <form onSubmit={submit}>
        <fieldset disabled={pending} className="space-y-5">
          <label className="block space-y-2 text-sm font-medium">
            <span>Task title</span>
            <input
              className={fieldClass}
              value={title}
              onChange={event => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={200}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            <span>Description</span>
            <textarea
              className={fieldClass}
              value={description}
              onChange={event => setDescription(event.target.value)}
              rows={4}
              maxLength={10000}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium">
              <span>Priority</span>
              <select
                className={fieldClass}
                value={priority}
                onChange={event =>
                  setPriority(taskPrioritySchema.parse(event.target.value))
                }
              >
                {taskPrioritySchema.options.map(value => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            {task && (
              <label className="space-y-2 text-sm font-medium">
                <span>Status</span>
                <select
                  className={fieldClass}
                  value={status}
                  onChange={event =>
                    setStatus(taskStatusSchema.parse(event.target.value))
                  }
                >
                  {taskStatusSchema.options.map(value => (
                    <option key={value} value={value}>
                      {value.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium">
              <span>Start date</span>
              <input
                type="date"
                className={fieldClass}
                value={startDate}
                onChange={event => setStartDate(event.target.value)}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <span>Due date</span>
              <input
                type="date"
                className={fieldClass}
                value={dueDate}
                min={startDate || undefined}
                onChange={event => setDueDate(event.target.value)}
              />
            </label>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <label className="space-y-2 text-sm font-medium">
              <span>Assigned to</span>
              <select
                className={fieldClass}
                value={assigneeMembershipId}
                disabled={members.isPending || members.isError}
                onChange={event => setAssigneeMembershipId(event.target.value)}
              >
                <option value="">Unassigned</option>
                {assigneeMembershipId &&
                  !members.data?.some(item =>
                    item.membershipId === assigneeMembershipId
                  ) && (
                    <option value={assigneeMembershipId}>
                      Current assignee
                    </option>
                  )}
                {members.data?.map(member => (
                  <option key={member.id} value={member.membershipId}>
                    {member.membership?.user.name ?? member.membershipId}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">
              <span>Milestone</span>
              <select
                className={fieldClass}
                value={milestoneId}
                disabled={milestones.isPending || milestones.isError}
                onChange={event => setMilestoneId(event.target.value)}
              >
                <option value="">No milestone</option>
                {milestoneId &&
                  !milestones.data?.some(item => item.id === milestoneId) && (
                    <option value={milestoneId}>Current milestone</option>
                  )}
                {milestones.data?.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">
              <span>Parent task</span>
              <select
                className={fieldClass}
                value={parentTaskId}
                disabled={Boolean(task) || parentTasks.isPending || parentTasks.isError}
                onChange={event => setParentTaskId(event.target.value)}
              >
                <option value="">No parent task</option>
                {parentTaskId &&
                  !parentTasks.data?.items.some(item =>
                    item.id === parentTaskId
                  ) && (
                    <option value={parentTaskId}>Current parent task</option>
                  )}
                {parentTasks.data?.items
                  .filter(item => item.id !== task?.id)
                  .map(item => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {(members.isError || milestones.isError || parentTasks.isError) && (
            <p role="alert" className="text-sm text-amber-700">
              Some relationship options could not be loaded.
              Existing selections are preserved.
            </p>
          )}
          {task && (
            <p className="text-xs text-slate-500">
              Editing task version {task.version}. If another user updates
              this task, the server may reject your changes. Reopen the
              latest task before trying again.
            </p>
          )}
          {error && <ErrorState message={error} />}
          <div className="flex gap-3">
            <button type="submit" className={primaryButtonClass}>
              {pending ? "Saving..." : "Save task"}
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
    </SectionCard>
  );
}
