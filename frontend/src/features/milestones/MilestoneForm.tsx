"use client";
import { useState, type FormEvent } from "react";
import {
  useCreateMilestone,
  useUpdateMilestone,
} from "@/hooks/useMilestones";
import {
  createMilestoneSchema,
  updateMilestoneSchema,
  milestoneStatusSchema,
  type Milestone,
} from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function MilestoneForm({
  organizationId,
  projectId,
  milestone,
  onClose,
}: {
  organizationId: string;
  projectId: string;
  milestone?: Milestone;
  onClose: () => void;
}) {
  const [name, setName] = useState(milestone?.name ?? "");
  const [description, setDescription] = useState(
    milestone?.description ?? ""
  );
  const [status, setStatus] = useState(
    milestone?.status ?? "PENDING"
  );
  const [startDate, setStartDate] = useState(
    milestone?.startDate?.slice(0, 10) ?? ""
  );
  const [dueDate, setDueDate] = useState(
    milestone?.dueDate.slice(0, 10) ?? ""
  );
  const [error, setError] = useState("");
  const create = useCreateMilestone(organizationId, projectId);
  const update = useUpdateMilestone(
    organizationId,
    projectId,
    milestone?.id ?? ""
  );
  const pending = create.isPending || update.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (startDate && startDate > dueDate) {
      setError("Due date must not precede the start date.");
      return;
    }
    const fields = {
      name,
      description: description.trim() || null,
      startDate: startDate || null,
      dueDate,
    };
    try {
      if (milestone) {
        await update.mutateAsync(
          updateMilestoneSchema.parse({ ...fields, status })
        );
      } else {
        await create.mutateAsync(
          createMilestoneSchema.parse(fields)
        );
      }
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard title={milestone ? "Edit milestone" : "New milestone"}>
      <form onSubmit={submit}>
        <fieldset disabled={pending} className="space-y-4">
          <label className="block space-y-2 text-sm font-medium">
            <span>Milestone name</span>
            <input
              className={fieldClass}
              value={name}
              onChange={event => setName(event.target.value)}
              required
              minLength={2}
              maxLength={150}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            <span>Description</span>
            <textarea
              className={fieldClass}
              value={description}
              onChange={event => setDescription(event.target.value)}
              rows={3}
              maxLength={5000}
            />
          </label>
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
                required
              />
            </label>
          </div>
          {milestone && (
            <label className="block space-y-2 text-sm font-medium">
              <span>Status</span>
              <select
                className={fieldClass}
                value={status}
                onChange={event =>
                  setStatus(milestoneStatusSchema.parse(event.target.value))
                }
              >
                {milestoneStatusSchema.options.map(value => (
                  <option key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && <ErrorState message={error} />}
          <div className="flex gap-3">
            <button type="submit" className={primaryButtonClass}>
              {pending ? "Saving..." : "Save milestone"}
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
