"use client";
import Link from "next/link";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

import Button from "@/components/ui/Button";

import {
  useAppDispatch,
  useAppSelector,
} from "@/store/hooks";

import {
  useMemberships,
} from "@/hooks/useMemberships";

import {
  selectOrganization,
  clearOrganization,
} from "./organization.slice";

import {
  getDashboardPath,
  ROLE_LABELS,
} from "./role-routing";

import type {
  UserMembership,
} from "@/types/auth.types";

export default function OrganizationSelector() {
  const router = useRouter();

  const dispatch = useAppDispatch();

  const user = useAppSelector(
    (state) => state.auth.user
  );

  const {
    memberships,
    isPending,
    isFetching,
    isError,
    refetch,
  } = useMemberships();

 useEffect(() => {
  const manualSelection =
    new URLSearchParams(window.location.search)
      .get("selectWorkspace") === "true";

  if (
    manualSelection ||
    !user ||
    user.isPlatformAdmin ||
    isPending ||
    isFetching ||
    isError ||
    memberships.length !== 1
  ) {
    return;
  }

  const membership = memberships[0];

  dispatch(
    selectOrganization(
      membership.organizationId
    )
  );

  router.replace(
    getDashboardPath(membership.role)
  );
}, [
  user,
  memberships,
  isPending,
  isFetching,
  isError,
  dispatch,
  router,
]);
  function handleSelection(
    membership: UserMembership
  ) {
    dispatch(
      selectOrganization(
        membership.organizationId
      )
    );

    router.replace(
      getDashboardPath(membership.role)
    );
  }

  function handlePlatformAccess() {
    dispatch(clearOrganization());

    router.replace("/platform/dashboard");
  }

  return (
    <section
      aria-label="Organization selection"
      className="ws-workspace-selector flex flex-col gap-4"
    >
      <h2 className="text-lg font-semibold">
        Select your workspace
      </h2>

      {user?.isPlatformAdmin && (
        <Button
          type="button"
          onClick={handlePlatformAccess}
          className="w-full"
        >
          Platform Administration
        </Button>
      )}

      {isPending || isFetching ? (
        <p role="status" className="text-sm">
          Loading organizations...
        </p>
      ) : isError ? (
        <div className="flex flex-col gap-3">
          <p
            role="alert"
            className="text-sm text-red-600"
          >
            Unable to retrieve organizations.
          </p>

          <Button
            type="button"
            onClick={() => void refetch()}
          >
            Retry
          </Button>
        </div>
      ) : memberships.length === 0 ? (
        <p className="text-sm text-gray-600">
          You do not have any active organization
          memberships.
        </p>
      ) : (
        memberships.map((membership) => (
          <button
            key={membership.membershipId}
            type="button"
            onClick={() =>
              handleSelection(membership)
            }
            className="rounded-lg border border-gray-200 p-4 text-left hover:bg-gray-50 focus-visible:outline-2"
          >
            <span className="block font-semibold">
              {membership.organizationName}
            </span>

            <span className="block text-sm text-gray-600">
              {ROLE_LABELS[membership.role]}
            </span>
          </button>
        ))
      )}
      <Link
        href="/workspaces"
        className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-center text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
      >
        Create or join a workspace
      </Link>
    </section>
  );
}
