"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  getTeams,
  getTeam,
  createTeam,
  updateTeam,
  addTeamMember,
  removeTeamMember,
} from "@/services/team.service";
import type {
  CreateTeamInput,
  UpdateTeamInput,
} from "@/types/business.types";
function useTeamScope(organizationId: string) {
  const scope = useBusinessScope();
  return {
    ...scope,
    enabled: scope.enabled && Boolean(organizationId),
    key: [
      "teams",
      scope.userId,
      scope.sessionId,
      organizationId,
    ] as const,
  };
}
export function useTeams(organizationId: string) {
  const scope = useTeamScope(organizationId);
  return useQuery({
    queryKey: [...scope.key, "list"],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getTeams(
        scope.store,
        organizationId,
        signal
      );
    },
  });
}
export function useTeam(
  organizationId: string,
  teamId: string
) {
  const scope = useTeamScope(organizationId);
  return useQuery({
    queryKey: [...scope.key, "detail", teamId],
    enabled: scope.enabled && Boolean(teamId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getTeam(
        scope.store,
        organizationId,
        teamId,
        signal
      );
    },
  });
}
export function useCreateTeam(organizationId: string) {
  const scope = useTeamScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: CreateTeamInput) => {
      scope.assertSession();
      return createTeam(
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
export function useUpdateTeam(
  organizationId: string,
  teamId: string
) {
  const scope = useTeamScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: UpdateTeamInput) => {
      scope.assertSession();
      return updateTeam(
        scope.store,
        organizationId,
        teamId,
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
export function useAddTeamMember(
  organizationId: string,
  teamId: string
) {
  const scope = useTeamScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (membershipId: string) => {
      scope.assertSession();
      return addTeamMember(
        scope.store,
        organizationId,
        teamId,
        membershipId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
export function useRemoveTeamMember(
  organizationId: string,
  teamId: string
) {
  const scope = useTeamScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (membershipId: string) => {
      scope.assertSession();
      return removeTeamMember(
        scope.store,
        organizationId,
        teamId,
        membershipId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
