import { prisma } from "./database.helper";

import {
  createTenantFixture,
} from "./fixtures.helper";

import type {
  TenantFixture,
} from "./fixtures.helper";

import {
  OrganizationRole,
} from "../../../src/generated/prisma/enums";

// ==========================================
// 1. Create committed tenant fixture
// ==========================================

export async function createCommittedTenantFixture(
  role: OrganizationRole =
    OrganizationRole.ORGANIZATION_OWNER
): Promise<TenantFixture> {
  return prisma.$transaction(
    async (tx) => {
      const fixture = await createTenantFixture(tx);

      const membership = await tx.membership.update({
        where: {
          id: fixture.membership.id,
        },
        data: {
          role,
        },
      });

      return {
        ...fixture,
        membership,
      };
    },
    {
      maxWait: 10000,
      timeout: 15000,
      isolationLevel: "ReadCommitted",
    }
  );
}

// ==========================================
// 2. Safe fixture cleanup
// ==========================================

export async function cleanupTenantFixture(
  fixture: TenantFixture
): Promise<void> {
  const organizationId = fixture.organization.id;
  const userId = fixture.user.id;
  const email = fixture.user.email;
  const slug = fixture.organization.slug;

  const uuidPattern =
    "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

  const emailPattern = new RegExp(
    `^test-${uuidPattern}@worksphere\\.example$`
  );

  const slugPattern = new RegExp(
    `^test-${uuidPattern}$`
  );

  if (
    !emailPattern.test(email) ||
    !slugPattern.test(slug)
  ) {
    throw new Error(
      "Refusing to clean up a non-test tenant."
    );
  }

  await prisma.$transaction(
    async (tx) => {
      const organization =
        await tx.organization.findUnique({
          where: {
            id: organizationId,
          },
        });

      const user = await tx.user.findUnique({
        where: {
          id: userId,
        },
      });

      if (
        (organization && organization.slug !== slug) ||
        (user && user.email !== email)
      ) {
        throw new Error(
          "Authorization fixture identity mismatch."
        );
      }

      // Delete only records created by this fixture.
      // Child records must be removed first.

      await tx.task.deleteMany({
        where: {
          id: fixture.task.id,
          organizationId,
        },
      });

      await tx.milestone.deleteMany({
        where: {
          id: fixture.milestone.id,
          organizationId,
        },
      });

      await tx.projectMember.deleteMany({
        where: {
          id: fixture.projectMember.id,
          organizationId,
        },
      });

      await tx.project.deleteMany({
        where: {
          id: fixture.project.id,
          organizationId,
        },
      });

      await tx.teamMember.deleteMany({
        where: {
          id: fixture.teamMember.id,
          organizationId,
        },
      });

      await tx.team.deleteMany({
        where: {
          id: fixture.team.id,
          organizationId,
        },
      });

      await tx.membership.deleteMany({
        where: {
          id: fixture.membership.id,
          organizationId,
          userId,
        },
      });

      await tx.organization.deleteMany({
        where: {
          id: organizationId,
          slug,
        },
      });

      await tx.user.deleteMany({
        where: {
          id: userId,
          email,
        },
      });
    },
    {
      maxWait: 10000,
      timeout: 15000,
    }
  );
}

// ==========================================
// 3. Fixture lifecycle
// ==========================================

export async function withCommittedTenantFixture<T>(
  callback: (
    fixture: TenantFixture
  ) => Promise<T>,
  role: OrganizationRole =
    OrganizationRole.ORGANIZATION_OWNER
): Promise<T> {
  const fixture =
    await createCommittedTenantFixture(role);

  try {
    return await callback(fixture);
  } finally {
    await cleanupTenantFixture(fixture);
  }
}