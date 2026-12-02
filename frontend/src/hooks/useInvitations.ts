"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  getInvitations,
  revokeInvitation,
} from "@/services/invitation.service";
function useInvitationScope(organizationId: string) {
  const scope = useBusinessScope();
  return {
    ...scope,
    enabled: scope.enabled && Boolean(organizationId),
    key: [
      "invitations",
      scope.userId,
      scope.sessionId,
      organizationId,
    ] as const,
  };
}
export function useInvitations(organizationId: string) {
  const scope = useInvitationScope(organizationId);
  return useQuery({
    queryKey: scope.key,
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getInvitations(
        scope.store,
        organizationId,
        signal
      );
    },
  });
}
export function useRevokeInvitation(
  organizationId: string
) {
  const scope = useInvitationScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (invitationId: string) => {
      scope.assertSession();
      return revokeInvitation(
        scope.store,
        organizationId,
        invitationId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
import {
  createInvitation,
  acceptInvitation,
} from "@/services/invitation.service";
import type {
  CreateInvitationInput,
} from "@/types/business.types";
export function useCreateInvitation(
  organizationId: string
) {
  const scope = useInvitationScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (input: CreateInvitationInput) => {
      scope.assertSession();
      return createInvitation(
        scope.store,
        organizationId,
        input
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
export function useAcceptInvitation() {
  const scope = useBusinessScope();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (token: string) => {
      scope.assertSession();
      return acceptInvitation(
        scope.store,
        token
      );
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [
            "auth",
            "memberships",
            scope.userId,
            scope.sessionId,
          ],
        }),
        queryClient.invalidateQueries({
          queryKey: [
            "organizations",
            scope.userId,
            scope.sessionId,
          ],
        }),
      ]);
    },
  });
}
