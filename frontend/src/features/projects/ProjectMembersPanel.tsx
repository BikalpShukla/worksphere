"use client";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Users, UserPlus, UserMinus } from "lucide-react";
import {
  useProjectMembers,
  useAddProjectMember,
  useRemoveProjectMember,
} from "@/hooks/useProjectMembers";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { EmptyState } from "@/components/feedback/EmptyState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function ProjectMembersPanel({
  organizationId,
  projectId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  workspace: string;
}) {
  const [membershipId, setMembershipId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const members = useProjectMembers(organizationId, projectId);
  const add = useAddProjectMember(organizationId, projectId);
  const remove = useRemoveProjectMember(organizationId, projectId);
  const canManage = workspace === "organization";
  const pending = add.isPending || remove.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || pending) return;
    setError("");
    setSuccess("");
    try {
      const id = z.uuid().parse(membershipId.trim());
      await add.mutateAsync(id);
      setMembershipId("");
      setSuccess("Project member added.");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  async function removeMember(id: string) {
    if (!canManage || pending) return;
    if (!window.confirm("Remove this member from the project?")) return;
    setError("");
    setSuccess("");
    try {
      await remove.mutateAsync(id);
      setSuccess("Project member removed.");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title="Project members"
      description="Manage access to this project."
    >
      <div className="space-y-5">
        {canManage && (
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-2 text-sm font-medium">
              <span>Organization membership ID</span>
              <input
                className={fieldClass}
                value={membershipId}
                onChange={event => setMembershipId(event.target.value)}
                placeholder="Enter an existing membership UUID"
                required
                disabled={pending}
              />
            </label>
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={pending}
            >
              <UserPlus size={16} aria-hidden="true" />
              Add member
            </button>
          </form>
        )}
        {error && <ErrorState message={error} />}
        {success && (
          <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            {success}
          </p>
        )}
        {members.isPending ? (
          <LoadingState />
        ) : members.isError ? (
          <ErrorState
            message={errorMessage(members.error)}
            onRetry={() => void members.refetch()}
          />
        ) : !members.data?.length ? (
          <EmptyState title="No project members" />
        ) : (
          <div className="divide-y divide-slate-100">
            {members.data.map(member => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="rounded-full bg-indigo-50 p-3 text-indigo-600">
                    <Users size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold">
                      {member.membership?.user.name ?? member.membershipId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {member.membership?.role.replaceAll("_", " ") ?? "Project member"}
                    </p>
                  </div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    disabled={pending}
                    onClick={() => void removeMember(member.membershipId)}
                  >
                    <UserMinus size={14} aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
