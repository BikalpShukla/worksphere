import { createHash } from "node:crypto";
import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  authorizeTask,
} from "../../authorization/services/resource.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  validateId,
  parseInput,
  handleDatabaseError,
} from "../../../shared/business/business.util";
import {
  STORAGE_LIMITS,
} from "../../storage/config/storage.config";
import {
  uploadObject,
  deleteObject,
  createDownloadUrl,
} from "../../storage/services/storage.service";
import {
  attachmentUploadSchema,
  attachmentListSchema,
} from "../validations/attachment.schema";
import * as repository from
  "../repositories/attachment.repository";
async function validateScope(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown
) {
  const pid = validateId(projectId);
  const tid = validateId(taskId);
  const task = await authorizeTask(
    tenant, tid, "read"
  );
  if (
    task.projectId.toLowerCase() !== pid.toLowerCase()
  ) {
    throw new AppError(
      "Task not found", 404, "TASK_NOT_FOUND"
    );
  }
  return { pid, tid };
}
function validateFileContent(
  content: Buffer,
  mimeType: string
): void {
  let valid = false;
  switch (mimeType) {
    case "application/pdf":
      valid =
        content.subarray(0, 5).toString() === "%PDF-";
      break;
    case "image/jpeg":
      valid =
        content.subarray(0, 3).toString("hex") ===
        "ffd8ff";
      break;
    case "image/png":
      valid =
        content.subarray(0, 8).toString("hex") ===
        "89504e470d0a1a0a";
      break;
    case "image/webp":
      valid =
        content.subarray(0, 4).toString() === "RIFF" &&
        content.subarray(8, 12).toString() === "WEBP";
      break;
    case "text/plain":
    case "text/csv":
      try {
        const text = new TextDecoder(
          "utf-8", { fatal: true }
        ).decode(content);
        valid = !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(
          text
        );
      } catch {
        valid = false;
      }
      break;
    default:
      valid = false;
  }
  if (!valid) {
    throw new AppError(
      "Unsupported or invalid file content",
      400,
      "INVALID_ATTACHMENT_CONTENT"
    );
  }
}
export async function authorizeUpload(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ATTACHMENT_CREATE
  );
  return validateScope(
    tenant, projectId, taskId
  );
}
export async function listAttachments(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ATTACHMENT_READ
  );
  const { tid } = await validateScope(
    tenant, projectId, taskId
  );
  return repository.listAttachments(
    tenant,
    tid,
    parseInput(attachmentListSchema, query)
  );
}
export async function getAttachment(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  attachmentId: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ATTACHMENT_READ
  );
  const { tid } = await validateScope(
    tenant, projectId, taskId
  );
  return repository.getAttachmentMetadata(
    tenant, tid, validateId(attachmentId)
  );
}
export async function uploadAttachment(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  file: Express.Multer.File | undefined
) {
  const { pid, tid } = await authorizeUpload(
    tenant, projectId, taskId
  );
  if (!file) {
    throw new AppError(
      "Attachment file required",
      400,
      "ATTACHMENT_FILE_REQUIRED"
    );
  }
  if (
    file.buffer.length === 0 ||
    file.buffer.length > STORAGE_LIMITS.MAX_FILE_SIZE
  ) {
    throw new AppError(
      "Invalid attachment size",
      400,
      "INVALID_ATTACHMENT_SIZE"
    );
  }
  const input = parseInput(
    attachmentUploadSchema,
    {
      fileName: file.originalname,
      mimeType: file.mimetype,
    }
  );
  validateFileContent(
    file.buffer, input.mimeType
  );
  const checksum = createHash("sha256")
    .update(file.buffer)
    .digest("hex");
  try {
    const pending =
      await repository.createPendingAttachment(
        tenant,
        pid,
        tid,
        input,
        file.buffer.length,
        checksum
      );
    try {
      await uploadObject(
        pending.storageKey,
        file.buffer
      );
    } catch (error) {
      await repository.markAttachmentFailed(
        tenant, tid, pending.id
      ).catch(() => undefined);
      await deleteObject(
        pending.storageKey
      ).catch(() => undefined);
      throw error;
    }
    // Do not delete the object if the database commit
    // outcome is uncertain. Reconcile pending rows later.
    return await repository.completeAttachment(
      tenant, pid, tid, pending.id
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function downloadAttachment(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  attachmentId: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ATTACHMENT_READ
  );
  const { tid } = await validateScope(
    tenant, projectId, taskId
  );
  const item = await repository.findAttachment(
    tenant, tid, validateId(attachmentId)
  );
  return {
    attachmentId: item.id,
    fileName: item.fileName,
    downloadUrl: await createDownloadUrl(
      item.storageKey
    ),
    expiresIn:
      STORAGE_LIMITS.DOWNLOAD_URL_EXPIRY_SECONDS,
  };
}
export async function removeAttachment(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  attachmentId: unknown
) {
  const { pid, tid } = await authorizeUpload(
    tenant, projectId, taskId
  );
  try {
    const storageKey =
      await repository.markAttachmentDeleted(
        tenant,
        pid,
        tid,
        validateId(attachmentId)
      );
    await deleteObject(storageKey);
  } catch (error) {
    handleDatabaseError(error);
  }
}
