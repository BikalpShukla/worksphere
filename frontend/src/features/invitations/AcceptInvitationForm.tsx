"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useAcceptInvitation } from "@/hooks/useInvitations";
import { acceptInvitationSchema } from "@/types/business.types";
import { useAppDispatch } from "@/store/hooks";
import { selectOrganization } from "@/features/auth/organization.slice";
import { getDashboardPath } from "@/features/auth/role-routing";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function AcceptInvitationForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const accept = useAcceptInvitation();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const input = acceptInvitationSchema.parse({
        token: token.trim(),
      });
      const membership = await accept.mutateAsync(input.token);
      setToken("");
      accept.reset();
      dispatch(selectOrganization(membership.organizationId));
      router.replace(getDashboardPath(membership.role));
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title="Join a workspace"
      description="Accept an invitation from your organization administrator."
    >
      <form onSubmit={submit} className="space-y-5">
        <label className="block space-y-2 text-sm font-medium">
          <span>Invitation token</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            className={fieldClass}
            value={token}
            onChange={event => setToken(event.target.value)}
            required
            minLength={64}
            maxLength={64}
          />
        </label>
        {error && <ErrorState message={error} />}
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={accept.isPending}
        >
          <UserPlus size={17} aria-hidden="true" />
          {accept.isPending ? "Joining..." : "Accept invitation"}
        </button>
      </form>
    </SectionCard>
  );
}
