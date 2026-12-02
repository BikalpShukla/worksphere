import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  assertActiveActor,
} from "../../projects/repositories/project.repository";
import {
  recordAuditEvent,
} from "../../../shared/audit/audit.util";
import {
  enqueueRealtimeEvent,
} from "../../realtime/services/realtime-outbox.service";
import type {
  AttachmentListInput,
  AttachmentUploadInput,
} from "../validations/attachment.schema";
const attachmentSelect = {
  id: true,
  organizationId: true,
  taskId: true,
  uploadedByMembershipId: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  checksum: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AttachmentSelect;
type AttachmentRecord = Prisma.AttachmentGetPayload<{
  select: typeof attachmentSelect;
}>;
function serializeAttachment(item: AttachmentRecord) {
  return {
    ...item,
    fileSize: Number(item.fileSize),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
async function assertWriteAccess(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  projectId: string,
  taskId: string
) {
  await assertActiveActor(tx, tenant);
  const task = await tx.task.findFirst({
    where: {
      id: taskId,
      organizationId: tenant.organizationId,
      projectId,
    },
    include: {
      project: {
        include: {
          projectMembers: {
            where: {
              membershipId: tenant.membershipId,
            },
            take: 1,
          },
        },
      },
    },
  });
  if (!task) {
    throw new AppError(
      "Task not found", 404, "TASK_NOT_FOUND"
    );
  }
  const allowed =
    tenant.role === "ORGANIZATION_OWNER" ||
    (
      ["PROJECT_MANAGER", "TEAM_MEMBER"].includes(
        tenant.role
      ) &&
      (
        task.project.managerMembershipId ===
          tenant.membershipId ||
        task.project.projectMembers.length > 0
      )
    );
  if (!allowed) {
    throw new AppError(
      "Attachment access denied",
      403,
      "ATTACHMENT_ACCESS_DENIED"
    );
  }
  return task;
}
export async function listAttachments(
  tenant: TenantContext,
  taskId: string,
  input: AttachmentListInput
) {
  const where = {
    organizationId: tenant.organizationId,
    taskId,
    status: "AVAILABLE" as const,
    deletedAt: null,
  };
  const [items, total] = await prisma.$transaction([
    prisma.attachment.findMany({
      where,
      select: attachmentSelect,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
    }),
    prisma.attachment.count({ where }),
  ], {
    isolationLevel: "RepeatableRead",
  });
  return {
    items: items.map(serializeAttachment),
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
export async function findAttachment(
  tenant: TenantContext,
  taskId: string,
  attachmentId: string
) {
  const item = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      organizationId: tenant.organizationId,
      taskId,
      status: "AVAILABLE",
      deletedAt: null,
    },
  });
  if (!item) {
    throw new AppError(
      "Attachment not found",
      404,
      "ATTACHMENT_NOT_FOUND"
    );
  }
  return item;
}
export async function getAttachmentMetadata(
  tenant: TenantContext,
  taskId: string,
  attachmentId: string
) {
  const item = await findAttachment(
    tenant, taskId, attachmentId
  );
  const {
    storageKey: _storageKey,
    deletedAt: _deletedAt,
    ...metadata
  } = item;
  return serializeAttachment(metadata);
}
export function createPendingAttachment(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  input: AttachmentUploadInput,
  fileSize: number,
  checksum: string
) {
  return prisma.$transaction(async tx => {
    await assertWriteAccess(
      tx, tenant, projectId, taskId
    );
    const id = randomUUID();
    return tx.attachment.create({
      data: {
        id,
        organizationId: tenant.organizationId,
        taskId,
        uploadedByMembershipId: tenant.membershipId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSize: BigInt(fileSize),
        checksum,
        storageKey: [
          tenant.organizationId,
          projectId,
          taskId,
          id,
        ].join("/"),
        status: "PENDING",
      },
    });
  }, {
    isolationLevel: "Serializable",
  });
}
export function completeAttachment(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  attachmentId: string
) {
  return prisma.$transaction(async tx => {
    await assertWriteAccess(
      tx, tenant, projectId, taskId
    );
    const changed = await tx.attachment.updateMany({
      where: {
        id: attachmentId,
        organizationId: tenant.organizationId,
        taskId,
        uploadedByMembershipId: tenant.membershipId,
        status: "PENDING",
      },
      data: {
        status: "AVAILABLE",
      },
    });
    if (changed.count !== 1) {
      throw new AppError(
        "Attachment state conflict",
        409,
        "ATTACHMENT_STATE_CONFLICT"
      );
    }
    const item = await tx.attachment.findFirstOrThrow({
      where: {
        id: attachmentId,
        organizationId: tenant.organizationId,
        taskId,
      },
      select: attachmentSelect,
    });
    await tx.activityEvent.create({
      data: {
        organizationId: tenant.organizationId,
        projectId,
        taskId,
        actorMembershipId: tenant.membershipId,
        entityType: "attachment",
        entityId: item.id,
        eventType: "attachment.created",
        eventKey: `attachment-created-${item.id}`,
        newData: {
          attachmentId: item.id,
          fileName: item.fileName,
          fileSize: Number(item.fileSize),
        },
      },
    });
    await recordAuditEvent(tx, tenant, {
      action: "attachment.created",
      resourceType: "attachment",
      resourceId: item.id,
    });
    await enqueueRealtimeEvent(tx, {
      organizationId: tenant.organizationId,
      projectId,
      entityId: taskId,
      eventKey: `attachment-created-${item.id}`,
      eventType: "task.updated",
    });
    return serializeAttachment(item);
  }, {
    isolationLevel: "Serializable",
  });
}
export async function markAttachmentFailed(
  tenant: TenantContext,
  taskId: string,
  attachmentId: string
) {
  await prisma.attachment.updateMany({
    where: {
      id: attachmentId,
      organizationId: tenant.organizationId,
      taskId,
      uploadedByMembershipId: tenant.membershipId,
      status: "PENDING",
    },
    data: {
      status: "FAILED",
    },
  });
}
export function markAttachmentDeleted(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  attachmentId: string
) {
  return prisma.$transaction(async tx => {
    const task = await assertWriteAccess(
      tx, tenant, projectId, taskId
    );
    const item = await tx.attachment.findFirst({
      where: {
        id: attachmentId,
        organizationId: tenant.organizationId,
        taskId,
        status: {
          in: ["AVAILABLE", "DELETED"],
        },
      },
    });
    if (!item) {
      throw new AppError(
        "Attachment not found",
        404,
        "ATTACHMENT_NOT_FOUND"
      );
    }
    const allowed =
      tenant.role === "ORGANIZATION_OWNER" ||
      (
        tenant.role === "PROJECT_MANAGER" &&
        task.project.managerMembershipId ===
          tenant.membershipId
      ) ||
      item.uploadedByMembershipId ===
        tenant.membershipId;
    if (!allowed) {
      throw new AppError(
        "Attachment deletion denied",
        403,
        "ATTACHMENT_DELETE_DENIED"
      );
    }
    if (item.status === "DELETED") {
      return item.storageKey;
    }
    const changed = await tx.attachment.updateMany({
      where: {
        id: item.id,
        organizationId: tenant.organizationId,
        taskId,
        status: "AVAILABLE",
      },
      data: {
        status: "DELETED",
        deletedAt: new Date(),
      },
    });
    if (changed.count !== 1) {
      throw new AppError(
        "Attachment state conflict",
        409,
        "ATTACHMENT_STATE_CONFLICT"
      );
    }
    await tx.activityEvent.create({
      data: {
        organizationId: tenant.organizationId,
        projectId,
        taskId,
        actorMembershipId: tenant.membershipId,
        entityType: "attachment",
        entityId: item.id,
        eventType: "attachment.deleted",
        eventKey: `attachment-deleted-${item.id}`,
      },
    });
    await recordAuditEvent(tx, tenant, {
      action: "attachment.deleted",
      resourceType: "attachment",
      resourceId: item.id,
    });
    await enqueueRealtimeEvent(tx, {
      organizationId: tenant.organizationId,
      projectId,
      entityId: taskId,
      eventKey: `attachment-deleted-${item.id}`,
      eventType: "task.updated",
    });
    return item.storageKey;
  }, {
    isolationLevel: "Serializable",
  });
}
