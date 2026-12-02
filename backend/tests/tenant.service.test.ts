import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import {
  OrganizationRole,
} from "../src/generated/prisma/enums";

import {
  authorizeTenant,
} from "../src/modules/authorization/services/tenant.service";

import {
  findActiveTenantMembership,
} from "../src/modules/authorization/repositories/tenant.repository";

vi.mock(
  "../src/modules/authorization/repositories/tenant.repository",
  () => ({
    findActiveTenantMembership: vi.fn(),
  })
);

const membershipMock = vi.mocked(
  findActiveTenantMembership
);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";

const tenant = {
  userId: USER_ID,
  organizationId: ORG_ID,
  membershipId: MEMBERSHIP_ID,
  role: OrganizationRole.TEAM_MEMBER,
};

beforeEach(() => {
  vi.resetAllMocks();
  membershipMock.mockResolvedValue(tenant);
});

describe("Tenant Authorization Service", () => {
  it("should authorize an active tenant membership", async () => {
    expect(
      await authorizeTenant(USER_ID, ORG_ID)
    ).toEqual(tenant);

    expect(membershipMock)
      .toHaveBeenCalledWith(USER_ID, ORG_ID);
  });

  it.each([
    undefined,
    null,
    "",
    "invalid-uuid",
    123,
    {},
    [],
    [ORG_ID],
  ])("should reject invalid organization ID: %j", async (id) => {
    await expect(
      authorizeTenant(USER_ID, id)
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_ORGANIZATION_ID",
    });

    expect(membershipMock).not.toHaveBeenCalled();
  });

  it("should deny access without active membership", async () => {
    membershipMock.mockResolvedValue(null);

    await expect(
      authorizeTenant(USER_ID, ORG_ID)
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TENANT_ACCESS_DENIED",
    });
  });

  it("should propagate repository failures", async () => {
    membershipMock.mockRejectedValue(
      new Error("Database unavailable")
    );

    await expect(
      authorizeTenant(USER_ID, ORG_ID)
    ).rejects.toThrow("Database unavailable");
  });
});