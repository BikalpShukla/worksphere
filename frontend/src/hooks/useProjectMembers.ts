"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  projectQueryKeys,
} from "@/lib/realtime/project-query-keys";
import {
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
} from "@/services/project-member.service";
function useMemberScope(
  organizationId: string,
  projectId: string
) {
  const scope = useBusinessScope();
  const projectKey = projectQueryKeys.scope(
    scope.userId,
    scope.sessionId,
    organizationId,
    projectId
  );
  return {
    ...scope,
    projectKey,
    key: [...projectKey, "members"] as const,
    enabled:
      scope.enabled &&
      Boolean(organizationId && projectId),
  };
}
export function useProjectMembers(
  organizationId: string,
  projectId: string
) {
  const scope = useMemberScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: scope.key,
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getProjectMembers(
        scope.store,
        organizationId,
        projectId,
        signal
      );
    },
  });
}
export function useAddProjectMember(
  organizationId: string,
  projectId: string
) {
  const scope = useMemberScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (membershipId: string) => {
      scope.assertSession();
      return addProjectMember(
        scope.store,
        organizationId,
        projectId,
        membershipId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.projectKey,
      });
    },
  });
}
export function useRemoveProjectMember(
  organizationId: string,
  projectId: string
) {
  const scope = useMemberScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (membershipId: string) => {
      scope.assertSession();
      return removeProjectMember(
        scope.store,
        organizationId,
        projectId,
        membershipId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.projectKey,
      });
    },
  });
}
