import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import express from "express";
import request from "supertest";

import {
  OrganizationRole as R,
} from "../src/generated/prisma/enums";

import { AppError } from "../src/errors/AppError";

import {
  PERMISSIONS as P,
} from "../src/modules/authorization/config/permissions.config";

import {
  requirePermission,
  requirePlatformAdmin,
} from "../src/modules/authorization/middlewares/permission.middleware";

import {
  requireTenantContext,
} from "../src/modules/authorization/middlewares/tenant.middleware";

import {
  requireAuthContext,
} from "../src/modules/auth/middlewares/authenticate.middleware";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

vi.mock(
  "../src/modules/auth/middlewares/authenticate.middleware",
  () => ({
    requireAuthContext: vi.fn(),
  })
);

vi.mock(
  "../src/modules/authorization/middlewares/tenant.middleware",
  () => ({
    requireTenantContext: vi.fn(),
  })
);

const authMock = vi.mocked(requireAuthContext);
const tenantMock = vi.mocked(requireTenantContext);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";

function createAuth(isPlatformAdmin = false) {
  return {
    userId: USER_ID,
    sessionId: MEMBERSHIP_ID,
    tokenId: MEMBERSHIP_ID,
    issuedAt: 100,
    expiresAt: 1000,
    user: {
      id: USER_ID,
      name: "Test User",
      email: "test@worksphere.example",
      isPlatformAdmin,
      isActive: true,
      emailVerifiedAt: null,
    },
  };
}

const tenant = {
  userId: USER_ID,
  organizationId: ORG_ID,
  membershipId: MEMBERSHIP_ID,
  role: R.ORGANIZATION_OWNER,
};

const app = express();

app.post(
  "/manage",
  requirePermission(P.ORGANIZATION_MANAGE),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  "/platform",
  requirePlatformAdmin,
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.use(errorMiddleware);

beforeEach(() => {
  vi.resetAllMocks();
  authMock.mockReturnValue(createAuth());
  tenantMock.mockReturnValue(tenant);
});

describe("Permission Middleware", () => {
  it("should allow authorized organization owners", async () => {
    expect(
      (await request(app).post("/manage")).status
    ).toBe(200);
  });

  it.each([
    R.PROJECT_MANAGER,
    R.TEAM_MEMBER,
    R.AUDITOR,
  ])("should deny organization management to %s", async (role) => {
    tenantMock.mockReturnValue({
      ...tenant,
      role,
    });

    const response = await request(app)
      .post("/manage");

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("INSUFFICIENT_PERMISSIONS");
  });

  it("should reject mismatched tenant identities", async () => {
    tenantMock.mockReturnValue({
      ...tenant,
      userId: MEMBERSHIP_ID,
    });

    const response = await request(app)
      .post("/manage");

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("TENANT_ACCESS_DENIED");
  });

  it("should reject missing authentication", async () => {
    authMock.mockImplementation(() => {
      throw new AppError(
        "Authentication is required",
        401,
        "AUTHENTICATION_REQUIRED"
      );
    });

    expect(
      (await request(app).post("/manage")).status
    ).toBe(401);

    expect(tenantMock).not.toHaveBeenCalled();
  });

  it("should reject missing tenant context", async () => {
    tenantMock.mockImplementation(() => {
      throw new AppError(
        "Organization access denied",
        403,
        "TENANT_ACCESS_DENIED"
      );
    });

    expect(
      (await request(app).post("/manage")).status
    ).toBe(403);
  });

  it("should allow platform administrators", async () => {
    authMock.mockReturnValue(createAuth(true));

    expect(
      (await request(app).get("/platform")).status
    ).toBe(200);
  });

  it("should reject ordinary users from platform routes", async () => {
    const response = await request(app)
      .get("/platform");

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("PLATFORM_ADMIN_REQUIRED");
  });

  it("should not automatically bypass tenant permissions for platform admins", async () => {
    authMock.mockReturnValue(createAuth(true));

    tenantMock.mockReturnValue({
      ...tenant,
      role: R.TEAM_MEMBER,
    });

    expect(
      (await request(app).post("/manage")).status
    ).toBe(403);
  });
});