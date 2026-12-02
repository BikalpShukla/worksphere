"use client";
import { useState, type FormEvent } from "react";
import { useCreateProject, useUpdateProject } from "@/hooks/useProjects";
import {
  createProjectSchema,
  updateProjectSchema,
  projectStatusSchema,
  type Project,
  type ProjectStatus,
} from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function ProjectForm({
  organizationId,
  project,
  onClose,
}: {
  organizationId: string;
  project?: Project;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [key, setKey] = useState(project?.key ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(
    project?.status ?? "PLANNED"
  );
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");
  const create = useCreateProject(organizationId);
  const update = useUpdateProject(organizationId, project?.id ?? "");
  const pending = create.isPending || update.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (startDate && dueDate && startDate > dueDate) {
      setError("Due date must not precede the start date.");
      return;
    }
    try {
      if (project) {
        await update.mutateAsync(
          updateProjectSchema.parse({
            name,
            description: description.trim() || null,
            status,
          })
        );
      } else {
        await create.mutateAsync(
          createProjectSchema.parse({
            name,
            key,
            description: description.trim() || undefined,
            startDate: startDate || undefined,
            dueDate: dueDate || undefined,
          })
        );
      }
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title={project ? "Edit project" : "Create a project"}
      description="Define your project and organize its delivery."
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            <span>Project name</span>
            <input
              className={fieldClass}
              value={name}
              onChange={event => setName(event.target.value)}
              required
              minLength={2}
              maxLength={150}
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            <span>Project key</span>
            <input
              className={fieldClass}
              value={key}
              onChange={event => setKey(event.target.value.toUpperCase())}
              readOnly={Boolean(project)}
              placeholder="WS"
              required
              minLength={2}
              maxLength={20}
            />
          </label>
        </div>
        <label className="block space-y-2 text-sm font-medium">
          <span>Description</span>
          <textarea
            className={fieldClass}
            rows={4}
            value={description}
            onChange={event => setDescription(event.target.value)}
            maxLength={10000}
          />
        </label>
        {project ? (
          <label className="block space-y-2 text-sm font-medium">
            <span>Project status</span>
            <select
              className={fieldClass}
              value={status}
              onChange={event =>
                setStatus(projectStatusSchema.parse(event.target.value))
              }
            >
              {projectStatusSchema.options.map(value => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
        ) : (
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
        )}
        {error && <ErrorState message={error} />}
        <div className="flex gap-3">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={pending}
          >
            {pending ? "Saving..." : "Save project"}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
        </div>
      </form>
    </SectionCard>
  );
}
