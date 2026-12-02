"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { useCreateOrganization } from "@/hooks/useOrganizations";
import { createOrganizationSchema } from "@/types/business.types";
import { useAppDispatch } from "@/store/hooks";
import { selectOrganization } from "@/features/auth/organization.slice";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function CreateOrganizationForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const create = useCreateOrganization();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const input = createOrganizationSchema.parse({
        name,
        slug,
        description: description.trim() || undefined,
      });
      const result = await create.mutateAsync(input);
      dispatch(selectOrganization(result.organization.id));
      router.replace("/organization/dashboard");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title="Create a workspace"
      description="Set up your organization and start collaborating."
    >
      <form onSubmit={submit} className="space-y-5">
        <label className="block space-y-2 text-sm font-medium">
          <span>Organization name</span>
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
          <span>Workspace slug</span>
          <input
            className={fieldClass}
            value={slug}
            onChange={event => setSlug(event.target.value.toLowerCase())}
            placeholder="my-workspace"
            required
            minLength={2}
            maxLength={150}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
        </label>
        <label className="block space-y-2 text-sm font-medium">
          <span>Description</span>
          <textarea
            className={fieldClass}
            value={description}
            onChange={event => setDescription(event.target.value)}
            rows={4}
            maxLength={5000}
          />
        </label>
        {error && <ErrorState message={error} />}
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={create.isPending}
        >
          <Building2 size={17} aria-hidden="true" />
          {create.isPending ? "Creating..." : "Create workspace"}
        </button>
      </form>
    </SectionCard>
  );
}
