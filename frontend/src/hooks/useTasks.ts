"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useAppStore,
  useAppSelector,
} from "@/store/hooks";
import {
  projectQueryKeys,
} from "@/lib/realtime/project-query-keys";
import {
  getTasks,
  getTask,
  createTask,
  updateTask,
  type TaskFilters,
} from "@/services/task.service";
import type {
  CreateTaskInput,
  UpdateTaskInput,
} from "@/types/business.types";
function useTaskScope(
  organizationId: string,
  projectId: string
) {
  const store = useAppStore();
  const auth = useAppSelector(state => state.auth);
  const userId = auth.user?.id ?? "";
  const sessionId = auth.sessionId ?? "";
  const enabled =
    auth.status === "authenticated" &&
    Boolean(
      userId &&
      sessionId &&
      organizationId &&
      projectId
    );
  const key = projectQueryKeys.tasks(
    userId,
    sessionId,
    organizationId,
    projectId
  );
  function assertSession() {
    const current = store.getState().auth;
    if (
      !enabled ||
      current.status !== "authenticated" ||
      current.user?.id !== userId ||
      current.sessionId !== sessionId
    ) {
      throw new Error("Authentication session changed");
    }
  }
  return {
    store,
    enabled,
    key,
    assertSession,
  };
}
export function useTasks(
  organizationId: string,
  projectId: string,
  filters: TaskFilters = {}
) {
  const scope = useTaskScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [...scope.key, "list", filters],
    enabled: scope.enabled,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getTasks(
        scope.store,
        organizationId,
        projectId,
        filters,
        signal
      );
    },
  });
}
export function useTask(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  const scope = useTaskScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [...scope.key, "detail", taskId],
    enabled: scope.enabled && Boolean(taskId),
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getTask(
        scope.store,
        organizationId,
        projectId,
        taskId,
        signal
      );
    },
  });
}
export function useCreateTask(
  organizationId: string,
  projectId: string
) {
  const scope = useTaskScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (variables: {
      input: CreateTaskInput;
      idempotencyKey: string;
    }) => {
      scope.assertSession();
      return createTask(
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
export function useUpdateTask(
  organizationId: string,
  projectId: string
) {
  const scope = useTaskScope(
    organizationId,
    projectId
  );
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (variables: {
      taskId: string;
      input: UpdateTaskInput;
      idempotencyKey: string;
    }) => {
      scope.assertSession();
      return updateTask(
        scope.store,
        organizationId,
        projectId,
        variables.taskId,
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
