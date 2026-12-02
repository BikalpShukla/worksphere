import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import {
  OrganizationRole as R,
} from "../src/generated/prisma/enums";

import type {
  OrganizationRole,
} from "../src/generated/prisma/enums";

import {
  authorizeProject,
  authorizeTask,
} from "../src/modules/authorization/services/resource.service";

import {
  findProjectAccessRecord,
  findTaskAccessRecord,
} from "../src/modules/authorization/repositories/resource.repository";

import type {
  TenantContext,
} from "../src/modules/authorization/types/tenant-context.types";

vi.mock(
  "../src/modules/authorization/repositories/resource.repository",
  () => ({
    findProjectAccessRecord: vi.fn(),
    findTaskAccessRecord: vi.fn(),
  })
);

const projectMock = vi.mocked(findProjectAccessRecord);
const taskMock = vi.mocked(findTaskAccessRecord);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333";
const PROJECT_ID = "44444444-4444-4444-8444-444444444444";
const TASK_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_ID = "66666666-6666-4666-8666-666666666666";

function tenant(role: OrganizationRole): TenantContext {
  return {
    userId: USER_ID,
    organizationId: ORG_ID,
    membershipId: MEMBERSHIP_ID,
    role,
  };
}

function project(
  isManager = false,
  isMember = true
) {
  return {
    id: PROJECT_ID,
    organizationId: ORG_ID,
    managerMembershipId:
      isManager ? MEMBERSHIP_ID : OTHER_ID,
    projectMembers: isMember
      ? [{ membershipId: MEMBERSHIP_ID }]
      : [],
  };
}

function task(isAssigned = true) {
  return {
    id: TASK_ID,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    assigneeMembershipId:
      isAssigned ? MEMBERSHIP_ID : OTHER_ID,
    createdByMembershipId: OTHER_ID,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  projectMock.mockResolvedValue(project());
  taskMock.mockResolvedValue(task());
});

