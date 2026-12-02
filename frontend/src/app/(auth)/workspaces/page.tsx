"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers3 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { CreateOrganizationForm } from "@/features/organizations/CreateOrganizationForm";
import { AcceptInvitationForm } from "@/features/invitations/AcceptInvitationForm";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
export default function WorkspacesPage() {
  const router = useRouter();
  const { status, retrySession } = useAuth();
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <Link
          href="/login?selectWorkspace=true"
          className="inline-flex items-center gap-3 font-bold text-slate-900"
        >
          <span className="rounded-xl bg-indigo-600 p-3 text-white">
            <Layers3 size={24} aria-hidden="true" />
          </span>
          WorkSphere
        </Link>
        {status === "authenticated" ? (
          <>
            <PageHeader
              eyebrow="Workspace onboarding"
              title="Start collaborating"
              description="Create a new organization or join an existing workspace."
            />
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <CreateOrganizationForm />
              <AcceptInvitationForm />
            </div>
          </>
        ) : status === "unavailable" ? (
          <ErrorState
            message="Unable to verify your session."
            onRetry={() => void retrySession()}
          />
        ) : (
          <LoadingState rows={2} />
        )}
        <Link
          href="/login?selectWorkspace=true"
          className="text-sm font-medium text-indigo-600 hover:underline"
        >
          Back to workspace selection
        </Link>
      </div>
    </main>
  );
}
