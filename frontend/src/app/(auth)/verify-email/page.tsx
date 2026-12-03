"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import CompleteVerificationForm
  from "@/components/forms/CompleteVerificationForm";
import {
  extractVerificationToken,
} from "@/lib/auth/email-verification-token";
import { useAuth } from "@/hooks/useAuth";
type VerificationState =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "ready"; token: string };
export default function VerifyEmailPage() {
  const { status } = useAuth();
  const [verification, setVerification] =
    useState<VerificationState>({
      status: "loading",
    });
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const token = extractVerificationToken(
        window.location.hash
      );
      if (window.location.hash) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search
        );
      }
      setVerification(
        token
          ? { status: "ready", token }
          : { status: "invalid" }
      );
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--ws-primary-soft)] text-[var(--ws-primary)]">
          <ShieldCheck size={28} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ws-primary)]">
            Secure registration
          </p>
          <h1 className="text-3xl font-bold text-[var(--ws-text)]">
            Complete your account
          </h1>
          <p className="text-sm text-[var(--ws-text-secondary)]">
            Set your account details to get started with
            WorkSphere.
          </p>
        </div>
        {status === "initializing" ||
        verification.status === "loading" ? (
          <p role="status" className="text-sm">
            Preparing secure registration...
          </p>
        ) : status === "authenticated" ? (
          <div className="space-y-4">
            <p role="status">
              You are already signed in.
            </p>
            <Link
              href="/login"
              className="font-semibold text-[var(--ws-primary)]"
            >
              Continue to your workspace
            </Link>
          </div>
        ) : status === "unavailable" ? (
          <div className="space-y-4">
            <p role="alert">
              Unable to restore your session.
            </p>
            <Link
              href="/login"
              className="font-semibold text-[var(--ws-primary)]"
            >
              Return to sign in
            </Link>
          </div>
        ) : verification.status === "invalid" ? (
          <section className="space-y-4">
            <p
              role="alert"
              className="text-sm text-[var(--ws-danger)]"
            >
              Invalid or missing verification link.
            </p>
            <Link
              href="/register"
              className="block rounded-xl bg-[var(--ws-primary)] px-4 py-3 text-center text-sm font-semibold text-white"
            >
              Request a new verification link
            </Link>
          </section>
        ) : (
          <CompleteVerificationForm
            token={verification.token}
          />
        )}
      </div>
    </AuthLayout>
  );
}
