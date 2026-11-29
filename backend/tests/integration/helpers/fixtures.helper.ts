
import { randomUUID } from "node:crypto";

import type { Prisma } from "../../../src/generated/prisma/client";

import {
  OrganizationRole,
  ProjectStatus,
  MilestoneStatus,
  TaskStatus,
  TaskPriority,
} from "../../../src/generated/prisma/enums";

import { prisma } from "./database.helper";

// ------------------------------------------
// 1. Transaction-based test isolation
// ------------------------------------------

class TestRollback extends Error {
  constructor() {
    super("Rollback integration test fixtures");
    this.name = "TestRollback";
  }
}

export async function withTestTransaction(
  callback: (tx: Prisma.TransactionClient) => Promise<void>
): Promise<void> {
  const rollback = new TestRollback();

  try {
    await prisma.$transaction(
      async (tx) => {
        await callback(tx);

        // Always rollback successful test transactions.
        throw rollback;
      },
      {
        maxWait: 10000,
        timeout: 15000,
      }
    );
  } catch (error) {
    // Ignore only the intentional rollback.
    if (error !== rollback) {
      throw error;
    }
  }
}

// ------------------------------------------
// 2. Create reusable tenant fixtures
// ------------------------------------------

export async function createTenantFixture(
  tx: Prisma.TransactionClient
) {
  const suffix = randomUUID();

  // User
  const user = await tx.user.create({
    data: {
      name: "Integration Test User",
      email: `test-${suffix}@worksphere.example`,
      passwordHash: "integration-test-placeholder",
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });

  // Organization
  const organization = await tx.organization.create({
    data: {
      name: "Integration Test Organization",
      slug: `test-${suffix}`,
      description: "Temporary integration test tenant",
    },
  });

  // Membership
  const membership = await tx.membership.create({
    data: {
      organizationId: organization.id,
      userId: user.id,
      role: OrganizationRole.ORGANIZATION_OWNER,
    },
  });

  // Team
  const team = await tx.team.create({
    data: {
      organizationId: organization.id,
      name: "Integration Test Team",
    },
  });

  // Team membership
  const teamMember = await tx.teamMember.create({
    data: {
      organizationId: organization.id,
      teamId: team.id,
      membershipId: membership.id,
    },
  });

  // Project
  const project = await tx.project.create({
    data: {
      organizationId: organization.id,
      teamId: team.id,
      managerMembershipId: membership.id,
      createdByMembershipId: membership.id,
      name: "Integration Test Project",
      key: "TEST-1",
      status: ProjectStatus.IN_PROGRESS,
    },
  });

  // Project membership
  const projectMember = await tx.projectMember.create({
    data: {
      organizationId: organization.id,
      projectId: project.id,
      membershipId: membership.id,
    },
  });

  // Milestone
  const milestone = await tx.milestone.create({
    data: {
      organizationId: organization.id,
      projectId: project.id,
      createdByMembershipId: membership.id,
      name: "Integration Test Milestone",
      status: MilestoneStatus.PENDING,
      dueDate: new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ),
    },
  });

  // Task
  const task = await tx.task.create({
    data: {
      organizationId: organization.id,
      projectId: project.id,
      milestoneId: milestone.id,
      assigneeMembershipId: membership.id,
      createdByMembershipId: membership.id,
      title: "Integration Test Task",
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
    },
  });

  return {
    user,
    organization,
    membership,
    team,
    teamMember,
    project,
    projectMember,
    milestone,
    task,
  };
}

export type TenantFixture = Awaited<
  ReturnType<typeof createTenantFixture>
>;
