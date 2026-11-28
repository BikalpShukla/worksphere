"use client";

import { useState } from "react";
import LoginForm from "@/components/forms/LoginForm";
// import type { LoginFormData } from "@/lib/validations/auth.schema";

export default function LoginPage() {
  const [message, setMessage] = useState("");

  const handleLogin = () => {
  setMessage(
    "Authentication service is not connected yet."
  );
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">

        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">
            WorkSphere
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Sign in to your account
          </p>
        </div>

        <LoginForm onSubmit={handleLogin} />

        {message && (
          <p
            role="status"
            className="mt-4 text-center text-sm text-gray-600"
          >
            {message}
          </p>
        )}

      </div>
    </main>
  );
}