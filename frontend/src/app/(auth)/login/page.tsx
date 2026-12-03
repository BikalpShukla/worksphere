"use client";

import Link from "next/link";
import { Layers3, ShieldCheck } from "lucide-react";
import styles from "./login.module.css";

import { AuthLayout } from "@/components/layout/AuthLayout";

import LoginForm from "@/components/forms/LoginForm";

import Button from "@/components/ui/Button";

import { useAuth } from "@/hooks/useAuth";

import OrganizationSelector from "@/features/auth/OrganizationSelector";

import SessionControls from "@/features/auth/SessionControls";

import type {
  LoginFormData,
} from "@/lib/validations/auth.schema";

export default function LoginPage() {
  const {
    user,
    status,
    login,
    retrySession,
  } = useAuth();

  async function handleLogin(
    data: LoginFormData
  ) {
    await login(data);
  }

  return (
    <AuthLayout>
      <div className="w-full max-w-md">
        {status === "authenticated" ||
        status === "initializing" ||
        status === "unavailable" ? (
          <div className="mb-10">
            <h1 className="text-3xl font-bold tracking-tight text-[var(--ws-text)]">
              WorkSphere
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ws-text-secondary)]">
              {status === "authenticated"
                ? "Select your workspace"
                : "Sign in to your account"}
            </p>
          </div>
        ) : null}

        {status === "initializing" ? (
          <p
            role="status"
            className="text-center text-sm text-gray-600"
          >
            Restoring your session...
          </p>
        ) : status === "unavailable" ? (
          <div className="flex flex-col gap-4">
            <p
              role="alert"
              className="text-sm text-red-600"
            >
              Unable to restore your session.
            </p>

            <Button
              type="button"
              onClick={() => void retrySession()}
              className="w-full"
            >
              Retry
            </Button>
          </div>
        ) : status === "authenticated" && user ? (
          <div className="flex flex-col gap-6">
            <div>
              <p className="font-semibold">
                {user.name}
              </p>

              <p className="text-sm text-gray-600">
                {user.email}
              </p>
            </div>

            <OrganizationSelector />

            <SessionControls />
          </div>
        ) : (
          <div className={styles.loginPanel}>
            <header className={styles.heading}>
              <div className={styles.logo}>
                <Layers3 size={30} aria-hidden="true" />
              </div>
              <h1>Welcome back!</h1>
              <p>
                Sign in to continue to your workspace.
              </p>
            </header>
            <LoginForm onSubmit={handleLogin} />
            <p className={styles.registration}>
              New to WorkSphere?{" "}
              <Link href="/register">
                Create an account
              </Link>
            </p>
            <footer className={styles.footer}>
              <div className={styles.security}>
                <ShieldCheck size={17} aria-hidden="true" />
                <span>
                  Secure authentication · Protected workspace
                </span>
              </div>
              <p>
                © 2026 WorkSphere. All rights reserved.
              </p>
            </footer>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
