
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import {
  OrganizationRole,
  TaskStatus,
  TaskPriority,
} from "../../src/generated/prisma/enums";

import {
  connectTestDatabase,
  disconnectTestDatabase,
  prisma,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
} from "./helpers/fixtures.helper";

describe("PostgreSQL Foreign Key Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Valid relationships
  // ----------------------------------------

  it("should create valid related tenant records", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      expect(fixture.membership.userId).toBe(
        fixture.user.id
      );

      expect(fixture.membership.organizationId).toBe(
        fixture.organization.id
      );

      expect(fixture.project.teamId).toBe(
        fixture.team.id
      );

      expect(fixture.task.projectId).toBe(
        fixture.project.id
      );

      expect(fixture.task.milestoneId).toBe(
        fixture.milestone.id
      );

      expect(fixture.task.assigneeMembershipId).toBe(
        fixture.membership.id
      );
    });
  });

  // ----------------------------------------
  // 2. Membership foreign keys
  // ----------------------------------------

  it("should reject membership with a non-existing user", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.membership.create({
          data: {
            organizationId: fixture.organization.id,
            userId: randomUUID(),
            role: OrganizationRole.TEAM_MEMBER,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should reject membership with a non-existing organization", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.membership.create({
          data: {
            organizationId: randomUUID(),
            userId: fixture.user.id,
            role: OrganizationRole.TEAM_MEMBER,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 3. Project foreign keys
  // ----------------------------------------

  it("should reject project with a non-existing team", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.project.create({
          data: {
            organizationId: fixture.organization.id,
            teamId: randomUUID(),
            managerMembershipId: fixture.membership.id,
            createdByMembershipId: fixture.membership.id,
            name: "Invalid Team Project",
            key: "INVALID-1",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 4. Task foreign keys
  // ----------------------------------------

  it("should reject task with a non-existing project", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.task.create({
          data: {
            organizationId: fixture.organization.id,
            projectId: randomUUID(),
            createdByMembershipId: fixture.membership.id,
            title: "Invalid Project Task",
            status: TaskStatus.TODO,
            priority: TaskPriority.MEDIUM,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should reject task with a non-existing milestone", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.task.create({
          data: {
            organizationId: fixture.organization.id,
            projectId: fixture.project.id,
            milestoneId: randomUUID(),
            createdByMembershipId: fixture.membership.id,
            title: "Invalid Milestone Task",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should reject task with a non-existing parent task", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.task.create({
          data: {
            organizationId: fixture.organization.id,
            projectId: fixture.project.id,
            parentTaskId: randomUUID(),
            createdByMembershipId: fixture.membership.id,
            title: "Invalid Parent Task",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should reject task with a non-existing assignee", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.task.create({
          data: {
            organizationId: fixture.organization.id,
            projectId: fixture.project.id,
            assigneeMembershipId: randomUUID(),
            createdByMembershipId: fixture.membership.id,
            title: "Invalid Assignee Task",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 5. Comment foreign keys
  // ----------------------------------------

  it("should reject comment with a non-existing task", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.comment.create({
          data: {
            organizationId: fixture.organization.id,
            taskId: randomUUID(),
            authorMembershipId: fixture.membership.id,
            content: "Invalid task comment",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should reject comment with a non-existing author", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.comment.create({
          data: {
            organizationId: fixture.organization.id,
            taskId: fixture.task.id,
            authorMembershipId: randomUUID(),
            content: "Invalid author comment",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 6. Attachment foreign keys
  // ----------------------------------------

  it("should reject attachment with a non-existing task", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.attachment.create({
          data: {
            organizationId: fixture.organization.id,
            taskId: randomUUID(),
            uploadedByMembershipId: fixture.membership.id,
            fileName: "test.txt",
            storageKey: `integration/${randomUUID()}.txt`,
            mimeType: "text/plain",
            fileSize: 100n,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 7. Invitation foreign keys
  // ----------------------------------------

  it("should reject invitation with a non-existing inviter", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.invitation.create({
          data: {
            organizationId: fixture.organization.id,
            invitedByMembershipId: randomUUID(),
            email: `invite-${randomUUID()}@worksphere.example`,
            role: OrganizationRole.TEAM_MEMBER,
            tokenHash: randomUUID(),
            expiresAt: new Date(
              Date.now() + 24 * 60 * 60 * 1000
            ),
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 8. Referential delete restrictions
  // ----------------------------------------

  it("should prevent deletion of a referenced user", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.user.delete({
          where: {
            id: fixture.user.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should prevent deletion of a referenced organization", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.organization.delete({
          where: {
            id: fixture.organization.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should prevent deletion of a referenced project", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.project.delete({
          where: {
            id: fixture.project.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("should prevent deletion of a referenced task", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.comment.create({
          data: {
            organizationId: fixture.organization.id,
            taskId: fixture.task.id,
            authorMembershipId: fixture.membership.id,
            content: "Referenced task comment",
          },
        });

        await tx.task.delete({
          where: {
            id: fixture.task.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2003",
    });
  });

  // ----------------------------------------
  // 9. Fixture rollback verification
  // ----------------------------------------

  it("should rollback temporary test fixtures", async () => {
    let organizationId = "";

    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      organizationId = fixture.organization.id;

      const organization =
        await tx.organization.findUnique({
          where: {
            id: organizationId,
          },
        });

      expect(organization).not.toBeNull();
    });

    expect(organizationId).not.toBe("");

    const organization =
      await prisma.organization.findUnique({
        where: {
          id: organizationId,
        },
      });

    expect(organization).toBeNull();
  });
});
