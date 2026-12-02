import {
  executeProjectWorkflows,
} from "../../workflows/services/project-workflow.service";
import {
  recordAuditEvent,
} from "../../../shared/audit/audit.util";
import { randomUUID } from "node:crypto";
import {
  enqueueRealtimeEvent,
} from "../../realtime/services/realtime-outbox.service";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  assertDateRange,
  toDate,
} from "../../../shared/business/business.util";
import {
  recordProjectActivity,
} from "../../../shared/business/project-activity.util";
import type {
  CreateProjectInput,
  UpdateProjectInput,
  ProjectListInput,
} from "../validations/project.schema";
export async function assertActiveActor(
  tx: Prisma.TransactionClient,
  tenant: TenantContext
): Promise<void> {
  const actor = await tx.membership.findFirst({
    where: {
      id: tenant.membershipId,
      organizationId: tenant.organizationId,
      userId: tenant.userId,
      role: tenant.role,
      isActive: true,
      user: { isActive: true },
      organization: { isActive: true },
    },
  });
  if (!actor) {
    throw new AppError(
      "Access denied", 403, "ACCESS_DENIED"
    );
  }
}
export async function requireManagedProject(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  projectId: string
) {
  await assertActiveActor(tx, tenant);
  const project = await tx.project.findFirst({
    where: {
      id: projectId,
      organizationId: tenant.organizationId,
    },
  });
  if (!project) {
    throw new AppError(
      "Project not found", 404, "PROJECT_NOT_FOUND"
    );
  }
  const allowed =
    tenant.role === "ORGANIZATION_OWNER" ||
    (
      tenant.role === "PROJECT_MANAGER" &&
      project.managerMembershipId === tenant.membershipId
    );
  if (!allowed) {
    throw new AppError(
      "Project access denied",
      403,
      "PROJECT_ACCESS_DENIED"
    );
  }
  return project;
}
export async function listProjects(
  tenant: TenantContext,
  input: ProjectListInput
) {
  const unrestricted =
    tenant.role === "ORGANIZATION_OWNER" ||
    tenant.role === "AUDITOR";
  const where: Prisma.ProjectWhereInput = {
    organizationId: tenant.organizationId,
    ...(input.status
      ? { status: input.status }
      : {}),
    ...(!unrestricted
      ? {
          OR: [
            {
              managerMembershipId:
                tenant.membershipId,
            },
            {
              projectMembers: {
                some: {
                  membershipId:
                    tenant.membershipId,
                },
              },
            },
          ],
        }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.project.findMany({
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
            tasks: true,
            milestones: true,
            projectMembers: true,
          },
        },
      },
    }),
    prisma.project.count({ where }),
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
export function findProject(
  organizationId: string,
  projectId: string
) {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
    },
    include: {
      _count: {
        select: {
          tasks: true,
          milestones: true,
          projectMembers: true,
        },
      },
    },
  });
}
export function createProject(
  tenant: TenantContext,
  input: CreateProjectInput
) {
  return prisma.$transaction(async (tx) => {
    await assertActiveActor(tx, tenant);
    const managerMembershipId =
      input.managerMembershipId ??
      tenant.membershipId;
    if (
      tenant.role === "PROJECT_MANAGER" &&
      managerMembershipId !== tenant.membershipId
    ) {
      throw new AppError(
        "Manager assignment denied",
        403,
        "MANAGER_ASSIGNMENT_DENIED"
      );
    }
    const manager = await tx.membership.findFirst({
      where: {
        id: managerMembershipId,
        organizationId: tenant.organizationId,
        isActive: true,
        user: { isActive: true },
        role: {
          in: [
            "ORGANIZATION_OWNER",
            "PROJECT_MANAGER",
          ],
        },
      },
    });
    if (!manager) {
      throw new AppError(
        "Invalid project manager",
        400,
        "INVALID_PROJECT_MANAGER"
      );
    }
    if (input.teamId) {
      const team = await tx.team.findFirst({
        where: {
          id: input.teamId,
          organizationId: tenant.organizationId,
          isActive: true,
        },
      });
      if (!team) {
        throw new AppError(
          "Team not found", 404, "TEAM_NOT_FOUND"
        );
      }
    }
    const startDate = toDate(input.startDate ?? null);
    const dueDate = toDate(input.dueDate ?? null);
    assertDateRange(startDate, dueDate);
    const project = await tx.project.create({
      data: {
        organizationId: tenant.organizationId,
        createdByMembershipId: tenant.membershipId,
        managerMembershipId,
        teamId: input.teamId ?? null,
        name: input.name,
        key: input.key,
        description: input.description ?? null,
        startDate,
        dueDate,
      },
    });
    await tx.projectMember.createMany({
      data: [
        {
          organizationId: tenant.organizationId,
          projectId: project.id,
          membershipId: managerMembershipId,
        },
        {
          organizationId: tenant.organizationId,
          projectId: project.id,
          membershipId: tenant.membershipId,
        },
      ],
      skipDuplicates: true,
    });
    await recordProjectActivity(tx, tenant, {
      projectId: project.id,
      entityId: project.id,
      entityType: "project",
      eventType: "project.created",
      newData: {
        name: project.name,
        status: project.status,
      },
    });
    await recordAuditEvent(tx, tenant, {
      action: "project.created",
      resourceType: "project",
      resourceId: project.id,
    });
    return project;
  }, {
    isolationLevel: "Serializable",
  });
}
export function updateProject(
  tenant: TenantContext,
  projectId: string,
  input: UpdateProjectInput
) {
  return prisma.$transaction(async (tx) => {
    const existing = await requireManagedProject(
      tx, tenant, projectId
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
    const project = await tx.project.update({
      where: {
        id: projectId,
        organizationId: tenant.organizationId,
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
      entityId: projectId,
      entityType: "project",
      eventType: "project.updated",
      previousData: {
        name: existing.name,
        status: existing.status,
      },
      newData: {
        name: project.name,
        status: project.status,
      },
    });
    await recordAuditEvent(tx, tenant, {
      action: "project.updated",
      resourceType: "project",
      resourceId: projectId,
    });
    await executeProjectWorkflows(
      tx,
      project,
      existing
    );
    await enqueueRealtimeEvent(tx, {
      organizationId: tenant.organizationId,
      projectId,
      entityId: projectId,
      eventKey: randomUUID(),
      eventType: "project.updated",
    });
    await createOutboxEvent(tx, {
      organizationId: tenant.organizationId,
      eventKey: `analytics-${randomUUID()}`,
      aggregateType: "project",
      aggregateId: projectId,
      payload: {
        eventType: "analytics.requested",
        projectId,
      },
    });
    return project;
  }, {
    isolationLevel: "Serializable",
  });
}
export function listProjectMembers(
  organizationId: string,
  projectId: string
) {
  return prisma.projectMember.findMany({
    where: {
      organizationId,
      projectId,
      membership: {
        isActive: true,
        user: { isActive: true },
      },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      membershipId: true,
      createdAt: true,
      membership: {
        select: {
          role: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });
}
export function addProjectMember(
  tenant: TenantContext,
  projectId: string,
  membershipId: string
) {
  return prisma.$transaction(async (tx) => {
    await requireManagedProject(tx, tenant, projectId);
    const member = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId: tenant.organizationId,
        isActive: true,
        user: { isActive: true },
      },
    });
    if (!member) {
      throw new AppError(
        "Membership not found",
        404,
        "MEMBERSHIP_NOT_FOUND"
      );
    }
    const result = await tx.projectMember.createMany({
      data: {
        organizationId: tenant.organizationId,
        projectId,
        membershipId,
      },
      skipDuplicates: true,
    });
    if (result.count === 1) {
      await recordProjectActivity(tx, tenant, {
        projectId,
        entityId: membershipId,
        entityType: "project_member",
        eventType: "project.member_added",
        newData: { membershipId },
      });
    await recordAuditEvent(tx, tenant, {
      action: "project.member_added",
      resourceType: "project_member",
      resourceId: membershipId,
    });
    }
    return tx.projectMember.findUniqueOrThrow({
      where: {
        organizationId_projectId_membershipId: {
          organizationId: tenant.organizationId,
          projectId,
          membershipId,
        },
      },
    });
  }, {
    isolationLevel: "Serializable",
  });
}
export function removeProjectMember(
  tenant: TenantContext,
  projectId: string,
  membershipId: string
) {
  return prisma.$transaction(async (tx) => {
    const project = await requireManagedProject(
      tx, tenant, projectId
    );
    if (project.managerMembershipId === membershipId) {
      throw new AppError(
        "Cannot remove the project manager",
        409,
        "CANNOT_REMOVE_PROJECT_MANAGER"
      );
    }
    const assignedTasks = await tx.task.count({
      where: {
        organizationId: tenant.organizationId,
        projectId,
        assigneeMembershipId: membershipId,
        status: {
          notIn: ["COMPLETED", "CANCELLED"],
        },
      },
    });
    if (assignedTasks > 0) {
      throw new AppError(
        "Reassign active tasks before removing member",
        409,
        "MEMBER_HAS_ACTIVE_TASKS"
      );
    }
    const result = await tx.projectMember.deleteMany({
      where: {
        organizationId: tenant.organizationId,
        projectId,
        membershipId,
      },
    });
    if (result.count === 1) {
      await recordProjectActivity(tx, tenant, {
        projectId,
        entityId: membershipId,
        entityType: "project_member",
        eventType: "project.member_removed",
        previousData: { membershipId },
      });
    await recordAuditEvent(tx, tenant, {
      action: "project.member_removed",
      resourceType: "project_member",
      resourceId: membershipId,
    });
    }
  }, {
    isolationLevel: "Serializable",
  });
}
