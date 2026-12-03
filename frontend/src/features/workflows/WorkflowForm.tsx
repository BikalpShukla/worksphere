"use client";
import { useState, type FormEvent } from "react";
import {
  useCreateWorkflow,
  useUpdateWorkflow,
} from "@/hooks/useWorkflows";
import {
  workflowTriggerSchema,
  taskStatusSchema,
  taskPrioritySchema,
  createWorkflowSchema,
  updateWorkflowSchema,
  type Workflow,
} from "@/types/business.types";
import { useOperationKey } from "@/features/tasks/useOperationKey";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
type Action = Workflow["actions"][number];
function newAction(): Action {
  return {
    type: "SEND_NOTIFICATION",
    recipient: "ASSIGNEE",
    title: "",
    message: "",
  };
}
export function WorkflowForm({
  organizationId,
  projectId,
  workflow,
  onClose,
}: {
  organizationId: string;
  projectId: string;
  workflow?: Workflow;
  onClose: () => void;
}) {
  const [name, setName] = useState(workflow?.name ?? "");
  const [description, setDescription] = useState(
    workflow?.description ?? ""
  );
  const [triggerType, setTriggerType] = useState(
    workflow?.triggerType ?? "TASK_CREATED"
  );
  const [status, setStatus] = useState<
    NonNullable<Workflow["conditions"]["status"]> | ""
  >(workflow?.conditions.status ?? "");
  const [priority, setPriority] = useState<
    NonNullable<Workflow["conditions"]["priority"]> | ""
  >(workflow?.conditions.priority ?? "");
  const [actions, setActions] = useState<Action[]>(
    workflow?.actions ?? [newAction()]
  );
  const [isActive, setIsActive] = useState(
    workflow?.isActive ?? true
  );
  const [error, setError] = useState("");
  const create = useCreateWorkflow(organizationId, projectId);
  const update = useUpdateWorkflow(organizationId, projectId);
  const operation = useOperationKey();
  const pending = create.isPending || update.isPending;
  function changeAction(index: number, patch: Partial<Action>) {
    setActions(current =>
      current.map((action, i) =>
        i === index ? { ...action, ...patch } : action
      )
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    try {
      const fields = {
        name,
        description,
        triggerType,
        conditions: {
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
        },
        actions,
        isActive,
      };
      if (workflow) {
        const input = updateWorkflowSchema.parse({
          ...fields,
          version: workflow.version,
        });
        await update.mutateAsync({
          workflowId: workflow.id,
          input,
          idempotencyKey: operation.getKey({
            workflowId: workflow.id,
            input,
          }),
        });
      } else {
        const input = createWorkflowSchema.parse(fields);
        await create.mutateAsync({
          input,
          idempotencyKey: operation.getKey(input),
        });
      }
      operation.reset();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  return (
    <SectionCard
      title={workflow ? "Edit workflow" : "Create workflow"}
      description="Configure event-driven project automation."
    >
      <form onSubmit={submit} className="space-y-5">
        {error && <ErrorState message={error} />}
        <fieldset disabled={pending} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span>Workflow name</span>
            <input
              className={fieldClass}
              value={name}
              required
              maxLength={150}
              onChange={event => setName(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Description</span>
            <textarea
              className={fieldClass}
              value={description}
              maxLength={5000}
              onChange={event => setDescription(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Trigger event</span>
            <select
              className={fieldClass}
              value={triggerType}
              onChange={event =>
                setTriggerType(
                  workflowTriggerSchema.parse(event.target.value)
                )
              }
            >
              {workflowTriggerSchema.options.map(value => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span>Status condition</span>
              <select
                className={fieldClass}
                value={status}
                onChange={event =>
                  setStatus(
                    event.target.value
                      ? taskStatusSchema.parse(event.target.value)
                      : ""
                  )
                }
              >
                <option value="">Any status</option>
                {taskStatusSchema.options.map(value => (
                  <option key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span>Priority condition</span>
              <select
                className={fieldClass}
                value={priority}
                onChange={event =>
                  setPriority(
                    event.target.value
                      ? taskPrioritySchema.parse(event.target.value)
                      : ""
                  )
                }
              >
                <option value="">Any priority</option>
                {taskPrioritySchema.options.map(value => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-800">
              Notification actions
            </h3>
            {actions.map((action, index) => (
              <fieldset
                key={index}
                className="space-y-3 rounded-xl border border-slate-200 p-4"
              >
                <legend className="px-2 text-sm font-medium">
                  Action {index + 1}
                </legend>
                <label className="block space-y-1 text-sm">
                  <span>Recipient</span>
                  <select
                    className={fieldClass}
                    value={action.recipient}
                    onChange={event =>
                      changeAction(index, {
                        recipient: event.target.value as Action["recipient"],
                      })
                    }
                  >
                    <option value="ASSIGNEE">Task assignee</option>
                    <option value="CREATOR">Task creator</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Notification title</span>
                  <input
                    className={fieldClass}
                    required
                    maxLength={200}
                    value={action.title}
                    onChange={event =>
                      changeAction(index, { title: event.target.value })
                    }
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Notification message</span>
                  <textarea
                    className={fieldClass}
                    required
                    maxLength={2000}
                    value={action.message}
                    onChange={event =>
                      changeAction(index, { message: event.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={actions.length <= 1}
                  onClick={() =>
                    setActions(current =>
                      current.filter((_, i) => i !== index)
                    )
                  }
                >
                  Remove action
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={actions.length >= 5}
              onClick={() =>
                setActions(current => [...current, newAction()])
              }
            >
              Add notification action
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={event => setIsActive(event.target.checked)}
            />
            Enable workflow
          </label>
          {workflow && (
            <p className="text-xs text-slate-500">
              Editing version {workflow.version}. Concurrent changes
              may require refreshing the workflow.
            </p>
          )}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={pending}
          >
            {pending ? "Saving..." : "Save workflow"}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={pending}
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </form>
    </SectionCard>
  );
}
