import { z } from "zod";
import type { AppStore } from "@/store";
import {
  authenticatedRequest,
} from "@/lib/authenticated-api-client";
import {
  businessRequest,
  taskPath,
  queryString,
} from "@/lib/business-api";
import {
  attachmentSchema,
  paginatedSchema,
  paginationInputSchema,
  ALLOWED_ATTACHMENT_TYPES,
  MAX_ATTACHMENT_SIZE,
  type PaginationInput,
} from "@/types/business.types";
function attachmentsPath(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  return `${taskPath(organizationId, projectId, taskId)}/attachments`;
}
function attachmentPath(
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string
) {
  return `${attachmentsPath(organizationId, projectId, taskId)}/${z.uuid().parse(attachmentId)}`;
}
export function getAttachments(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  filters: PaginationInput = {},
  signal?: AbortSignal
) {
  const path = attachmentsPath(
    organizationId,
    projectId,
    taskId
  );
  return businessRequest(
    store,
    `${path}${queryString(paginationInputSchema.parse(filters))}`,
    paginatedSchema(attachmentSchema),
    { signal }
  );
}
export function getAttachment(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    attachmentPath(
      organizationId,
      projectId,
      taskId,
      attachmentId
    ),
    attachmentSchema,
    { signal }
  );
}
export function uploadAttachment(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  file: File
) {
  if (
    file.size === 0 ||
    file.size > MAX_ATTACHMENT_SIZE
  ) {
    throw new Error(
      "Attachment must be between 1 byte and 10 MB"
    );
  }
  z.enum(ALLOWED_ATTACHMENT_TYPES).parse(file.type);
  const fileName = file.name.trim();
  if (
    !fileName ||
    fileName.length > 255 ||
    /[<>:"/\\|?*\x00-\x1F\x7F]/.test(fileName) ||
    fileName.startsWith(".") ||
    fileName.endsWith(".")
  ) {
    throw new Error("Invalid attachment filename");
  }
  const formData = new FormData();
  formData.append("file", file, fileName);
  return businessRequest(
    store,
    attachmentsPath(
      organizationId,
      projectId,
      taskId
    ),
    attachmentSchema,
    {
      method: "POST",
      body: formData,
    }
  );
}
export function deleteAttachment(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string
) {
  return authenticatedRequest(
    store,
    attachmentPath(
      organizationId,
      projectId,
      taskId,
      attachmentId
    ),
    z.undefined(),
    { method: "DELETE" }
  );
}
const attachmentDownloadSchema = z.object({
  attachmentId: z.uuid(),
  fileName: z.string(),
  downloadUrl: z.url().refine(value => {
    const url = new URL(value);
    return (
      (url.protocol === "https:" ||
       url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  }, "Invalid attachment download URL"),
  expiresIn: z.number().int().positive(),
});
export function getAttachmentDownload(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${attachmentPath(organizationId, projectId, taskId, attachmentId)}/download`,
    attachmentDownloadSchema,
    { signal }
  );
}
