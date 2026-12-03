"use client";
import Link from "next/link";
import { AuthLayout } from "@/components/layout/AuthLayout";
import EmailVerificationRequestForm from "@/components/forms/EmailVerificationRequestForm";
import { useAuth } from "@/hooks/useAuth";
export default function RegisterPage() {
  const { status } = useAuth();
  return (
    <AuthLayout>
      <div className="w-full max-w-md">
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--ws-primary)]">
            Get started
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--ws-text)]">
            Create your account
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--ws-text-secondary)]">
            Join WorkSphere and bring your projects,
            teams and workflows together.
          </p>
        </div>
        {status === "initializing" ? (
          <p role="status" className="text-sm">
            Restoring your session...
          </p>
        ) : status === "authenticated" ? (
          <div className="space-y-4">
            <p>You are already signed in.</p>
            <Link href="/login" className="font-semibold text-[var(--ws-primary)]">
              Continue to your workspace
            </Link>
          </div>
        ) : status === "unavailable" ? (
          <div className="space-y-4">
            <p role="alert">
              Unable to restore your session.
            </p>
            <Link href="/login" className="font-semibold text-[var(--ws-primary)]">
              Return to sign in
            </Link>
          </div>
        ) : (
          <EmailVerificationRequestForm />
        )}
      </div>
    </AuthLayout>
  );
}