describe("Resource Authorization Service", () => {
  describe("Project authorization", () => {
    it.each([
      undefined,
      null,
      "",
      "invalid",
      123,
      {},
      [],
    ])("should reject invalid project ID %j", async (id) => {
      await expect(
        authorizeProject(
          tenant(R.ORGANIZATION_OWNER),
          id,
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_RESOURCE_ID",
      });

      expect(projectMock).not.toHaveBeenCalled();
    });

    it("should use tenant-scoped project lookup", async () => {
      await authorizeProject(
        tenant(R.TEAM_MEMBER),
        PROJECT_ID,
        "read"
      );

      expect(projectMock).toHaveBeenCalledWith(
        ORG_ID,
        PROJECT_ID,
        MEMBERSHIP_ID
      );
    });

    it("should hide missing or cross-tenant projects", async () => {
      projectMock.mockResolvedValue(null);

      await expect(
        authorizeProject(
          tenant(R.ORGANIZATION_OWNER),
          PROJECT_ID,
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 404,
        code: "RESOURCE_NOT_FOUND",
      });
    });

    it.each(["read", "update"] as const)(
      "should allow owners to %s tenant projects",
      async (action) => {
        projectMock.mockResolvedValue(
          project(false, false)
        );

        await expect(
          authorizeProject(
            tenant(R.ORGANIZATION_OWNER),
            PROJECT_ID,
            action
          )
        ).resolves.toEqual(project(false, false));
      }
    );

    it("should allow auditors to read tenant projects", async () => {
      projectMock.mockResolvedValue(
        project(false, false)
      );

      await expect(
        authorizeProject(
          tenant(R.AUDITOR),
          PROJECT_ID,
          "read"
        )
      ).resolves.toEqual(project(false, false));
    });

    it.each([R.AUDITOR, R.TEAM_MEMBER])(
      "should deny project updates to %s",
      async (role) => {
        await expect(
          authorizeProject(
            tenant(role),
            PROJECT_ID,
            "update"
          )
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "INSUFFICIENT_PERMISSIONS",
        });

        expect(projectMock).not.toHaveBeenCalled();
      }
    );

    it("should allow assigned project managers to read", async () => {
      projectMock.mockResolvedValue(
        project(true, false)
      );

      await expect(
        authorizeProject(
          tenant(R.PROJECT_MANAGER),
          PROJECT_ID,
          "read"
        )
      ).resolves.toEqual(project(true, false));
    });

    it("should allow assigned project managers to update", async () => {
      projectMock.mockResolvedValue(
        project(true, false)
      );

      await expect(
        authorizeProject(
          tenant(R.PROJECT_MANAGER),
          PROJECT_ID,
          "update"
        )
      ).resolves.toEqual(project(true, false));
    });

    it("should deny updates by non-managing project managers", async () => {
      await expect(
        authorizeProject(
          tenant(R.PROJECT_MANAGER),
          PROJECT_ID,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    });

    it("should allow project members to read", async () => {
      await expect(
        authorizeProject(
          tenant(R.TEAM_MEMBER),
          PROJECT_ID,
          "read"
        )
      ).resolves.toEqual(project());
    });

    it.each([R.TEAM_MEMBER, R.PROJECT_MANAGER])(
      "should deny unrelated project access to %s",
      async (role) => {
        projectMock.mockResolvedValue(
          project(false, false)
        );

        await expect(
          authorizeProject(
            tenant(role),
            PROJECT_ID,
            "read"
          )
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "RESOURCE_ACCESS_DENIED",
        });
      }
    );

    it("should propagate project repository failures", async () => {
      projectMock.mockRejectedValue(
        new Error("Database failure")
      );

      await expect(
        authorizeProject(
          tenant(R.TEAM_MEMBER),
          PROJECT_ID,
          "read"
        )
      ).rejects.toThrow("Database failure");
    });
  });

  describe("Task authorization", () => {
    it("should reject invalid task identifiers", async () => {
      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          "invalid",
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_RESOURCE_ID",
      });

      expect(taskMock).not.toHaveBeenCalled();
    });

    it("should deny auditor task updates", async () => {
      await expect(
        authorizeTask(
          tenant(R.AUDITOR),
          TASK_ID,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      });

      expect(taskMock).not.toHaveBeenCalled();
    });

    it("should hide missing or cross-tenant tasks", async () => {
      taskMock.mockResolvedValue(null);

      await expect(
        authorizeTask(
          tenant(R.ORGANIZATION_OWNER),
          TASK_ID,
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 404,
        code: "RESOURCE_NOT_FOUND",
      });

      expect(projectMock).not.toHaveBeenCalled();
    });

    it("should scope task and parent project lookups", async () => {
      await authorizeTask(
        tenant(R.TEAM_MEMBER),
        TASK_ID,
        "read"
      );

      expect(taskMock).toHaveBeenCalledWith(
        ORG_ID,
        TASK_ID
      );

      expect(projectMock).toHaveBeenCalledWith(
        ORG_ID,
        PROJECT_ID,
        MEMBERSHIP_ID
      );
    });

    it("should allow reading tasks in accessible projects", async () => {
      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          TASK_ID,
          "read"
        )
      ).resolves.toEqual(task());
    });

    it("should deny task access when parent project is inaccessible", async () => {
      projectMock.mockResolvedValue(
        project(false, false)
      );

      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          TASK_ID,
          "read"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    });

    it("should allow organization owners to update tasks", async () => {
      await expect(
        authorizeTask(
          tenant(R.ORGANIZATION_OWNER),
          TASK_ID,
          "update"
        )
      ).resolves.toEqual(task());
    });

    it("should allow managing project managers to update tasks", async () => {
      projectMock.mockResolvedValue(
        project(true, false)
      );

      await expect(
        authorizeTask(
          tenant(R.PROJECT_MANAGER),
          TASK_ID,
          "update"
        )
      ).resolves.toEqual(task());
    });

    it("should deny non-managing project managers", async () => {
      await expect(
        authorizeTask(
          tenant(R.PROJECT_MANAGER),
          TASK_ID,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    });

    it("should allow members to update assigned tasks", async () => {
      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          TASK_ID,
          "update"
        )
      ).resolves.toEqual(task());
    });

    it("should deny members from updating unassigned tasks", async () => {
      taskMock.mockResolvedValue(task(false));

      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          TASK_ID,
          "update"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "RESOURCE_ACCESS_DENIED",
      });
    });

    it("should propagate task repository failures", async () => {
      taskMock.mockRejectedValue(
        new Error("Database failure")
      );

      await expect(
        authorizeTask(
          tenant(R.TEAM_MEMBER),
          TASK_ID,
          "read"
        )
      ).rejects.toThrow("Database failure");
    });
  });
});