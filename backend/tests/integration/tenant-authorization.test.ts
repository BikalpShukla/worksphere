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
  findActiveTenantMembership,
} from "../../src/modules/authorization/repositories/tenant.repository";

import {
  authorizeTenant,
} from "../../src/modules/authorization/services/tenant.service";

describe("Tenant Authorization Integration", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ==========================================
  // 1. Valid tenant access
  // ==========================================

  it.each(Object.values(R))(
    "should authorize active membership with role %s",
    async (role) => {
      await withCommittedTenantFixture(
        async (fixture) => {
          const result = await authorizeTenant(
            fixture.user.id,
            fixture.organization.id
          );

          expect(result).toEqual({
            userId: fixture.user.id,
            organizationId: fixture.organization.id,
            membershipId: fixture.membership.id,
            role,
          });
        },
        role
      );
    }
  );

  it("should return the correct repository membership", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const result = await findActiveTenantMembership(
        fixture.user.id,
        fixture.organization.id
      );

      expect(result).toEqual({
        userId: fixture.user.id,
        organizationId: fixture.organization.id,
        membershipId: fixture.membership.id,
        role: R.ORGANIZATION_OWNER,
      });
    });
  });

  // ==========================================
  // 2. Cross-tenant access
  // ==========================================

  it("should reject access to another organization", async () => {
    await withCommittedTenantFixture(async (first) => {
      await withCommittedTenantFixture(async (second) => {
        await expect(
          authorizeTenant(
            first.user.id,
            second.organization.id
          )
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "TENANT_ACCESS_DENIED",
        });
      });
    });
  });

  it("should return null for cross-tenant membership lookup", async () => {
    await withCommittedTenantFixture(async (first) => {
      await withCommittedTenantFixture(async (second) => {
        const result = await findActiveTenantMembership(
          first.user.id,
          second.organization.id
        );

        expect(result).toBeNull();
      });
    });
  });

  // ==========================================
  // 3. Inactive records
  // ==========================================

  it("should reject inactive memberships", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.membership.update({
        where: {
          id: fixture.membership.id,
        },
        data: {
          isActive: false,
        },
      });

      await expect(
        authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
      });
    });
  });

  it("should reject inactive users", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.user.update({
        where: {
          id: fixture.user.id,
        },
        data: {
          isActive: false,
        },
      });

      await expect(
        authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
      });
    });
  });

  it("should reject inactive organizations", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await prisma.organization.update({
        where: {
          id: fixture.organization.id,
        },
        data: {
          isActive: false,
        },
      });

      await expect(
        authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
      });
    });
  });

  // ==========================================
  // 4. Missing and invalid identifiers
  // ==========================================

  it("should reject nonexistent organizations", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await expect(
        authorizeTenant(
          fixture.user.id,
          randomUUID()
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
      });
    });
  });

  it("should reject nonexistent users", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await expect(
        authorizeTenant(
          randomUUID(),
          fixture.organization.id
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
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
  ])("should reject invalid organization ID %s", async (id) => {
    await expect(
      authorizeTenant(randomUUID(), id)
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_ORGANIZATION_ID",
    });
  });

  // ==========================================
  // 5. Permission changes
  // ==========================================

  it("should retrieve the latest membership role", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const initial = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      expect(initial.role).toBe(R.ORGANIZATION_OWNER);

      await prisma.membership.update({
        where: {
          id: fixture.membership.id,
        },
        data: {
          role: R.AUDITOR,
        },
      });

      const updated = await authorizeTenant(
        fixture.user.id,
        fixture.organization.id
      );

      expect(updated.role).toBe(R.AUDITOR);
    });
  });

  it("should reject access after membership deactivation", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      await expect(
        authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        )
      ).resolves.toBeDefined();

      await prisma.membership.update({
        where: {
          id: fixture.membership.id,
        },
        data: {
          isActive: false,
        },
      });

      await expect(
        authorizeTenant(
          fixture.user.id,
          fixture.organization.id
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "TENANT_ACCESS_DENIED",
      });
    });
  });

  // ==========================================
  // 6. Platform administrator isolation
  // ==========================================

  it("should not bypass tenant membership for platform administrators", async () => {
    await withCommittedTenantFixture(async (first) => {
      await withCommittedTenantFixture(async (second) => {
        await prisma.user.update({
          where: {
            id: first.user.id,
          },
          data: {
            isPlatformAdmin: true,
          },
        });

        await expect(
          authorizeTenant(
            first.user.id,
            second.organization.id
          )
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "TENANT_ACCESS_DENIED",
        });
      });
    });
  });
});