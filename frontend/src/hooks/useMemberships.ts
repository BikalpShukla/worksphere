"use client";

import { useQuery } from "@tanstack/react-query";

import {
  useAppSelector,
  useAppStore,
} from "@/store/hooks";

import {
  getMemberships,
} from "@/services/membership.service";

export function useMemberships() {
  const store = useAppStore();

  const auth = useAppSelector(
    (state) => state.auth
  );

  const selectedOrganizationId = useAppSelector(
    (state) =>
      state.organization.selectedOrganizationId
  );

  const query = useQuery({
    queryKey: [
      "auth",
      "memberships",
      auth.user?.id,
      auth.sessionId,
    ],

    queryFn: () => getMemberships(store),

    enabled:
      auth.status === "authenticated" &&
      Boolean(auth.user && auth.sessionId),

    staleTime: 0,

    refetchOnMount: "always",

    refetchOnWindowFocus: true,

    retry: false,
  });

  const memberships = query.data ?? [];

  const selectedMembership =
    memberships.find(
      (membership) =>
        membership.organizationId ===
        selectedOrganizationId
    ) ?? null;

  return {
    ...query,
    memberships,
    selectedMembership,
  };
}