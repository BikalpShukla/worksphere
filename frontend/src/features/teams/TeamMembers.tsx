"use client";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { UserPlus, UserMinus } from "lucide-react";
import {
  useTeam,
  useAddTeamMember,
  useRemoveTeamMember,
} from "@/hooks/useTeams";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import {
  fieldClass,
  primaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function TeamMembers({
  organizationId,
  teamId,
  onClose,
}: {
  organizationId: string;
  teamId: string;
  onClose: () => void;
}) {
  const team = useTeam(organizationId, teamId);
  const add = useAddTeamMember(organizationId, teamId);
  const remove = useRemoveTeamMember(organizationId, teamId);
  const [membershipId, setMembershipId] = useState("");
  const [error, setError] = useState("");
  const pending = add.isPending || remove.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const result = z.uuid().safeParse(membershipId.trim());
    if (!result.success) {
      setError("Enter a valid organization membership ID.");
      return;
    }
    try {
      await add.mutateAsync(result.data);
      setMembershipId("");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  async function removeMember(id: string) {
    if (!window.confirm("Remove this member from the team?")) {
      return;
    }
    setError("");
    try {
      await remove.mutateAsync(id);
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title={team.data ? `${team.data.name} - Members` : "Team members"}
      actions={
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
        >
          Close
        </button>
      }
    >
      <div className="space-y-5">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 space-y-2 text-sm font-medium">
            <span>Organization membership ID</span>
            <input
              className={fieldClass}
              value={membershipId}
              onChange={event => setMembershipId(event.target.value)}
              placeholder="Membership UUID"
              required
            />
          </label>
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={pending || !team.isSuccess}
          >
            <UserPlus size={16} aria-hidden="true" />
            Add member
          </button>
        </form>
        {error && <ErrorState message={error} />}
        {team.isPending ? (
          <LoadingState rows={3} />
        ) : team.isError ? (
          <ErrorState
            message={errorMessage(team.error)}
            onRetry={() => void team.refetch()}
          />
        ) : !team.data?.members.length ? (
          <EmptyState title="No team members yet" />
        ) : (
          <div className="divide-y divide-slate-100">
            {team.data.members.map(member => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-4 py-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
                    {member.membership.user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {member.membership.user.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {member.membership.role.replaceAll("_", " ")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${member.membership.user.name}`}
                  disabled={pending}
                  onClick={() => void removeMember(member.membershipId)}
                  className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <UserMinus size={18} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
