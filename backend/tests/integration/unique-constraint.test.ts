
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
  InvitationStatus,
} from "../../src/generated/prisma/enums";

import {
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
} from "./helpers/fixtures.helper";

describe("PostgreSQL Unique Constraint Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. User email uniqueness
  // ----------------------------------------

  it("should reject duplicate user email", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.user.create({
          data: {
            name: "Duplicate User",
            email: fixture.user.email,
            passwordHash: "integration-test-placeholder",
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 2. Organization slug uniqueness
  // ----------------------------------------

  it("should reject duplicate organization slug", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.organization.create({
          data: {
            name: "Duplicate Organization",
            slug: fixture.organization.slug,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 3. Organization membership uniqueness
  // ----------------------------------------

  it("should reject duplicate organization membership", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.membership.create({
          data: {
            organizationId: fixture.organization.id,
            userId: fixture.user.id,
            role: OrganizationRole.TEAM_MEMBER,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("should allow the same user in different organizations", async () => {
    await withTestTransaction(async (tx) => {
      const first = await createTenantFixture(tx);
      const second = await createTenantFixture(tx);

      const membership = await tx.membership.create({
        data: {
          organizationId: second.organization.id,
          userId: first.user.id,
          role: OrganizationRole.TEAM_MEMBER,
        },
      });

      expect(membership.userId).toBe(first.user.id);

      expect(membership.organizationId).toBe(
        second.organization.id
      );
    });
  });

  // ----------------------------------------
  // 4. Team name uniqueness
  // ----------------------------------------

  it("should reject duplicate team name within an organization", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.team.create({
          data: {
            organizationId: fixture.organization.id,
            name: fixture.team.name,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("should allow identical team names in different organizations", async () => {
    await withTestTransaction(async (tx) => {
      const first = await createTenantFixture(tx);
      const second = await createTenantFixture(tx);

      expect(first.team.name).toBe(second.team.name);

      expect(first.team.organizationId).not.toBe(
        second.team.organizationId
      );

      expect(first.team.id).not.toBe(second.team.id);
    });
  });

  // ----------------------------------------
  // 5. Project key uniqueness
  // ----------------------------------------

  it("should reject duplicate project key within an organization", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.project.create({
          data: {
            organizationId: fixture.organization.id,
            managerMembershipId: fixture.membership.id,
            createdByMembershipId: fixture.membership.id,
            name: "Duplicate Project",
            key: fixture.project.key,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("should allow identical project keys in different organizations", async () => {
    await withTestTransaction(async (tx) => {
      const first = await createTenantFixture(tx);
      const second = await createTenantFixture(tx);

      expect(first.project.key).toBe(second.project.key);

      expect(first.project.organizationId).not.toBe(
        second.project.organizationId
      );

      expect(first.project.id).not.toBe(
        second.project.id
      );
    });
  });

  // ----------------------------------------
  // 6. Team membership uniqueness
  // ----------------------------------------

  it("should reject duplicate team membership", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.teamMember.create({
          data: {
            organizationId: fixture.organization.id,
            teamId: fixture.team.id,
            membershipId: fixture.membership.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 7. Project membership uniqueness
  // ----------------------------------------

  it("should reject duplicate project membership", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        await tx.projectMember.create({
          data: {
            organizationId: fixture.organization.id,
            projectId: fixture.project.id,
            membershipId: fixture.membership.id,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 8. Invitation token uniqueness
  // ----------------------------------------

  it("should reject duplicate invitation token hash", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        const tokenHash = randomUUID();

        const invitationData = {
          organizationId: fixture.organization.id,
          invitedByMembershipId: fixture.membership.id,
          role: OrganizationRole.TEAM_MEMBER,
          tokenHash,
          expiresAt: new Date(Date.now() + 86400000),
        };

        await tx.invitation.create({
          data: {
            ...invitationData,
            email: `first-${randomUUID()}@example.com`,
          },
        });

        await tx.invitation.create({
          data: {
            ...invitationData,
            email: `second-${randomUUID()}@example.com`,
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 9. Partial unique invitation index
  // ----------------------------------------

  it("should reject duplicate pending invitations for the same email", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        const invitationData = {
          organizationId: fixture.organization.id,
          invitedByMembershipId: fixture.membership.id,
          email: `invite-${randomUUID()}@example.com`,
          role: OrganizationRole.TEAM_MEMBER,
          status: InvitationStatus.PENDING,
          expiresAt: new Date(Date.now() + 86400000),
        };

        await tx.invitation.create({
          data: {
            ...invitationData,
            tokenHash: randomUUID(),
          },
        });

        await tx.invitation.create({
          data: {
            ...invitationData,
            tokenHash: randomUUID(),
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("should allow a new pending invitation after revocation", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const invitationData = {
        organizationId: fixture.organization.id,
        invitedByMembershipId: fixture.membership.id,
        email: `invite-${randomUUID()}@example.com`,
        role: OrganizationRole.TEAM_MEMBER,
        expiresAt: new Date(Date.now() + 86400000),
      };

      const first = await tx.invitation.create({
        data: {
          ...invitationData,
          tokenHash: randomUUID(),
          status: InvitationStatus.PENDING,
        },
      });

      await tx.invitation.update({
        where: {
          id: first.id,
        },
        data: {
          status: InvitationStatus.REVOKED,
        },
      });

      const second = await tx.invitation.create({
        data: {
          ...invitationData,
          tokenHash: randomUUID(),
          status: InvitationStatus.PENDING,
        },
      });

      expect(second.id).not.toBe(first.id);
      expect(second.email).toBe(first.email);

      expect(second.status).toBe(
        InvitationStatus.PENDING
      );
    });
  });

  it("should allow pending invitations for the same email in different organizations", async () => {
    await withTestTransaction(async (tx) => {
      const first = await createTenantFixture(tx);
      const second = await createTenantFixture(tx);

      const email = `invite-${randomUUID()}@example.com`;

      const firstInvitation = await tx.invitation.create({
        data: {
          organizationId: first.organization.id,
          invitedByMembershipId: first.membership.id,
          email,
          role: OrganizationRole.TEAM_MEMBER,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 86400000),
        },
      });

      const secondInvitation = await tx.invitation.create({
        data: {
          organizationId: second.organization.id,
          invitedByMembershipId: second.membership.id,
          email,
          role: OrganizationRole.TEAM_MEMBER,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 86400000),
        },
      });

      expect(firstInvitation.email).toBe(
        secondInvitation.email
      );

      expect(firstInvitation.organizationId).not.toBe(
        secondInvitation.organizationId
      );
    });
  });

  // ----------------------------------------
  // 10. Attachment storage key uniqueness
  // ----------------------------------------

  it("should reject duplicate attachment storage key", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        const attachmentData = {
          organizationId: fixture.organization.id,
          taskId: fixture.task.id,
          uploadedByMembershipId: fixture.membership.id,
          fileName: "integration.txt",
          storageKey: `integration/${randomUUID()}.txt`,
          mimeType: "text/plain",
          fileSize: 100n,
        };

        await tx.attachment.create({
          data: attachmentData,
        });

        await tx.attachment.create({
          data: attachmentData,
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  // ----------------------------------------
  // 11. Refresh token uniqueness
  // ----------------------------------------

  it("should reject duplicate refresh token hash", async () => {
    await expect(
      withTestTransaction(async (tx) => {
        const fixture = await createTenantFixture(tx);

        const tokenHash = randomUUID();

        await tx.refreshToken.create({
          data: {
            userId: fixture.user.id,
            familyId: randomUUID(),
            tokenHash,
            expiresAt: new Date(Date.now() + 86400000),
          },
        });

        await tx.refreshToken.create({
          data: {
            userId: fixture.user.id,
            familyId: randomUUID(),
            tokenHash,
            expiresAt: new Date(Date.now() + 86400000),
          },
        });
      })
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });
});
