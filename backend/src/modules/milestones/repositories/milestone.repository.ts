import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  requireManagedProject,
} from "../../projects/repositories/project.repository";
import {
  toDate,
  assertDateRange,
} from "../../../shared/business/business.util";
import {
  recordProjectActivity,
} from "../../../shared/business/project-activity.util";
import type {
  CreateMilestoneInput,
  UpdateMilestoneInput,
} from "../validations/milestone.schema";
export function listMilestones(
  organizationId: string,
  projectId: string
) {
  return prisma.milestone.findMany({
    where: { organizationId, projectId },
    orderBy: [
      { dueDate: "asc" },
      { id: "asc" },
    ],
    take: 100,
    include: {
      _count: {
        select: { tasks: true },
      },
    },
  });
}
export function findMilestone(
  organizationId: string,
  projectId: string,
  milestoneId: string
) {
  return prisma.milestone.findFirst({
    where: {
      id: milestoneId,
      organizationId,
      projectId,
    },
    include: {
      _count: {
        select: { tasks: true },
      },
    },
  });
}
export function createMilestone(
  tenant: TenantContext,
  projectId: string,
  input: CreateMilestoneInput
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(tx, tenant, projectId);
    const startDate = toDate(input.startDate ?? null);
    const dueDate = new Date(
      `${input.dueDate}T00:00:00.000Z`
    );
    assertDateRange(startDate, dueDate);
    const milestone = await tx.milestone.create({
      data: {
        organizationId: tenant.organizationId,
        projectId,
        createdByMembershipId: tenant.membershipId,
        name: input.name,
        description: input.description ?? null,
        startDate,
        dueDate,
      },
    });
    await recordProjectActivity(tx, tenant, {
      projectId,
      entityId: milestone.id,
      entityType: "milestone",
      eventType: "milestone.created",
      newData: {
        name: milestone.name,
        status: milestone.status,
      },
    });
    return milestone;
  }, {
    isolationLevel: "Serializable",
  });
}
export function updateMilestone(
  tenant: TenantContext,
  projectId: string,
  milestoneId: string,
  input: UpdateMilestoneInput
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(tx, tenant, projectId);
    const existing = await tx.milestone.findFirst({
      where: {
        id: milestoneId,
        organizationId: tenant.organizationId,
        projectId,
      },
    });
    if (!existing) {
      throw new AppError(
        "Milestone not found",
        404,
        "MILESTONE_NOT_FOUND"
      );
    }
    const startDate =
      input.startDate !== undefined
        ? toDate(input.startDate)
        : existing.startDate;
    const dueDate =
      input.dueDate !== undefined
        ? new Date(`${input.dueDate}T00:00:00.000Z`)
        : existing.dueDate;
    assertDateRange(startDate, dueDate);
    const status = input.status ?? existing.status;
    const milestone = await tx.milestone.update({
      where: {
        id: milestoneId,
        organizationId: tenant.organizationId,
        projectId,
      },
      data: {
        ...(input.name !== undefined
          ? { name: input.name }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        startDate,
        dueDate,
        status,
        completedAt:
          status === "COMPLETED"
            ? existing.completedAt ?? new Date()
            : null,
      },
    });
    await recordProjectActivity(tx, tenant, {
      projectId,
      entityId: milestoneId,
      entityType: "milestone",
      eventType: "milestone.updated",
      previousData: {
        name: existing.name,
        status: existing.status,
      },
      newData: {
        name: milestone.name,
        status: milestone.status,
      },
    });
    return milestone;
  }, {
    isolationLevel: "Serializable",
  });
}
