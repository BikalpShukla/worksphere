
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import type { Prisma } from "../../src/generated/prisma/client";

import {
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
  type TenantFixture,
} from "./helpers/fixtures.helper";

type TenantIsolationCase = {
  name: string;
  operation: (
    tx: Prisma.TransactionClient,
    a: TenantFixture,
    b: TenantFixture
  ) => Promise<unknown>;
};

const isolationCases: TenantIsolationCase[] = [
  // ----------------------------------------
  // 1. Team membership isolation
  // ----------------------------------------

  {
    name: "reject team membership using another tenant's team",
    operation: (tx, a, b) =>
      tx.teamMember.create({
        data: {
          organizationId: a.organization.id,
          teamId: b.team.id,
          membershipId: a.membership.id,
        },
      }),
  },

  {
    name: "reject team membership using another tenant's member",
    operation: (tx, a, b) =>
      tx.teamMember.create({
        data: {
          organizationId: a.organization.id,
          teamId: a.team.id,
          membershipId: b.membership.id,
        },
      }),
  },

  // ----------------------------------------
  // 2. Project isolation
  // ----------------------------------------

  {
    name: "reject project using another tenant's team",
    operation: (tx, a, b) =>
      tx.project.update({
        where: { id: a.project.id },
        data: { teamId: b.team.id },
      }),
  },

  {
    name: "reject project using another tenant's manager",
    operation: (tx, a, b) =>
      tx.project.update({
        where: { id: a.project.id },
        data: {
          managerMembershipId: b.membership.id,
        },
      }),
  },

  {
    name: "reject project using another tenant's creator",
    operation: (tx, a, b) =>
      tx.project.update({
        where: { id: a.project.id },
        data: {
          createdByMembershipId: b.membership.id,
        },
      }),
  },

  // ----------------------------------------
  // 3. Project membership isolation
  // ----------------------------------------

  {
    name: "reject project membership using another tenant's project",
    operation: (tx, a, b) =>
      tx.projectMember.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.project.id,
          membershipId: a.membership.id,
        },
      }),
  },

  {
    name: "reject project membership using another tenant's member",
    operation: (tx, a, b) =>
      tx.projectMember.create({
        data: {
          organizationId: a.organization.id,
          projectId: a.project.id,
          membershipId: b.membership.id,
        },
      }),
  },

  // ----------------------------------------
  // 4. Milestone isolation
  // ----------------------------------------

  {
    name: "reject milestone using another tenant's project",
    operation: (tx, a, b) =>
      tx.milestone.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.project.id,
          createdByMembershipId: a.membership.id,
          name: "Invalid Tenant Milestone",
          dueDate: new Date(Date.now() + 86400000),
        },
      }),
  },

  {
    name: "reject milestone using another tenant's creator",
    operation: (tx, a, b) =>
      tx.milestone.update({
        where: { id: a.milestone.id },
        data: {
          createdByMembershipId: b.membership.id,
        },
      }),
  },

  // ----------------------------------------
  // 5. Task isolation
  // ----------------------------------------

  {
    name: "reject task using another tenant's project",
    operation: (tx, a, b) =>
      tx.task.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.project.id,
          createdByMembershipId: a.membership.id,
          title: "Invalid Tenant Task",
        },
      }),
  },

  {
    name: "reject task using another tenant's milestone",
    operation: (tx, a, b) =>
      tx.task.update({
        where: { id: a.task.id },
        data: { milestoneId: b.milestone.id },
      }),
  },

  {
    name: "reject task using another tenant's parent task",
    operation: (tx, a, b) =>
      tx.task.update({
        where: { id: a.task.id },
        data: { parentTaskId: b.task.id },
      }),
  },

  {
    name: "reject task assigned to another tenant's member",
    operation: (tx, a, b) =>
      tx.task.update({
        where: { id: a.task.id },
        data: {
          assigneeMembershipId: b.membership.id,
        },
      }),
  },

  {
    name: "reject task using another tenant's creator",
    operation: (tx, a, b) =>
      tx.task.update({
        where: { id: a.task.id },
        data: {
          createdByMembershipId: b.membership.id,
        },
      }),
  },

  // ----------------------------------------
  // 6. Comment isolation
  // ----------------------------------------

  {
    name: "reject comment on another tenant's task",
    operation: (tx, a, b) =>
      tx.comment.create({
        data: {
          organizationId: a.organization.id,
          taskId: b.task.id,
          authorMembershipId: a.membership.id,
          content: "Invalid cross-tenant comment",
        },
      }),
  },

  {
    name: "reject comment by another tenant's member",
    operation: (tx, a, b) =>
      tx.comment.create({
        data: {
          organizationId: a.organization.id,
          taskId: a.task.id,
          authorMembershipId: b.membership.id,
          content: "Invalid cross-tenant author",
        },
      }),
  },

  // ----------------------------------------
  // 7. Attachment isolation
  // ----------------------------------------

  {
    name: "reject attachment on another tenant's task",
    operation: (tx, a, b) =>
      tx.attachment.create({
        data: {
          organizationId: a.organization.id,
          taskId: b.task.id,
          uploadedByMembershipId: a.membership.id,
          fileName: "integration.txt",
          storageKey: `integration/${randomUUID()}.txt`,
          mimeType: "text/plain",
          fileSize: 100n,
        },
      }),
  },

  {
    name: "reject attachment by another tenant's uploader",
    operation: (tx, a, b) =>
      tx.attachment.create({
        data: {
          organizationId: a.organization.id,
          taskId: a.task.id,
          uploadedByMembershipId: b.membership.id,
          fileName: "integration.txt",
          storageKey: `integration/${randomUUID()}.txt`,
          mimeType: "text/plain",
          fileSize: 100n,
        },
      }),
  },

  // ----------------------------------------
  // 8. Invitation isolation
  // ----------------------------------------

  {
    name: "reject invitation created by another tenant's member",
    operation: (tx, a, b) =>
      tx.invitation.create({
        data: {
          organizationId: a.organization.id,
          invitedByMembershipId: b.membership.id,
          email: `invite-${randomUUID()}@example.com`,
          role: "TEAM_MEMBER",
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 86400000),
        },
      }),
  },

  // ----------------------------------------
  // 9. Activity event isolation
  // ----------------------------------------

  {
    name: "reject activity event using another tenant's project",
    operation: (tx, a, b) =>
      tx.activityEvent.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.project.id,
          actorMembershipId: a.membership.id,
          eventType: "PROJECT_CREATED",
          entityType: "PROJECT",
          entityId: b.project.id,
          eventKey: randomUUID(),
        },
      }),
  },

  {
    name: "reject activity event using another tenant's task",
    operation: (tx, a, b) =>
      tx.activityEvent.create({
        data: {
          organizationId: a.organization.id,
          projectId: a.project.id,
          taskId: b.task.id,
          actorMembershipId: a.membership.id,
          eventType: "TASK_CREATED",
          entityType: "TASK",
          entityId: b.task.id,
          eventKey: randomUUID(),
        },
      }),
  },

  {
    name: "reject activity event using another tenant's actor",
    operation: (tx, a, b) =>
      tx.activityEvent.create({
        data: {
          organizationId: a.organization.id,
          projectId: a.project.id,
          taskId: a.task.id,
          actorMembershipId: b.membership.id,
          eventType: "TASK_CREATED",
          entityType: "TASK",
          entityId: a.task.id,
          eventKey: randomUUID(),
        },
      }),
  },

  // ----------------------------------------
  // 10. Audit event isolation
  // ----------------------------------------

  {
    name: "reject audit event using another tenant's membership",
    operation: (tx, a, b) =>
      tx.auditEvent.create({
        data: {
          organizationId: a.organization.id,
          actorUserId: b.user.id,
          actorMembershipId: b.membership.id,
          action: "TASK_UPDATED",
          resourceType: "TASK",
          resourceId: a.task.id,
          outcome: "SUCCESS",
        },
      }),
  },

  // ----------------------------------------
  // 11. Workflow rule isolation
  // ----------------------------------------

  {
    name: "reject workflow rule using another tenant's project",
    operation: (tx, a, b) =>
      tx.workflowRule.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.project.id,
          createdByMembershipId: a.membership.id,
          name: "Invalid Tenant Workflow",
          triggerType: "TASK_COMPLETED",
          conditions: {},
          actions: [],
        },
      }),
  },

  {
    name: "reject workflow rule using another tenant's creator",
    operation: (tx, a, b) =>
      tx.workflowRule.create({
        data: {
          organizationId: a.organization.id,
          projectId: a.project.id,
          createdByMembershipId: b.membership.id,
          name: "Invalid Tenant Workflow Creator",
          triggerType: "TASK_COMPLETED",
          conditions: {},
          actions: [],
        },
      }),
  },

  // ----------------------------------------
  // 12. Notification isolation
  // ----------------------------------------

  {
    name: "reject notification for another tenant's recipient",
    operation: (tx, a, b) =>
      tx.notification.create({
        data: {
          organizationId: a.organization.id,
          recipientMembershipId: b.membership.id,
          type: "TASK_CREATED",
          channel: "IN_APP",
          title: "Integration Notification",
          message: "Invalid cross-tenant notification",
          deduplicationKey: randomUUID(),
        },
      }),
  },

  // ----------------------------------------
  // 13. Idempotency record isolation
  // ----------------------------------------

  {
    name: "reject idempotency record using another tenant's actor",
    operation: (tx, a, b) =>
      tx.idempotencyRecord.create({
        data: {
          organizationId: a.organization.id,
          actorMembershipId: b.membership.id,
          idempotencyKey: randomUUID(),
          operation: "CREATE_TASK",
          requestHash: "a".repeat(64),
          expiresAt: new Date(Date.now() + 86400000),
        },
      }),
  },
];

