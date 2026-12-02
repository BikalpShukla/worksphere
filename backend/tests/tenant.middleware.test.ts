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
  OrganizationRole,
} from "../src/generated/prisma/enums";

import { AppError } from "../src/errors/AppError";

import {
  requireTenant,
  requireTenantContext,
} from "../src/modules/authorization/middlewares/tenant.middleware";

import {
  authorizeTenant,
} from "../src/modules/authorization/services/tenant.service";

import {
  requireAuthContext,
} from "../src/modules/auth/middlewares/authenticate.middleware";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

vi.mock(
  "../src/modules/authorization/services/tenant.service",
  () => ({
    authorizeTenant: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/middlewares/authenticate.middleware",
  () => ({
    requireAuthContext: vi.fn(),
  })
);

const authorizeMock = vi.mocked(authorizeTenant);
const authMock = vi.mocked(requireAuthContext);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";

const tenant = {
  userId: USER_ID,
  organizationId: ORG_ID,
  membershipId: MEMBERSHIP_ID,
  role: OrganizationRole.TEAM_MEMBER,
};

const app = express();

app.use(express.json());

app.post(
  "/organizations/:organizationId",
  requireTenant,
  (req, res) => {
    res.json(requireTenantContext(req));
  }
);

app.get("/missing-context", (req, res) => {
  res.json(requireTenantContext(req));
});

app.use(errorMiddleware);

beforeEach(() => {
  vi.resetAllMocks();

  authMock.mockReturnValue({
    userId: USER_ID,
    sessionId: MEMBERSHIP_ID,
    tokenId: MEMBERSHIP_ID,
    issuedAt: 100,
    expiresAt: 1000,
    user: {
      id: USER_ID,
      name: "Test User",
      email: "test@worksphere.example",
      isPlatformAdmin: false,
      isActive: true,
      emailVerifiedAt: null,
    },
  });

  authorizeMock.mockResolvedValue(tenant);
});

describe("Tenant Middleware", () => {
  it("should attach trusted tenant context", async () => {
    const response = await request(app)
      .post(`/organizations/${ORG_ID}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(tenant);

    expect(authorizeMock)
      .toHaveBeenCalledWith(USER_ID, ORG_ID);
  });

  it("should ignore forged body identities", async () => {
    const response = await request(app)
      .post(`/organizations/${ORG_ID}`)
      .send({
        userId: "forged-user",
        organizationId: "forged-org",
        role: "ORGANIZATION_OWNER",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(tenant);

    expect(authorizeMock)
      .toHaveBeenCalledWith(USER_ID, ORG_ID);
  });

  it("should reject unauthenticated requests", async () => {
    authMock.mockImplementation(() => {
      throw new AppError(
        "Authentication is required",
        401,
        "AUTHENTICATION_REQUIRED"
      );
    });

    const response = await request(app)
      .post(`/organizations/${ORG_ID}`);

    expect(response.status).toBe(401);
    expect(authorizeMock).not.toHaveBeenCalled();
  });

  it("should propagate invalid organization errors", async () => {
    authorizeMock.mockRejectedValue(
      new AppError(
        "Invalid organization identifier",
        400,
        "INVALID_ORGANIZATION_ID"
      )
    );

    const response = await request(app)
      .post("/organizations/invalid");

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe("INVALID_ORGANIZATION_ID");
  });

  it("should deny unauthorized tenant access", async () => {
    authorizeMock.mockRejectedValue(
      new AppError(
        "Organization access denied",
        403,
        "TENANT_ACCESS_DENIED"
      )
    );

    const response = await request(app)
      .post(`/organizations/${ORG_ID}`);

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("TENANT_ACCESS_DENIED");
  });

  it("should reject missing tenant context", async () => {
    const response = await request(app)
      .get("/missing-context");

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("TENANT_ACCESS_DENIED");
  });

  it("should safely handle unexpected failures", async () => {
    authorizeMock.mockRejectedValue(
      new Error("Sensitive database details")
    );

    const response = await request(app)
      .post(`/organizations/${ORG_ID}`);

    expect(response.status).toBe(500);

    expect(JSON.stringify(response.body))
      .not.toContain("Sensitive database details");
  });
});