import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import { prisma } from "../src/config/database";

import {
  findProjectAccessRecord,
  findTaskAccessRecord,
} from "../src/modules/authorization/repositories/resource.repository";

vi.mock("../src/config/database", () => ({
  prisma: {
    project: {
      findFirst: vi.fn(),
    },
    task: {
      findFirst: vi.fn(),
    },
  },
}));

const projectMock = vi.mocked(
  prisma.project.findFirst
);

const taskMock = vi.mocked(
  prisma.task.findFirst
);

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const TASK_ID = "33333333-3333-4333-8333-333333333333";
const MEMBERSHIP_ID = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("Resource Repository", () => {
  it("should scope project lookup to the organization", async () => {
    projectMock.mockResolvedValue(null);

    await findProjectAccessRecord(
      ORG_ID,
      PROJECT_ID,
      MEMBERSHIP_ID
    );

    expect(projectMock).toHaveBeenCalledWith({
      where: {
        id: PROJECT_ID,
        organizationId: ORG_ID,
      },
      select: {
        id: true,
        organizationId: true,
        managerMembershipId: true,
        projectMembers: {
          where: {
            membershipId: MEMBERSHIP_ID,
          },
          select: {
            membershipId: true,
          },
          take: 1,
        },
      },
    });
  });

  it("should scope task lookup to the organization", async () => {
    taskMock.mockResolvedValue(null);

    await findTaskAccessRecord(ORG_ID, TASK_ID);

    expect(taskMock).toHaveBeenCalledWith({
      where: {
        id: TASK_ID,
        organizationId: ORG_ID,
      },
      select: {
        id: true,
        organizationId: true,
        projectId: true,
        assigneeMembershipId: true,
        createdByMembershipId: true,
      },
    });
  });

  it("should return null for missing projects", async () => {
    projectMock.mockResolvedValue(null);

    expect(
      await findProjectAccessRecord(
        ORG_ID,
        PROJECT_ID,
        MEMBERSHIP_ID
      )
    ).toBeNull();
  });

  it("should return null for missing tasks", async () => {
    taskMock.mockResolvedValue(null);

    expect(
      await findTaskAccessRecord(ORG_ID, TASK_ID)
    ).toBeNull();
  });

  it("should propagate project lookup failures", async () => {
    projectMock.mockRejectedValue(
      new Error("Project lookup failed")
    );

    await expect(
      findProjectAccessRecord(
        ORG_ID,
        PROJECT_ID,
        MEMBERSHIP_ID
      )
    ).rejects.toThrow("Project lookup failed");
  });

  it("should propagate task lookup failures", async () => {
    taskMock.mockRejectedValue(
      new Error("Task lookup failed")
    );

    await expect(
      findTaskAccessRecord(ORG_ID, TASK_ID)
    ).rejects.toThrow("Task lookup failed");
  });
});