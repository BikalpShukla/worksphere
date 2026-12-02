"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useProjectScope } from "./useProjectScope";
import {
  getWorkflows,
  getWorkflow,
  createWorkflow,
  updateWorkflow,
} from "@/services/workflow.service";
import type {
  PaginationInput,
  CreateWorkflowInput,
  UpdateWorkflowInput,
} from "@/types/business.types";
export function useWorkflows(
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
      "workflows",
      "list",
      filters,
    ],
    enabled: scope.enabled,
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getWorkflows(
        scope.store,
        organizationId,
        projectId,
        filters,
        signal
      );
    },
  });
}
export function useWorkflow(
  organizationId: string,
  projectId: string,
  workflowId: string
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [
      ...scope.key,
      "workflows",
      "detail",
      workflowId,
    ],
    enabled: scope.enabled && Boolean(workflowId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getWorkflow(
        scope.store,
        organizationId,
        projectId,
        workflowId,
        signal
      );
    },
  });
}
export function useCreateWorkflow(
  organizationId: string,
  projectId: string
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (variables: {
      input: CreateWorkflowInput;
      idempotencyKey: string;
    }) => {
      scope.assertSession();
      return createWorkflow(
        scope.store,
        organizationId,
        projectId,
        variables.input,
        variables.idempotencyKey
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
export function useUpdateWorkflow(
  organizationId: string,
  projectId: string
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (variables: {
      workflowId: string;
      input: UpdateWorkflowInput;
      idempotencyKey: string;
    }) => {
      scope.assertSession();
      return updateWorkflow(
        scope.store,
        organizationId,
        projectId,
        variables.workflowId,
        variables.input,
        variables.idempotencyKey
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
