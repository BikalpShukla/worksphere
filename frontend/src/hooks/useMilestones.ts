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
  getMilestones,
  getMilestone,
  createMilestone,
  updateMilestone,
} from "@/services/milestone.service";
import type {
  CreateMilestoneInput,
  UpdateMilestoneInput,
} from "@/types/business.types";
function useMilestoneScope(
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
    enabled:
      scope.enabled &&
      Boolean(organizationId && projectId),
    key: [...projectKey, "milestones"] as const,
  };
}
export function useMilestones(
  organizationId: string,
  projectId: string
) {
  const scope = useMilestoneScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [...scope.key, "list"],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getMilestones(
        scope.store,
        organizationId,
        projectId,
        signal
      );
    },
  });
}
export function useMilestone(
  organizationId: string,
  projectId: string,
  milestoneId: string
) {
  const scope = useMilestoneScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [...scope.key, "detail", milestoneId],
    enabled: scope.enabled && Boolean(milestoneId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getMilestone(
        scope.store,
        organizationId,
        projectId,
        milestoneId,
        signal
      );
    },
  });
}
export function useCreateMilestone(
  organizationId: string,
  projectId: string
) {
  const scope = useMilestoneScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: CreateMilestoneInput) => {
      scope.assertSession();
      return createMilestone(
        scope.store,
        organizationId,
        projectId,
        input
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.projectKey,
      });
    },
  });
}
export function useUpdateMilestone(
  organizationId: string,
  projectId: string,
  milestoneId: string
) {
  const scope = useMilestoneScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: UpdateMilestoneInput) => {
      scope.assertSession();
      return updateMilestone(
        scope.store,
        organizationId,
        projectId,
        milestoneId,
        input
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.projectKey,
      });
    },
  });
}
