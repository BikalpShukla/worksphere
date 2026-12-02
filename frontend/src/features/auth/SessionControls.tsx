"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { useQueryClient } from "@tanstack/react-query";

import Button from "@/components/ui/Button";

import { useAuth } from "@/hooks/useAuth";

import {
  useAppDispatch,
} from "@/store/hooks";

import {
  clearOrganization,
} from "./organization.slice";

export default function SessionControls() {
  const router = useRouter();

  const dispatch = useAppDispatch();

  const queryClient = useQueryClient();

  const { user, logout } = useAuth();

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  async function handleLogout() {
    setBusy(true);
    setError("");

    try {
      await logout();

      router.replace("/login");
    } catch {
      setError(
        "Unable to sign out. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitch() {
    setBusy(true);
    setError("");

    try {
      await queryClient.cancelQueries();

      queryClient.clear();

      dispatch(clearOrganization());

      router.replace("/login?selectWorkspace=true");
    } catch {
      setError(
        "Unable to switch workspace."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-gray-600">
          {user?.name}
        </span>

        <button
          type="button"
          disabled={busy}
          onClick={handleSwitch}
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          Switch workspace
        </button>

        <Button
          type="button"
          disabled={busy}
          onClick={handleLogout}
        >
          Sign Out
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}