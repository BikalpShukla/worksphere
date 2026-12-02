import {
  executeTaskWorkflows,
} from "../../workflows/services/workflow-engine.service";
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
  requireManagedProject,
} from "../../projects/repositories/project.repository";
import {
  toDate,
  assertDateRange,
} from "../../../shared/business/business.util";
import {
  executeIdempotent,
} from "../../../shared/idempotency/idempotency.util";
import {
  recordTaskEffects,
  taskSnapshot,
} from "../services/task-effects.service";
import type {
  CreateTaskInput,
  UpdateTaskInput,
  TaskListInput,
} from "../validations/task.schema";
async function assertTaskRelationships(
  tx: Prisma.TransactionClient,
  organizationId: string,
  projectId: string,
  milestoneId: string | null,
  assigneeMembershipId: string | null
) {
  if (milestoneId) {
    const milestone = await tx.milestone.findFirst({
      where: {
        id: milestoneId,
        organizationId,
        projectId,
      },
    });
    if (!milestone) {
      throw new AppError(
        "Milestone not found",
        404,
        "MILESTONE_NOT_FOUND"
      );
    }
  }
  if (assigneeMembershipId) {
    const member = await tx.projectMember.findFirst({
      where: {
        organizationId,
        projectId,
        membershipId: assigneeMembershipId,
        membership: {
          isActive: true,
          user: { isActive: true },
          role: {
            in: [
              "ORGANIZATION_OWNER",
              "PROJECT_MANAGER",
              "TEAM_MEMBER",
            ],
          },
        },
      },
    });
    if (!member) {
      throw new AppError(
        "Assignee must be an active project member",
        400,
        "INVALID_TASK_ASSIGNEE"
      );
    }
  }
}
export async function listTasks(
  tenant: TenantContext,
  projectId: string,
  input: TaskListInput
) {
  const where: Prisma.TaskWhereInput = {
    organizationId: tenant.organizationId,
    projectId,
    ...(input.status
      ? { status: input.status }
      : {}),
    ...(input.priority
      ? { priority: input.priority }
      : {}),
    ...(input.assigneeMembershipId
      ? { assigneeMembershipId: input.assigneeMembershipId }
      : {}),
    ...(input.milestoneId
      ? { milestoneId: input.milestoneId }
      : {}),
    ...(input.parentTaskId
      ? { parentTaskId: input.parentTaskId }
      : {}),
    ...(input.search
      ? {
          OR: [
            {
              title: {
                contains: input.search,
                mode: "insensitive",
              },
            },
            {
              description: {
                contains: input.search,
                mode: "insensitive",
              },
            },
          ],
        }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.task.findMany({
      where,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
      include: {
        _count: {
          select: {
            subtasks: true,
            comments: true,
            attachments: true,
          },
        },
      },
    }),
    prisma.task.count({ where }),
  ], {
    isolationLevel: "RepeatableRead",
  });
  return {
    items,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
export function findTask(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      organizationId,
      projectId,
    },
    include: {
      _count: {
        select: {
          subtasks: true,
          comments: true,
          attachments: true,
        },
      },
    },
  });
}
export function createTask(
  tenant: TenantContext,
  projectId: string,
  input: CreateTaskInput,
  idempotencyKey: string
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(
      tx, tenant, projectId
    );
    return executeIdempotent(tx, tenant, {
      key: idempotencyKey,
      operation: `task.create.${projectId}`,
      payload: input,
      responseStatus: 201,
    }, async () => {
      const milestoneId = input.milestoneId ?? null;
      const assigneeMembershipId =
        input.assigneeMembershipId ?? null;
      const parentTaskId = input.parentTaskId ?? null;
      await assertTaskRelationships(
        tx,
        tenant.organizationId,
        projectId,
        milestoneId,
        assigneeMembershipId
      );
      if (parentTaskId) {
        const parent = await tx.task.findFirst({
          where: {
            id: parentTaskId,
            organizationId: tenant.organizationId,
            projectId,
          },
        });
        if (!parent) {
          throw new AppError(
            "Parent task not found",
            404,
            "PARENT_TASK_NOT_FOUND"
          );
        }
        if (
          parent.parentTaskId ||
          parent.status === "COMPLETED" ||
          parent.status === "CANCELLED"
        ) {
          throw new AppError(
            "Invalid parent task",
            409,
            "INVALID_PARENT_TASK"
          );
        }
      }
      const startDate = toDate(input.startDate ?? null);
      const dueDate = toDate(input.dueDate ?? null);
      assertDateRange(startDate, dueDate);
      const task = await tx.task.create({
        data: {
          organizationId: tenant.organizationId,
          projectId,
          milestoneId,
          parentTaskId,
          assigneeMembershipId,
          createdByMembershipId: tenant.membershipId,
          title: input.title,
          description: input.description ?? null,
          priority: input.priority,
          startDate,
          dueDate,
        },
      });
      await recordTaskEffects(tx, tenant, task);
      await executeTaskWorkflows(tx, task);
      return taskSnapshot(task);
    });
  }, {
    isolationLevel: "Serializable",
  });
}
export function updateTask(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  input: UpdateTaskInput,
  idempotencyKey: string
) {
  return prisma.$transaction(async (tx) => {
    await assertActiveActor(tx, tenant);
    const existing = await tx.task.findFirst({
      where: {
        id: taskId,
        organizationId: tenant.organizationId,
        projectId,
      },
    });
    if (!existing) {
      throw new AppError(
        "Task not found",
        404,
        "TASK_NOT_FOUND"
      );
    }
    if (tenant.role === "TEAM_MEMBER") {
      const member = await tx.projectMember.findFirst({
        where: {
          organizationId: tenant.organizationId,
          projectId,
          membershipId: tenant.membershipId,
        },
      });
      if (
        !member ||
        existing.assigneeMembershipId !== tenant.membershipId
      ) {
        throw new AppError(
          "Task access denied",
          403,
          "TASK_ACCESS_DENIED"
        );
      }
      const allowedFields = ["version", "status"];
      if (
        Object.keys(input).some(
          (key) => !allowedFields.includes(key)
        )
      ) {
        throw new AppError(
          "Team members can update task status only",
          403,
          "TASK_FIELD_ACCESS_DENIED"
        );
      }
    } else {
      await requireManagedProject(
        tx, tenant, projectId
      );
    }
    return executeIdempotent(tx, tenant, {
      key: idempotencyKey,
      operation: `task.update.${taskId}`,
      payload: { projectId, ...input },
      responseStatus: 200,
    }, async () => {
      if (existing.version !== input.version) {
        throw new AppError(
          "Task has changed. Refresh and retry.",
          409,
          "TASK_VERSION_CONFLICT"
        );
      }
      const milestoneId =
        input.milestoneId !== undefined
          ? input.milestoneId
          : existing.milestoneId;
      const assigneeMembershipId =
        input.assigneeMembershipId !== undefined
          ? input.assigneeMembershipId
          : existing.assigneeMembershipId;
      await assertTaskRelationships(
        tx,
        tenant.organizationId,
        projectId,
        milestoneId,
        assigneeMembershipId
      );
      const startDate =
        input.startDate !== undefined
          ? toDate(input.startDate)
          : existing.startDate;
      const dueDate =
        input.dueDate !== undefined
          ? toDate(input.dueDate)
          : existing.dueDate;
      assertDateRange(startDate, dueDate);
      const status = input.status ?? existing.status;
      if (status === "COMPLETED") {
        const incompleteSubtasks = await tx.task.count({
          where: {
            organizationId: tenant.organizationId,
            projectId,
            parentTaskId: taskId,
            status: {
              notIn: ["COMPLETED", "CANCELLED"],
            },
          },
        });
        if (incompleteSubtasks > 0) {
          throw new AppError(
            "Complete subtasks before completing parent task",
            409,
            "INCOMPLETE_SUBTASKS"
          );
        }
      }
      if (
        existing.parentTaskId &&
        status !== "COMPLETED" &&
        status !== "CANCELLED"
      ) {
        const parent = await tx.task.findFirst({
          where: {
            id: existing.parentTaskId,
            organizationId: tenant.organizationId,
            projectId,
          },
        });
        if (
          !parent ||
          parent.status === "COMPLETED" ||
          parent.status === "CANCELLED"
        ) {
          throw new AppError(
            "Parent task must be reopened first",
            409,
            "PARENT_TASK_CLOSED"
          );
        }
      }
      const updated = await tx.task.updateMany({
        where: {
          id: taskId,
          organizationId: tenant.organizationId,
          projectId,
          version: input.version,
        },
        data: {
          ...(input.title !== undefined
            ? { title: input.title }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          priority: input.priority ?? existing.priority,
          status,
          milestoneId,
          assigneeMembershipId,
          startDate,
          dueDate,
          completedAt:
            status === "COMPLETED"
              ? existing.completedAt ?? new Date()
              : null,
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) {
        throw new AppError(
          "Task has changed. Refresh and retry.",
          409,
          "TASK_VERSION_CONFLICT"
        );
      }
      const task = await tx.task.findFirstOrThrow({
        where: {
          id: taskId,
          organizationId: tenant.organizationId,
          projectId,
        },
      });
      await recordTaskEffects(tx, tenant, task, existing);
      await executeTaskWorkflows(tx, task, existing);
      return taskSnapshot(task);
    });
  }, {
    isolationLevel: "Serializable",
  });
}

