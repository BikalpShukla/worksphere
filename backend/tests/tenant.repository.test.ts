import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import { prisma } from "../src/config/database";

import {
  OrganizationRole,
} from "../src/generated/prisma/enums";

import {
  findActiveTenantMembership,
} from "../src/modules/authorization/repositories/tenant.repository";

vi.mock("../src/config/database", () => ({
  prisma: {
    membership: {
      findFirst: vi.fn(),
    },
  },
}));

const findFirst = vi.mocked(
  prisma.membership.findFirst
);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";

const membership = {
  id: MEMBERSHIP_ID,
  userId: USER_ID,
  organizationId: ORG_ID,
  role: OrganizationRole.TEAM_MEMBER,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("Tenant Repository", () => {
  it("should return the trusted tenant context", async () => {
    findFirst.mockResolvedValue(
      membership as NonNullable<
        Awaited<ReturnType<typeof prisma.membership.findFirst>>
      >
    );

    expect(
      await findActiveTenantMembership(USER_ID, ORG_ID)
    ).toEqual({
      membershipId: MEMBERSHIP_ID,
      userId: USER_ID,
      organizationId: ORG_ID,
      role: OrganizationRole.TEAM_MEMBER,
    });
  });

  it("should scope membership lookup to active tenant and user", async () => {
    findFirst.mockResolvedValue(null);

    await findActiveTenantMembership(USER_ID, ORG_ID);

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        userId: USER_ID,
        organizationId: ORG_ID,
        isActive: true,
        user: {
          isActive: true,
        },
        organization: {
          isActive: true,
        },
      },
      select: {
        id: true,
        userId: true,
        organizationId: true,
        role: true,
      },
    });
  });

  it("should return null for missing membership", async () => {
    findFirst.mockResolvedValue(null);

    expect(
      await findActiveTenantMembership(USER_ID, ORG_ID)
    ).toBeNull();
  });

  it("should propagate database failures", async () => {
    findFirst.mockRejectedValue(
      new Error("Database unavailable")
    );

    await expect(
      findActiveTenantMembership(USER_ID, ORG_ID)
    ).rejects.toThrow("Database unavailable");
  });
});