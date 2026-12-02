"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  getOrganizations,
  getOrganization,
  createOrganization,
  updateOrganization,
} from "@/services/organization.service";
import type {
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "@/types/business.types";
function useOrganizationScope() {
  const scope = useBusinessScope();
  const key = [
    "organizations",
    scope.userId,
    scope.sessionId,
  ] as const;
  const membershipKey = [
    "auth",
    "memberships",
    scope.userId,
    scope.sessionId,
  ] as const;
  return {
    ...scope,
    key,
    membershipKey,
  };
}
export function useOrganizations() {
  const scope = useOrganizationScope();
  return useQuery({
    queryKey: [...scope.key, "list"],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getOrganizations(scope.store, signal);
    },
  });
}
export function useOrganization(organizationId: string) {
  const scope = useOrganizationScope();
  return useQuery({
    queryKey: [...scope.key, organizationId, "detail"],
    enabled: scope.enabled && Boolean(organizationId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getOrganization(
        scope.store,
        organizationId,
        signal
      );
    },
  });
}
export function useCreateOrganization() {
  const scope = useOrganizationScope();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: CreateOrganizationInput) => {
      scope.assertSession();
      return createOrganization(scope.store, input);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: scope.key,
        }),
        queryClient.invalidateQueries({
          queryKey: scope.membershipKey,
        }),
      ]);
    },
  });
}
export function useUpdateOrganization(
  organizationId: string
) {
  const scope = useOrganizationScope();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: UpdateOrganizationInput) => {
      scope.assertSession();
      return updateOrganization(
        scope.store,
        organizationId,
        input
      );
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: scope.key,
        }),
        queryClient.invalidateQueries({
          queryKey: scope.membershipKey,
        }),
      ]);
    },
  });
}
