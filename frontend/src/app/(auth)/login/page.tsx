"use client";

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
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">
            WorkSphere
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            {status === "authenticated"
              ? "Select your workspace"
              : "Sign in to your account"}
          </p>
        </div>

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
          <LoginForm onSubmit={handleLogin} />
        )}
      </div>
    </main>
  );
}