describe("PostgreSQL Tenant Isolation Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 14. Cross-tenant relationship tests
  // ----------------------------------------

  it.each(isolationCases)(
    "should $name",
    async ({ operation }) => {
      await withTestTransaction(async (tx) => {
        const a = await createTenantFixture(tx);
        const b = await createTenantFixture(tx);

        expect(a.organization.id).not.toBe(
          b.organization.id
        );

        // Assert only the operation under test.
        await expect(
          operation(tx, a, b)
        ).rejects.toMatchObject({
          code: "P2003",
        });
      });
    }
  );

  // ----------------------------------------
  // 15. Same-tenant relationship verification
  // ----------------------------------------

  it("should allow valid relationships in both tenants", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      for (const fixture of [a, b]) {
        // Execute queries sequentially to avoid overlapping
        // queries on the same PostgreSQL transaction connection.

        const task = await tx.task.findUniqueOrThrow({
          where: {
            id: fixture.task.id,
          },
        });

        const project = await tx.project.findUniqueOrThrow({
          where: {
            id: fixture.project.id,
          },
        });

        const milestone = await tx.milestone.findUniqueOrThrow({
          where: {
            id: fixture.milestone.id,
          },
        });

        const assignee = await tx.membership.findUniqueOrThrow({
          where: {
            id: fixture.membership.id,
          },
        });

        // Verify relationship references.

        expect(task.projectId).toBe(project.id);

        expect(task.milestoneId).toBe(milestone.id);

        expect(task.assigneeMembershipId).toBe(
          assignee.id
        );

        // Verify tenant ownership.

        expect(task.organizationId).toBe(
          fixture.organization.id
        );

        expect(project.organizationId).toBe(
          fixture.organization.id
        );

        expect(milestone.organizationId).toBe(
          fixture.organization.id
        );

        expect(assignee.organizationId).toBe(
          fixture.organization.id
        );

        // Verify milestone belongs to the correct project.

        expect(milestone.projectId).toBe(project.id);
      }
    });
  });

  // ----------------------------------------
  // 16. Tenant-scoped query verification
  // ----------------------------------------

  it("should return only tasks belonging to the requested tenant", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const tasks = await tx.task.findMany({
        where: {
          organizationId: a.organization.id,
        },
      });

      expect(tasks).toHaveLength(1);

      expect(tasks[0]?.id).toBe(a.task.id);

      expect(
        tasks.some((task) => task.id === b.task.id)
      ).toBe(false);
    });
  });

  it("should not find another tenant's task using a tenant-scoped query", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const task = await tx.task.findFirst({
        where: {
          id: b.task.id,
          organizationId: a.organization.id,
        },
      });

      expect(task).toBeNull();
    });
  });

  // ----------------------------------------
  // 17. Same-tenant cross-project isolation
  // ----------------------------------------

  it("should reject a milestone from another project in the same tenant", async () => {
    await withTestTransaction(async (tx) => {
      const f = await createTenantFixture(tx);

      const secondProject = await tx.project.create({
        data: {
          organizationId: f.organization.id,
          managerMembershipId: f.membership.id,
          createdByMembershipId: f.membership.id,
          name: "Second Integration Project",
          key: "TEST-2",
        },
      });

      const milestone = await tx.milestone.create({
        data: {
          organizationId: f.organization.id,
          projectId: secondProject.id,
          createdByMembershipId: f.membership.id,
          name: "Second Project Milestone",
          dueDate: new Date(Date.now() + 86400000),
        },
      });

      await expect(
        tx.task.update({
          where: { id: f.task.id },
          data: { milestoneId: milestone.id },
        })
      ).rejects.toMatchObject({
        code: "P2003",
      });
    });
  });

  it("should reject a parent task from another project in the same tenant", async () => {
    await withTestTransaction(async (tx) => {
      const f = await createTenantFixture(tx);

      const secondProject = await tx.project.create({
        data: {
          organizationId: f.organization.id,
          managerMembershipId: f.membership.id,
          createdByMembershipId: f.membership.id,
          name: "Second Integration Project",
          key: "TEST-2",
        },
      });

      const parentTask = await tx.task.create({
        data: {
          organizationId: f.organization.id,
          projectId: secondProject.id,
          createdByMembershipId: f.membership.id,
          title: "Second Project Task",
        },
      });

      await expect(
        tx.task.update({
          where: { id: f.task.id },
          data: { parentTaskId: parentTask.id },
        })
      ).rejects.toMatchObject({
        code: "P2003",
      });
    });
  });
});
