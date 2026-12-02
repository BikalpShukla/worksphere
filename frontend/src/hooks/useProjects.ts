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
  getProjects,
  getProject,
  createProject,
  updateProject,
  type ProjectFilters,
} from "@/services/project.service";
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from "@/types/business.types";
function useProjectScope(organizationId: string) {
  const scope = useBusinessScope();
  const listKey = [
    "project-list",
    scope.userId,
    scope.sessionId,
    organizationId,
  ] as const;
  return {
    ...scope,
    listKey,
    enabled: scope.enabled && Boolean(organizationId),
  };
}
export function useProjects(
  organizationId: string,
  filters: ProjectFilters = {}
) {
  const scope = useProjectScope(organizationId);
  return useQuery({
    queryKey: [...scope.listKey, filters],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getProjects(
        scope.store,
        organizationId,
        filters,
        signal
      );
    },
  });
}
export function useProject(
  organizationId: string,
  projectId: string
) {
  const scope = useProjectScope(organizationId);
  return useQuery({
    queryKey: projectQueryKeys.details(
      scope.userId,
      scope.sessionId,
      organizationId,
      projectId
    ),
    enabled: scope.enabled && Boolean(projectId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getProject(
        scope.store,
        organizationId,
        projectId,
        signal
      );
    },
  });
}
export function useCreateProject(
  organizationId: string
) {
  const scope = useProjectScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: CreateProjectInput) => {
      scope.assertSession();
      return createProject(
        scope.store,
        organizationId,
        input
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.listKey,
      });
    },
  });
}
export function useUpdateProject(
  organizationId: string,
  projectId: string
) {
  const scope = useProjectScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: UpdateProjectInput) => {
      scope.assertSession();
      return updateProject(
        scope.store,
        organizationId,
        projectId,
        input
      );
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: scope.listKey,
        }),
        queryClient.invalidateQueries({
          queryKey: projectQueryKeys.scope(
            scope.userId,
            scope.sessionId,
            organizationId,
            projectId
          ),
        }),
      ]);
    },
  });
}
