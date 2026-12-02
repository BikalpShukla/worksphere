import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import express from "express";
import request from "supertest";

import { AppError } from "../src/errors/AppError";

import {
  OrganizationRole,
} from "../src/generated/prisma/enums";

import {
  requireProjectAccess,
  requireTaskAccess,
} from "../src/modules/authorization/middlewares/resource.middleware";

import {
  requireTenantContext,
} from "../src/modules/authorization/middlewares/tenant.middleware";

import {
  requireAuthContext,
} from "../src/modules/auth/middlewares/authenticate.middleware";

import {
  authorizeProject,
  authorizeTask,
} from "../src/modules/authorization/services/resource.service";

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

vi.mock(
  "../src/modules/authorization/services/resource.service",
  () => ({
    authorizeProject: vi.fn(),
    authorizeTask: vi.fn(),
  })
);

const authMock = vi.mocked(requireAuthContext);
const tenantMock = vi.mocked(requireTenantContext);
const projectMock = vi.mocked(authorizeProject);
const taskMock = vi.mocked(authorizeTask);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";
const PROJECT_ID = "44444444-4444-4444-8444-444444444444";
const TASK_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_ID = "66666666-6666-4666-8666-666666666666";

const tenant = {
  userId: USER_ID,
  organizationId: ORG_ID,
  membershipId: MEMBERSHIP_ID,
  role: OrganizationRole.ORGANIZATION_OWNER,
};

const auth = {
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
};

const project = {
  id: PROJECT_ID,
  organizationId: ORG_ID,
  managerMembershipId: MEMBERSHIP_ID,
  projectMembers: [],
};

const task = {
  id: TASK_ID,
  organizationId: ORG_ID,
  projectId: PROJECT_ID,
  assigneeMembershipId: MEMBERSHIP_ID,
  createdByMembershipId: MEMBERSHIP_ID,
};

const app = express();

app.use(express.json());

