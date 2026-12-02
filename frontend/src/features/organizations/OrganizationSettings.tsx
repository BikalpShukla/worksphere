"use client";
import { useState, type FormEvent } from "react";
import { Building2, Save, ShieldCheck } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import {
  useOrganization,
  useUpdateOrganization,
} from "@/hooks/useOrganizations";
import { updateOrganizationSchema } from "@/types/business.types";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
interface OrganizationData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}
function OrganizationForm({
  organization,
}: {
  organization: OrganizationData;
}) {
  const [name, setName] = useState(organization.name);
  const [description, setDescription] = useState(
    organization.description ?? ""
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const update = useUpdateOrganization(organization.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const result = updateOrganizationSchema.safeParse({
      name,
      description: description.trim() || null,
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    try {
      await update.mutateAsync(result.data);
      setSuccess("Organization settings updated successfully.");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <SectionCard
        title="General information"
        description="Manage your workspace identity and details."
      >
        <form onSubmit={submit} className="space-y-6">
          <div>
            <label
              htmlFor="organization-name"
              className="mb-2 block text-sm font-semibold"
            >
              Organization name
            </label>
            <input
              id="organization-name"
              className={fieldClass}
              value={name}
              onChange={event => setName(event.target.value)}
              minLength={2}
              maxLength={150}
              required
            />
          </div>
          <div>
            <label
              htmlFor="organization-slug"
              className="mb-2 block text-sm font-semibold"
            >
              Workspace slug
            </label>
            <input
              id="organization-slug"
              className={fieldClass}
              value={organization.slug}
              readOnly
            />
            <p className="mt-2 text-xs text-slate-500">
              Your unique workspace identifier.
            </p>
          </div>
          <div>
            <label
              htmlFor="organization-description"
              className="mb-2 block text-sm font-semibold"
            >
              Description
            </label>
            <textarea
              id="organization-description"
              className={fieldClass}
              rows={5}
              maxLength={5000}
              value={description}
              onChange={event => setDescription(event.target.value)}
            />
          </div>
          {error && <ErrorState message={error} />}
          {success && (
            <p
              role="status"
              className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700"
            >
              {success}
            </p>
          )}
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={update.isPending}
          >
            <Save size={16} aria-hidden="true" />
            {update.isPending ? "Saving..." : "Save changes"}
          </button>
        </form>
      </SectionCard>
      <div className="space-y-6">
        <SectionCard title="Workspace profile">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Building2 size={26} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="break-words font-semibold">
                {organization.name}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {organization.slug}
              </p>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-sm text-slate-500">
              Workspace status
            </span>
            <StatusBadge
              status={organization.isActive ? "ACTIVE" : "INACTIVE"}
            />
          </div>
        </SectionCard>
        <SectionCard title="Workspace security">
          <div className="flex items-start gap-3">
            <ShieldCheck
              size={24}
              aria-hidden="true"
              className="shrink-0 text-emerald-600"
            />
            <p className="text-sm leading-relaxed text-slate-600">
              Workspace operations are subject to organization
              membership and server-side access controls.
            </p>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
export function OrganizationSettings() {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  ) ?? "";
  const organization = useOrganization(organizationId);
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace settings"
        title="Organization"
        description="Manage your organization profile and workspace information."
      />
      {!organizationId ? (
        <ErrorState message="Select an organization to continue." />
      ) : organization.isPending ? (
        <LoadingState />
      ) : organization.isError ? (
        <ErrorState
          message={errorMessage(organization.error)}
          onRetry={() => void organization.refetch()}
        />
      ) : organization.data ? (
        <OrganizationForm
          key={organization.data.id}
          organization={organization.data}
        />
      ) : (
        <ErrorState message="Organization information is unavailable." />
      )}
    </div>
  );
}
