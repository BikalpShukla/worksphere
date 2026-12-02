"use client";
import { useQuery } from "@tanstack/react-query";
import { useProjectScope } from "./useProjectScope";
import {
  getProjectActivity,
  getTaskActivity,
} from "@/services/activity.service";
import type {
  PaginationInput,
} from "@/types/business.types";
export function useProjectActivity(
  organizationId: string,
  projectId: string,
  filters: PaginationInput = {}
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [
      ...scope.key,
      "activity",
      filters,
    ],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getProjectActivity(
        scope.store,
        organizationId,
        projectId,
        filters,
        signal
      );
    },
  });
}
export function useTaskActivity(
  organizationId: string,
  projectId: string,
  taskId: string,
  filters: PaginationInput = {}
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [
      ...scope.key,
      "tasks",
      taskId,
      "activity",
      filters,
    ],
    enabled: scope.enabled && Boolean(taskId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getTaskActivity(
        scope.store,
        organizationId,
        projectId,
        taskId,
        filters,
        signal
      );
    },
  });
}