app.get(
  "/projects/:projectId",
  requireProjectAccess("read"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.patch(
  "/projects/:projectId",
  requireProjectAccess("update"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  "/tasks/:taskId",
  requireTaskAccess("read"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.patch(
  "/tasks/:taskId",
  requireTaskAccess("update"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.get(
  "/projects/:projectId/tasks/:taskId",
  requireTaskAccess("read"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.patch(
  "/projects/:projectId/tasks/:taskId",
  requireTaskAccess("update"),
  (_req, res) => {
    res.sendStatus(200);
  }
);

app.use(errorMiddleware);

beforeEach(() => {
  vi.resetAllMocks();

  authMock.mockReturnValue(auth);
  tenantMock.mockReturnValue(tenant);
  projectMock.mockResolvedValue(project);
  taskMock.mockResolvedValue(task);
});

describe("Resource Authorization Middleware", () => {
  it("should authorize project read requests", async () => {
    const response = await request(app)
      .get(`/projects/${PROJECT_ID}`);

    expect(response.status).toBe(200);

    expect(projectMock).toHaveBeenCalledWith(
      tenant,
      PROJECT_ID,
      "read"
    );
  });

  it("should authorize project update requests", async () => {
    const response = await request(app)
      .patch(`/projects/${PROJECT_ID}`);

    expect(response.status).toBe(200);

    expect(projectMock).toHaveBeenCalledWith(
      tenant,
      PROJECT_ID,
      "update"
    );
  });

  it("should authorize task read requests", async () => {
    const response = await request(app)
      .get(`/tasks/${TASK_ID}`);

    expect(response.status).toBe(200);

    expect(taskMock).toHaveBeenCalledWith(
      tenant,
      TASK_ID,
      "read"
    );
  });

  it("should authorize task update requests", async () => {
    const response = await request(app)
      .patch(`/tasks/${TASK_ID}`);

    expect(response.status).toBe(200);

    expect(taskMock).toHaveBeenCalledWith(
      tenant,
      TASK_ID,
      "update"
    );
  });

  it("should ignore forged body identifiers", async () => {
    const response = await request(app)
      .patch(`/tasks/${TASK_ID}`)
      .send({
        taskId: OTHER_ID,
        organizationId: OTHER_ID,
      });

    expect(response.status).toBe(200);

    expect(taskMock).toHaveBeenCalledWith(
      tenant,
      TASK_ID,
      "update"
    );
  });

  it.each([
    `/projects/${PROJECT_ID}`,
    `/tasks/${TASK_ID}`,
  ])("should reject missing authentication: %s", async (path) => {
    authMock.mockImplementation(() => {
      throw new AppError(
        "Authentication is required",
        401,
        "AUTHENTICATION_REQUIRED"
      );
    });

    const response = await request(app).get(path);

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe("AUTHENTICATION_REQUIRED");

    expect(tenantMock).not.toHaveBeenCalled();
    expect(projectMock).not.toHaveBeenCalled();
    expect(taskMock).not.toHaveBeenCalled();
  });

  it.each([
    `/projects/${PROJECT_ID}`,
    `/tasks/${TASK_ID}`,
  ])("should reject missing tenant context: %s", async (path) => {
    tenantMock.mockImplementation(() => {
      throw new AppError(
        "Organization access denied",
        403,
        "TENANT_ACCESS_DENIED"
      );
    });

    const response = await request(app).get(path);

    expect(response.status).toBe(403);
    expect(response.body.error.code)
      .toBe("TENANT_ACCESS_DENIED");

    expect(projectMock).not.toHaveBeenCalled();
    expect(taskMock).not.toHaveBeenCalled();
  });

  it.each([
    `/projects/${PROJECT_ID}`,
    `/tasks/${TASK_ID}`,
  ])("should reject mismatched tenant identities: %s", async (path) => {
    tenantMock.mockReturnValue({
      ...tenant,
      userId: OTHER_ID,
    });

    const response = await request(app).get(path);

    expect(response.status).toBe(403);
    expect(response.body.error.code)
      .toBe("TENANT_ACCESS_DENIED");

    expect(projectMock).not.toHaveBeenCalled();
    expect(taskMock).not.toHaveBeenCalled();
  });

  it("should authorize matching nested project and task IDs", async () => {
    const response = await request(app)
      .get(`/projects/${PROJECT_ID}/tasks/${TASK_ID}`);

    expect(response.status).toBe(200);
  });

  it("should authorize matching nested task updates", async () => {
    const response = await request(app)
      .patch(`/projects/${PROJECT_ID}/tasks/${TASK_ID}`);

    expect(response.status).toBe(200);

    expect(taskMock).toHaveBeenCalledWith(
      tenant,
      TASK_ID,
      "update"
    );
  });

  it("should reject mismatched nested project IDs", async () => {
    const response = await request(app)
      .get(`/projects/${OTHER_ID}/tasks/${TASK_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe("RESOURCE_NOT_FOUND");
  });

  it("should reject mismatched nested task updates", async () => {
    const response = await request(app)
      .patch(`/projects/${OTHER_ID}/tasks/${TASK_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe("RESOURCE_NOT_FOUND");
  });

  it("should reject malformed nested project IDs", async () => {
    const response = await request(app)
      .get(`/projects/invalid-id/tasks/${TASK_ID}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code)
      .toBe("INVALID_RESOURCE_ID");
  });

  it("should compare project UUIDs case-insensitively", async () => {
    const lowercaseId =
      "abcdefab-abcd-4abc-8abc-abcdefabcdef";

    taskMock.mockResolvedValue({
      ...task,
      projectId: lowercaseId,
    });

    const response = await request(app)
      .get(
        `/projects/${lowercaseId.toUpperCase()}/tasks/${TASK_ID}`
      );

    expect(response.status).toBe(200);
  });

  it("should propagate project authorization failures", async () => {
    projectMock.mockRejectedValue(
      new AppError(
        "Resource access denied",
        403,
        "RESOURCE_ACCESS_DENIED"
      )
    );

    const response = await request(app)
      .patch(`/projects/${PROJECT_ID}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code)
      .toBe("RESOURCE_ACCESS_DENIED");
  });

  it("should propagate task not-found errors", async () => {
    taskMock.mockRejectedValue(
      new AppError(
        "Resource not found",
        404,
        "RESOURCE_NOT_FOUND"
      )
    );

    const response = await request(app)
      .get(`/tasks/${TASK_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe("RESOURCE_NOT_FOUND");
  });

  it("should safely handle unexpected failures", async () => {
    taskMock.mockRejectedValue(
      new Error("Sensitive database details")
    );

    const response = await request(app)
      .get(`/tasks/${TASK_ID}`);

    expect(response.status).toBe(500);

    expect(JSON.stringify(response.body))
      .not.toContain("Sensitive database details");
  });
});