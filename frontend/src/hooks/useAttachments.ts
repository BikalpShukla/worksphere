"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useProjectScope } from "./useProjectScope";
import {
  getAttachments,
  getAttachment,
  uploadAttachment,
  deleteAttachment,
} from "@/services/attachment.service";
import type {
  PaginationInput,
} from "@/types/business.types";
export function useAttachments(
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
      "attachments",
      "list",
      filters,
    ],
    enabled: scope.enabled && Boolean(taskId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getAttachments(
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
export function useAttachment(
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string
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
      "attachments",
      "detail",
      attachmentId,
    ],
    enabled:
      scope.enabled &&
      Boolean(taskId && attachmentId),
    retry: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getAttachment(
        scope.store,
        organizationId,
        projectId,
        taskId,
        attachmentId,
        signal
      );
    },
  });
}
export function useUploadAttachment(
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
    gcTime: 0,
    mutationFn: (file: File) => {
      scope.assertSession();
      return uploadAttachment(
        scope.store,
        organizationId,
        projectId,
        taskId,
        file
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
export function useDeleteAttachment(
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
    mutationFn: (attachmentId: string) => {
      scope.assertSession();
      return deleteAttachment(
        scope.store,
        organizationId,
        projectId,
        taskId,
        attachmentId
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
  getAttachmentDownload,
} from "@/services/attachment.service";
export function useDownloadAttachment(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  return async (attachmentId: string) => {
    scope.assertSession();
    const result = await getAttachmentDownload(
      scope.store,
      organizationId,
      projectId,
      taskId,
      attachmentId
    );
    scope.assertSession();
    const url = new URL(result.downloadUrl);
    if (
      window.location.protocol === "https:" &&
      url.protocol !== "https:"
    ) {
      throw new Error("Insecure attachment download");
    }
    const link = document.createElement("a");
    link.href = url.href;
    link.download = result.fileName;
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
  };
}
