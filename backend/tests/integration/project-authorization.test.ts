import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import {
  OrganizationRole as R,
} from "../../src/generated/prisma/enums";

import {
  connectTestDatabase,
  disconnectTestDatabase,
  prisma,
} from "./helpers/database.helper";

import {
  withCommittedTenantFixture,
} from "./helpers/authorization-fixtures.helper";

import {
  authorizeTenant,
} from "../../src/modules/authorization/services/tenant.service";

import {
  authorizeProject,
} from "../../src/modules/authorization/services/resource.service";

import {
  findProjectAccessRecord,
} from "../../src/modules/authorization/repositories/resource.repository";

describe("Project Authorization Integration", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it.each(["read", "update"] as const)(
    "should allow organization owners to %s projects",
    async (action) => {
      await withCommittedTenantFixture(async (fixture) => {
        const tenant = await authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        );

        const result = await authorizeProject(
          tenant,
          fixture.project.id,
          action
        );

        expect(result.id).toBe(fixture.project.id);

        expect(result.organizationId)
          .toBe(fixture.organization.id);
      });
    }
  );

  it("should return tenant-scoped project records", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const result = await findProjectAccessRecord(
        fixture.organization.id,
        fixture.project.id,
        fixture.membership.id
      );

      expect(result).not.toBeNull();

      expect(result?.id)
        .toBe(fixture.project.id);

      expect(result?.projectMembers).toContainEqual({
        membershipId: fixture.membership.id,
      });
    });
  });

  it.each(["read", "update"] as const)(
    "should deny cross-tenant project %s",
    async (action) => {
      await withCommittedTenantFixture(async (first) => {
        await withCommittedTenantFixture(async (second) => {
          const tenant = await authorizeTenant(
            first.user.id,
            first.organization.id
          );

          await expect(
            authorizeProject(
              tenant,
              second.project.id,
              action
            )
          ).rejects.toMatchObject({
            statusCode: 404,
            code: "RESOURCE_NOT_FOUND",
          });
        });
      });
    }
  );

  it("should return null for cross-tenant project lookups", async () => {
    await withCommittedTenantFixture(async (first) => {
      await withCommittedTenantFixture(async (second) => {
        expect(
          await findProjectAccessRecord(
            first.organization.id,
            second.project.id,
            first.membership.id
          )
        ).toBeNull();
      });
    });
  });

  it("should allow designated project managers to update", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.project.update({
        where: {
          id: fixture.project.id,
        },
        data: {
          managerMembershipId: fixture.membership.id,
        },
      });

      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          tenant,
          fixture.project.id,
          "update"
        )
      ).resolves.toMatchObject({
        id: fixture.project.id,
      });
    }, R.PROJECT_MANAGER);
  });

  it("should allow project members to read", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          tenant,
          fixture.project.id,
          "read"
        )
      ).resolves.toMatchObject({
        id: fixture.project.id,
      });
    }, R.TEAM_MEMBER);
  });

  it.each([R.TEAM_MEMBER, R.AUDITOR])(
    "should deny project updates to %s",
    async (role) => {
      await withCommittedTenantFixture(async (fixture) => {
        const tenant = await authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        );

        await expect(
          authorizeProject(
            tenant,
            fixture.project.id,
            "update"
          )
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "INSUFFICIENT_PERMISSIONS",
        });
      }, role);
    }
  );

  it("should allow auditors to read projects", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          tenant,
          fixture.project.id,
          "read"
        )
      ).resolves.toMatchObject({
        id: fixture.project.id,
      });
    }, R.AUDITOR);
  });

  it("should reject nonexistent projects", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          tenant,
          randomUUID(),
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 404,
        code: "RESOURCE_NOT_FOUND",
      });
    });
  });

  it.each([
    "",
    "invalid-id",
    null,
    undefined,
    123,
    {},
  ])("should reject invalid project IDs: %j", async (id) => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(tenant, id, "read")
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_RESOURCE_ID",
      });
    });
  });

  it("should enforce updated membership permissions", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const initialTenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          initialTenant,
          fixture.project.id,
          "update"
        )
      ).resolves.toBeDefined();

      await prisma.membership.update({
        where: {
          id: fixture.membership.id,
        },
        data: {
          role: R.AUDITOR,
        },
      });

      const updatedTenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeProject(
          updatedTenant,
          fixture.project.id,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      });
    });
  });
});