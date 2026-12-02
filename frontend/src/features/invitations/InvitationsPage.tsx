"use client";
import { useState, type FormEvent } from "react";
import { Mail, UserPlus, Copy } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import {
  useInvitations,
  useCreateInvitation,
  useRevokeInvitation,
} from "@/hooks/useInvitations";
import { createInvitationSchema } from "@/types/business.types";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
function InvitationsContent({
  organizationId,
}: {
  organizationId: string;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("TEAM_MEMBER");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const invitations = useInvitations(organizationId);
  const create = useCreateInvitation(organizationId);
  const revoke = useRevokeInvitation(organizationId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setToken("");
    create.reset();
    try {
      const input = createInvitationSchema.parse({ email, role });
      const result = await create.mutateAsync(input);
      setToken(result.token);
      setEmail("");
      setMessage("Invitation created successfully.");
      create.reset();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setMessage("Invitation token copied.");
    } catch {
      setError("Clipboard unavailable. Copy the token manually.");
    }
  }
  async function revokeInvitation(id: string) {
    if (!window.confirm("Revoke this invitation?")) return;
    setError("");
    setMessage("");
    try {
      await revoke.mutateAsync(id);
      setToken("");
      setMessage("Invitation revoked.");
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="People and access"
        title="Invitations"
        description="Invite collaborators and manage pending workspace access."
      />
      <SectionCard
        title="Invite a collaborator"
        description="Assign an organization role to a new member."
      >
        <form
          onSubmit={submit}
          className="grid items-end gap-4 md:grid-cols-[2fr_1fr_auto]"
        >
          <label className="space-y-2 text-sm font-medium">
            <span>Email address</span>
            <input
              type="email"
              className={fieldClass}
              placeholder="name@company.com"
              value={email}
              onChange={event => setEmail(event.target.value)}
              maxLength={255}
              required
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            <span>Organization role</span>
            <select
              className={fieldClass}
              value={role}
              onChange={event => setRole(event.target.value)}
            >
              <option value="TEAM_MEMBER">Team member</option>
              <option value="PROJECT_MANAGER">Project manager</option>
              <option value="AUDITOR">Auditor</option>
            </select>
          </label>
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={create.isPending}
          >
            <UserPlus size={17} aria-hidden="true" />
            {create.isPending ? "Creating..." : "Create invitation"}
          </button>
        </form>
        {error && (
          <div className="mt-4">
            <ErrorState message={error} />
          </div>
        )}
        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            {message}
          </p>
        )}
        {token && (
          <div className="mt-5 space-y-3 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
            <p className="text-sm font-semibold text-indigo-900">
              Invitation token
            </p>
            <p className="text-xs text-indigo-700">
              Share securely with the intended recipient only.
            </p>
            <input
              aria-label="Invitation token"
              readOnly
              value={token}
              className={`${fieldClass} font-mono`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => void copyToken()}
              >
                <Copy size={14} aria-hidden="true" />
                Copy token
              </button>
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => setToken("")}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </SectionCard>
      <SectionCard title="Invitation history">
        {invitations.isPending ? (
          <LoadingState />
        ) : invitations.isError ? (
          <ErrorState
            message={errorMessage(invitations.error)}
            onRetry={() => void invitations.refetch()}
          />
        ) : !invitations.data?.length ? (
          <EmptyState
            title="No invitations yet"
            description="Create your first workspace invitation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="p-3">Recipient</th>
                  <th scope="col" className="p-3">Role</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Expires</th>
                  <th scope="col" className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invitations.data.map(invitation => (
                  <tr key={invitation.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <Mail
                          size={17}
                          aria-hidden="true"
                          className="shrink-0 text-indigo-500"
                        />
                        {invitation.email}
                      </div>
                    </td>
                    <td className="whitespace-nowrap p-3 text-slate-600">
                      {invitation.role.replaceAll("_", " ")}
                    </td>
                    <td className="p-3">
                      <StatusBadge status={invitation.status} />
                    </td>
                    <td className="whitespace-nowrap p-3 text-slate-500">
                      {new Date(invitation.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      {invitation.status === "PENDING" && (
                        <button
                          type="button"
                          className="rounded-lg px-3 py-2 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          disabled={revoke.isPending}
                          onClick={() =>
                            void revokeInvitation(invitation.id)
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
export function InvitationsPage() {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return <ErrorState message="Select an organization first." />;
  }
  return (
    <InvitationsContent
      key={organizationId}
      organizationId={organizationId}
    />
  );
}
