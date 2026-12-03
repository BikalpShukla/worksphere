"use client";

import { useEffect } from "react";

import type { ReactNode } from "react";

import Link from "next/link";

import { useRouter } from "next/navigation";

import Button from "@/components/ui/Button";

import { useAuth } from "@/hooks/useAuth";

import {
  useMemberships,
} from "@/hooks/useMemberships";

import {
  useAppDispatch,
  useAppSelector,
} from "@/store/hooks";

import {
  selectOrganization,
} from "./organization.slice";

import type {
  OrganizationRole,
} from "@/types/auth.types";

type AuthGuardProps =
  | {
      children: ReactNode;
      platformOnly: true;
      requiredRole?: never;
    }
  | {
      children: ReactNode;
      platformOnly?: false;
      requiredRole: OrganizationRole;
    };

export default function AuthGuard(
  props: AuthGuardProps
) {
  const router = useRouter();

  const dispatch = useAppDispatch();

  const {
    user,
    status,
    retrySession,
  } = useAuth();

  const selectedOrganizationId = useAppSelector(
    (state) =>
      state.organization.selectedOrganizationId
  );

  const {
    memberships,
    selectedMembership,
    isPending,
    isFetching,
    isError,
    refetch,
  } = useMemberships();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  useEffect(() => {
    if (
      props.platformOnly ||
      status !== "authenticated" ||
      isPending ||
      isFetching ||
      isError ||
      selectedOrganizationId ||
      memberships.length !== 1
    ) {
      return;
    }

    dispatch(
      selectOrganization(
        memberships[0].organizationId
      )
    );
  }, [
    props.platformOnly,
    status,
    isPending,
    isFetching,
    isError,
    selectedOrganizationId,
    memberships,
    dispatch,
  ]);

  if (
    status === "initializing" ||
    status === "unauthenticated"
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p role="status">
          Verifying authentication...
        </p>
      </main>
    );
  }

  if (status === "unavailable") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p role="alert">
          Unable to verify your session.
        </p>

        <Button
          type="button"
          onClick={() => void retrySession()}
        >
          Retry
        </Button>
      </main>
    );
  }

  if (props.platformOnly) {
    if (!user?.isPlatformAdmin) {
      return <AccessDenied />;
    }

    return <>{props.children}</>;
  }

  if (isPending || (isFetching && !selectedMembership)) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p role="status">
          Verifying organization access...
        </p>
      </main>
    );
  }

  if (isError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p role="alert">
          Unable to verify organization permissions.
        </p>

        <Button
          type="button"
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </main>
    );
  }

  if (!selectedMembership) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p role="alert">
          Select an active organization to continue.
        </p>

        <Link
          href="/login"
          className="text-blue-600 underline"
        >
          Select organization
        </Link>
      </main>
    );
  }

  if (
    selectedMembership.role !==
    props.requiredRole
  ) {
    return <AccessDenied />;
  }

  return <>{props.children}</>;
}

function AccessDenied() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">
        Access denied
      </h1>

      <p role="alert" className="text-gray-600">
        You do not have permission to access
        this dashboard.
      </p>

      <Link
        href="/login"
        className="text-blue-600 underline"
      >
        Return to workspace selection
      </Link>
    </main>
  );
}