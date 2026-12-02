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
  authorizeTask,
} from "../../src/modules/authorization/services/resource.service";

import {
  findTaskAccessRecord,
} from "../../src/modules/authorization/repositories/resource.repository";

describe("Task Authorization Integration", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it.each(["read", "update"] as const)(
    "should allow organization owners to %s tasks",
    async (action) => {
      await withCommittedTenantFixture(async (fixture) => {
        const tenant = await authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        );

        const result = await authorizeTask(
          tenant,
          fixture.task.id,
          action
        );

        expect(result.id).toBe(fixture.task.id);

        expect(result.organizationId)
          .toBe(fixture.organization.id);

        expect(result.projectId)
          .toBe(fixture.project.id);
      });
    }
  );

  it("should return tenant-scoped task records", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const result = await findTaskAccessRecord(
        fixture.organization.id,
        fixture.task.id
      );

      expect(result).toMatchObject({
        id: fixture.task.id,
        organizationId: fixture.organization.id,
        projectId: fixture.project.id,
      });
    });
  });

  it.each(["read", "update"] as const)(
    "should reject cross-tenant task %s",
    async (action) => {
      await withCommittedTenantFixture(async (first) => {
        await withCommittedTenantFixture(async (second) => {
          const tenant = await authorizeTenant(
            first.user.id,
            first.organization.id
          );

          await expect(
            authorizeTask(
              tenant,
              second.task.id,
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

  it("should return null for cross-tenant task lookups", async () => {
    await withCommittedTenantFixture(async (first) => {
      await withCommittedTenantFixture(async (second) => {
        expect(
          await findTaskAccessRecord(
            first.organization.id,
            second.task.id
          )
        ).toBeNull();
      });
    });
  });

  it("should allow designated managers to update tasks", async () => {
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
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).resolves.toMatchObject({
        id: fixture.task.id,
      });
    }, R.PROJECT_MANAGER);
  });

  it("should allow team members to read accessible tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "read"
        )
      ).resolves.toMatchObject({
        id: fixture.task.id,
      });
    }, R.TEAM_MEMBER);
  });

  it("should allow team members to update assigned tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.task.update({
        where: {
          id: fixture.task.id,
        },
        data: {
          assigneeMembershipId: fixture.membership.id,
        },
      });

      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).resolves.toMatchObject({
        id: fixture.task.id,
      });
    }, R.TEAM_MEMBER);
  });

  it("should deny team members from updating unassigned tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.task.update({
        where: {
          id: fixture.task.id,
        },
        data: {
          assigneeMembershipId: null,
        },
      });

      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    }, R.TEAM_MEMBER);
  });

  it("should allow auditors to read tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "read"
        )
      ).resolves.toMatchObject({
        id: fixture.task.id,
      });
    }, R.AUDITOR);
  });

  it("should deny auditors from updating tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      });
    }, R.AUDITOR);
  });

  it("should reject nonexistent tasks", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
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
  ])("should reject invalid task IDs: %j", async (id) => {
    await withCommittedTenantFixture(async (fixture) => {
      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(tenant, id, "read")
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_RESOURCE_ID",
      });
    });
  });

  it("should enforce task assignment changes", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.task.update({
        where: {
          id: fixture.task.id,
        },
        data: {
          assigneeMembershipId: fixture.membership.id,
        },
      });

      const tenant = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).resolves.toBeDefined();

      await prisma.task.update({
        where: {
          id: fixture.task.id,
        },
        data: {
          assigneeMembershipId: null,
        },
      });

      await expect(
        authorizeTask(
          tenant,
          fixture.task.id,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    }, R.TEAM_MEMBER);
  });
});