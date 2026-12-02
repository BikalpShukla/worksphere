import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import express from "express";
import request from "supertest";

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

import type {
  TenantFixture,
} from "./helpers/fixtures.helper";

import {
  authenticate,
} from "../../src/modules/auth/middlewares/authenticate.middleware";

import {
  requireTenant,
} from "../../src/modules/authorization/middlewares/tenant.middleware";

import {
  requirePermission,
  requirePlatformAdmin,
} from "../../src/modules/authorization/middlewares/permission.middleware";

import {
  requireProjectAccess,
  requireTaskAccess,
} from "../../src/modules/authorization/middlewares/resource.middleware";

import {
  PERMISSIONS as P,
} from "../../src/modules/authorization/config/permissions.config";

import {
  generateAccessToken,
} from "../../src/modules/auth/utils/jwt.util";
import {
  generateRefreshTokenSession,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  errorMiddleware,
} from "../../src/middlewares/error.middleware";

// ==========================================
// 1. Test-only Express application
// ==========================================

const app = express();

app.use(express.json());

const BASE = "/organizations/:organizationId";

app.get(
  `${BASE}/projects/:projectId`,
  authenticate,
  requireTenant,
  requirePermission(P.PROJECT_READ),
  requireProjectAccess("read"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.patch(
  `${BASE}/projects/:projectId`,
  authenticate,
  requireTenant,
  requirePermission(P.PROJECT_UPDATE),
  requireProjectAccess("update"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  `${BASE}/projects/:projectId/tasks/:taskId`,
  authenticate,
  requireTenant,
  requirePermission(P.TASK_READ),
  requireTaskAccess("read"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.patch(
  `${BASE}/projects/:projectId/tasks/:taskId`,
  authenticate,
  requireTenant,
  requirePermission(P.TASK_UPDATE),
  requireTaskAccess("update"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  `${BASE}/audit`,
  authenticate,
  requireTenant,
  requirePermission(P.AUDIT_READ),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  "/platform/admin",
  authenticate,
  requirePlatformAdmin,
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.use(errorMiddleware);

// ==========================================
// 2. URL helpers
// ==========================================

function projectUrl(fixture: TenantFixture): string {
  return (
    `/organizations/${fixture.organization.id}` +
    `/projects/${fixture.project.id}`
  );
}

function taskUrl(fixture: TenantFixture): string {
  return (
    `${projectUrl(fixture)}` +
    `/tasks/${fixture.task.id}`
  );
}

function auditUrl(fixture: TenantFixture): string {
  return `/organizations/${fixture.organization.id}/audit`;
}

// ==========================================
// 3. Authenticated fixture lifecycle
// ==========================================

async function withAuthenticatedTenant<T>(
  callback: (
    fixture: TenantFixture,
    accessToken: string
  ) => Promise<T>,
  role: R = R.ORGANIZATION_OWNER
): Promise<T> {
  return withCommittedTenantFixture(
    async (fixture) => {
      const session = generateRefreshTokenSession();

      try {
        await prisma.refreshToken.create({
          data: {
            userId: fixture.user.id,
            familyId: session.familyId,
            tokenHash: session.tokenHash,
            expiresAt: session.expiresAt,
          },
        });

        const access = generateAccessToken({
          userId: fixture.user.id,
          sessionId: session.familyId,
        });

        return await callback(
          fixture,
          access.accessToken
        );
      } finally {
        // Remove only this fixture's sessions.
        await prisma.$transaction(async (tx) => {
          await tx.refreshToken.updateMany({
            where: {
              userId: fixture.user.id,
              replacedByTokenId: {
                not: null,
              },
            },
            data: {
              replacedByTokenId: null,
            },
          });

          await tx.refreshToken.deleteMany({
            where: {
              userId: fixture.user.id,
            },
          });
        });
      }
    },
    role
  );
}

// ==========================================
// 4. Integration tests
// ==========================================

describe("Authorization API Integration", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ==========================================
  // Authentication enforcement
  // ==========================================

  it("should reject unauthenticated requests", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const response = await request(app)
        .get(projectUrl(fixture));

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("AUTHENTICATION_REQUIRED");
    });
  });

  it("should reject invalid access tokens", async () => {
    await withCommittedTenantFixture(async (fixture) => {
      const response = await request(app)
        .get(projectUrl(fixture))
        .set("Authorization", "Bearer invalid-token");

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_ACCESS_TOKEN");
    });
  });

  it("should reject revoked authentication sessions", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        await prisma.refreshToken.updateMany({
          where: {
            userId: fixture.user.id,
          },
          data: {
            revokedAt: new Date(),
            revocationReason: "LOGOUT",
          },
        });

        const response = await request(app)
          .get(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);

        expect(response.body.error.code)
          .toBe("INVALID_AUTHENTICATION_SESSION");
      }
    );
  });

  // ==========================================
  // Organization owner access
  // ==========================================

  it("should allow owners to read projects", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      }
    );
  });

  it("should allow owners to update projects", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      }
    );
  });

  it("should allow owners to update tasks", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(taskUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      }
    );
  });

  // ==========================================
  // Cross-tenant isolation
  // ==========================================

  it("should reject another organization's URL", async () => {
    await withAuthenticatedTenant(
      async (_first, token) => {
        await withCommittedTenantFixture(async (second) => {
          const response = await request(app)
            .get(projectUrl(second))
            .set("Authorization", `Bearer ${token}`);

          expect(response.status).toBe(403);

          expect(response.body.error.code)
            .toBe("TENANT_ACCESS_DENIED");
        });
      }
    );
  });

  it("should reject cross-tenant project identifiers", async () => {
    await withAuthenticatedTenant(
      async (first, token) => {
        await withCommittedTenantFixture(async (second) => {
          const response = await request(app)
            .get(
              `/organizations/${first.organization.id}` +
              `/projects/${second.project.id}`
            )
            .set("Authorization", `Bearer ${token}`);

          expect(response.status).toBe(404);

          expect(response.body.error.code)
            .toBe("RESOURCE_NOT_FOUND");
        });
      }
    );
  });

  it("should reject cross-tenant task identifiers", async () => {
    await withAuthenticatedTenant(
      async (first, token) => {
        await withCommittedTenantFixture(async (second) => {
          const response = await request(app)
            .get(
              `${projectUrl(first)}` +
              `/tasks/${second.task.id}`
            )
            .set("Authorization", `Bearer ${token}`);

          expect(response.status).toBe(404);

          expect(response.body.error.code)
            .toBe("RESOURCE_NOT_FOUND");
        });
      }
    );
  });

  it("should reject forged tenant identity in request body", async () => {
    await withAuthenticatedTenant(
      async (_first, token) => {
        await withCommittedTenantFixture(async (second) => {
          const response = await request(app)
            .patch(taskUrl(second))
            .set("Authorization", `Bearer ${token}`)
            .send({
              userId: second.user.id,
              membershipId: second.membership.id,
              organizationId: second.organization.id,
              role: R.ORGANIZATION_OWNER,
            });

          expect(response.status).toBe(403);

          expect(response.body.error.code)
            .toBe("TENANT_ACCESS_DENIED");
        });
      }
    );
  });

  // ==========================================
  // Role-based permissions
  // ==========================================

  it("should allow designated managers to update projects", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      },
      R.PROJECT_MANAGER
    );
  });

  it("should deny project updates to team members", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("INSUFFICIENT_PERMISSIONS");
      },
      R.TEAM_MEMBER
    );
  });

  it("should allow team members to update assigned tasks", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(taskUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      },
      R.TEAM_MEMBER
    );
  });

  it("should deny team members from updating unassigned tasks", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        await prisma.task.update({
          where: {
            id: fixture.task.id,
          },
          data: {
            assigneeMembershipId: null,
          },
        });

        const response = await request(app)
          .patch(taskUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("RESOURCE_ACCESS_DENIED");
      },
      R.TEAM_MEMBER
    );
  });

  it("should allow auditors to read tasks", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(taskUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      },
      R.AUDITOR
    );
  });

  it("should deny auditors from updating tasks", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .patch(taskUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("INSUFFICIENT_PERMISSIONS");
      },
      R.AUDITOR
    );
  });

  it("should allow auditors to access audit routes", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(auditUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      },
      R.AUDITOR
    );
  });

  it("should deny team members from accessing audit routes", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(auditUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("INSUFFICIENT_PERMISSIONS");
      },
      R.TEAM_MEMBER
    );
  });

  // ==========================================
  // Nested resource validation
  // ==========================================

  it("should reject mismatched nested project identifiers", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(
            `/organizations/${fixture.organization.id}` +
            `/projects/${randomUUID()}` +
            `/tasks/${fixture.task.id}`
          )
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(404);

        expect(response.body.error.code)
          .toBe("RESOURCE_NOT_FOUND");
      }
    );
  });

  it("should reject malformed nested project identifiers", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const response = await request(app)
          .get(
            `/organizations/${fixture.organization.id}` +
            `/projects/invalid-id` +
            `/tasks/${fixture.task.id}`
          )
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(400);

        expect(response.body.error.code)
          .toBe("INVALID_RESOURCE_ID");
      }
    );
  });

  // ==========================================
  // Dynamic authorization changes
  // ==========================================

  it("should enforce role changes without issuing a new JWT", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        const initial = await request(app)
          .patch(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(initial.status).toBe(200);

        await prisma.membership.update({
          where: {
            id: fixture.membership.id,
          },
          data: {
            role: R.AUDITOR,
          },
        });

        const updated = await request(app)
          .patch(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(updated.status).toBe(403);

        expect(updated.body.error.code)
          .toBe("INSUFFICIENT_PERMISSIONS");
      }
    );
  });

  it("should reject deactivated memberships", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        await prisma.membership.update({
          where: {
            id: fixture.membership.id,
          },
          data: {
            isActive: false,
          },
        });

        const response = await request(app)
          .get(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("TENANT_ACCESS_DENIED");
      }
    );
  });

  it("should reject deactivated organizations", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        await prisma.organization.update({
          where: {
            id: fixture.organization.id,
          },
          data: {
            isActive: false,
          },
        });

        const response = await request(app)
          .get(projectUrl(fixture))
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("TENANT_ACCESS_DENIED");
      }
    );
  });

  // ==========================================
  // Platform administrator isolation
  // ==========================================

  it("should deny platform routes to organization owners", async () => {
    await withAuthenticatedTenant(
      async (_fixture, token) => {
        const response = await request(app)
          .get("/platform/admin")
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(403);

        expect(response.body.error.code)
          .toBe("PLATFORM_ADMIN_REQUIRED");
      }
    );
  });

  it("should allow platform administrators to access platform routes", async () => {
    await withAuthenticatedTenant(
      async (fixture, token) => {
        await prisma.user.update({
          where: {
            id: fixture.user.id,
          },
          data: {
            isPlatformAdmin: true,
          },
        });

        const response = await request(app)
          .get("/platform/admin")
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
      }
    );
  });

  it("should not bypass tenant isolation for platform administrators", async () => {
    await withAuthenticatedTenant(
      async (first, token) => {
        await prisma.user.update({
          where: {
            id: first.user.id,
          },
          data: {
            isPlatformAdmin: true,
          },
        });

        await withCommittedTenantFixture(async (second) => {
          const response = await request(app)
            .get(projectUrl(second))
            .set("Authorization", `Bearer ${token}`);

          expect(response.status).toBe(403);

          expect(response.body.error.code)
            .toBe("TENANT_ACCESS_DENIED");
        });
      }
    );
  });
});