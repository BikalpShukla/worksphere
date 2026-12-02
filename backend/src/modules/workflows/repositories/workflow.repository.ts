import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  requireManagedProject,
} from "../../projects/repositories/project.repository";
import {
  executeIdempotent,
} from "../../../shared/idempotency/idempotency.util";
import type {
  CreateWorkflowInput,
  UpdateWorkflowInput,
  WorkflowListInput,
} from "../validations/workflow.schema";
export async function listWorkflows(
  tenant: TenantContext,
  projectId: string,
  input: WorkflowListInput
) {
  const where = {
    organizationId: tenant.organizationId,
    projectId,
  };
  const [items, total] = await prisma.$transaction([
    prisma.workflowRule.findMany({
      where,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
    }),
    prisma.workflowRule.count({ where }),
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
export async function findWorkflow(
  tenant: TenantContext,
  projectId: string,
  workflowId: string
) {
  const rule = await prisma.workflowRule.findFirst({
    where: {
      id: workflowId,
      organizationId: tenant.organizationId,
      projectId,
    },
  });
  if (!rule) {
    throw new AppError(
      "Workflow not found",
      404,
      "WORKFLOW_NOT_FOUND"
    );
  }
  return rule;
}
export function createWorkflow(
  tenant: TenantContext,
  projectId: string,
  input: CreateWorkflowInput,
  key: string
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(
      tx, tenant, projectId
    );
    return executeIdempotent(tx, tenant, {
      key,
      operation: `workflow.create.${projectId}`,
      payload: input,
      responseStatus: 201,
    }, async () => {
      const rule = await tx.workflowRule.create({
        data: {
          organizationId: tenant.organizationId,
          projectId,
          createdByMembershipId: tenant.membershipId,
          name: input.name,
          description: input.description ?? null,
          triggerType: input.triggerType,
          conditions: input.conditions,
          actions: input.actions,
          isActive: input.isActive,
        },
      });
      return JSON.parse(
        JSON.stringify(rule)
      ) as Prisma.InputJsonObject;
    });
  }, {
    isolationLevel: "Serializable",
  });
}
export function updateWorkflow(
  tenant: TenantContext,
  projectId: string,
  workflowId: string,
  input: UpdateWorkflowInput,
  key: string
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(
      tx, tenant, projectId
    );
    return executeIdempotent(tx, tenant, {
      key,
      operation: `workflow.update.${workflowId}`,
      payload: { projectId, ...input },
      responseStatus: 200,
    }, async () => {
      const where = {
        id: workflowId,
        organizationId: tenant.organizationId,
        projectId,
      };
      const existing = await tx.workflowRule.findFirst({
        where,
      });
      if (!existing) {
        throw new AppError(
          "Workflow not found",
          404,
          "WORKFLOW_NOT_FOUND"
        );
      }
      if (existing.version !== input.version) {
        throw new AppError(
          "Workflow has changed. Refresh and retry.",
          409,
          "WORKFLOW_VERSION_CONFLICT"
        );
      }
      const result = await tx.workflowRule.updateMany({
        where: {
          ...where,
          version: input.version,
        },
        data: {
          ...(input.name !== undefined
            ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description } : {}),
          ...(input.triggerType !== undefined
            ? { triggerType: input.triggerType } : {}),
          ...(input.conditions !== undefined
            ? { conditions: input.conditions } : {}),
          ...(input.actions !== undefined
            ? { actions: input.actions } : {}),
          ...(input.isActive !== undefined
            ? { isActive: input.isActive } : {}),
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) {
        throw new AppError(
          "Workflow version conflict",
          409,
          "WORKFLOW_VERSION_CONFLICT"
        );
      }
      const rule = await tx.workflowRule.findFirstOrThrow({
        where,
      });
      return JSON.parse(
        JSON.stringify(rule)
      ) as Prisma.InputJsonObject;
    });
  }, {
    isolationLevel: "Serializable",
  });
}
