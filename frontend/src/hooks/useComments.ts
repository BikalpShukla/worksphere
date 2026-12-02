"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useProjectScope } from "./useProjectScope";
import {
  getComments,
  createComment,
} from "@/services/comment.service";
import type {
  CreateCommentInput,
  PaginationInput,
} from "@/types/business.types";
export function useComments(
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
      "comments",
      filters,
    ],
    enabled: scope.enabled && Boolean(taskId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getComments(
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
export function useCreateComment(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (variables: {
      input: CreateCommentInput;
      idempotencyKey: string;
    }) => {
      scope.assertSession();
      return createComment(
        scope.store,
        organizationId,
        projectId,
        taskId,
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
