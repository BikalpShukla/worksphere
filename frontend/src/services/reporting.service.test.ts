import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { AppStore } from "@/store";
import {
  authenticatedRequest,
} from "@/lib/authenticated-api-client";
import {
  getProjectAnalytics,
} from "./analytics.service";
import {
  getAuditLogs,
} from "./audit.service";
vi.mock("@/lib/authenticated-api-client", () => ({
  authenticatedRequest: vi.fn(),
}));
const request = vi.mocked(authenticatedRequest);
const store = {} as AppStore;
const organizationId =
  "11111111-1111-4111-8111-111111111111";
const projectId =
  "22222222-2222-4222-8222-222222222222";
const otherOrganizationId =
  "33333333-3333-4333-8333-333333333333";
const analytics = {
  organizationId,
  projectId,
  report: "project-health",
  generatedAt: "2026-12-02T12:00:00.000Z",
  results: {
    totalTasks: 10,
  },
};
const auditEvent = {
  id: projectId,
  organizationId,
  actorUserId: null,
  actorMembershipId: null,
  action: "task.created",
  resourceType: "task",
  resourceId: projectId,
  outcome: "SUCCESS",
  requestId: null,
  createdAt: "2026-12-02T12:00:00.000Z",
};
function auditResponse(
  items = [auditEvent]
) {
  return {
    success: true,
    data: {
      items,
      pagination: {
        page: 1,
        limit: 20,
        total: items.length,
        totalPages: items.length ? 1 : 0,
      },
    },
  };
}
beforeEach(() => {
  vi.resetAllMocks();
});
describe("Analytics service", () => {
  it("requests the scoped analytics endpoint", async () => {
    request.mockResolvedValue({
      success: true,
      data: analytics,
    });
    const signal = new AbortController().signal;
    const result = await getProjectAnalytics(
      store,
      organizationId,
      projectId,
      "project-health",
      signal
    );
    expect(result).toEqual(analytics);
    expect(request).toHaveBeenCalledWith(
      store,
      `/organizations/${organizationId}/projects/${projectId}/analytics/project-health`,
      expect.anything(),
      { signal }
    );
  });
  it("rejects cross-tenant analytics response", async () => {
    request.mockResolvedValue({
      success: true,
      data: {
        ...analytics,
        organizationId: otherOrganizationId,
      },
    });
    await expect(getProjectAnalytics(
      store,
      organizationId,
      projectId,
      "project-health"
    )).rejects.toThrow("scope mismatch");
  });
  it("rejects mismatched project response", async () => {
    request.mockResolvedValue({
      success: true,
      data: {
        ...analytics,
        projectId: otherOrganizationId,
      },
    });
    await expect(getProjectAnalytics(
      store,
      organizationId,
      projectId,
      "project-health"
    )).rejects.toThrow("scope mismatch");
  });
  it("rejects mismatched report response", async () => {
    request.mockResolvedValue({
      success: true,
      data: {
        ...analytics,
        report: "delivery",
      },
    });
    await expect(getProjectAnalytics(
      store,
      organizationId,
      projectId,
      "project-health"
    )).rejects.toThrow("scope mismatch");
  });
  it("propagates API failures", async () => {
    request.mockRejectedValue(
      new Error("Analytics unavailable")
    );
    await expect(getProjectAnalytics(
      store,
      organizationId,
      projectId,
      "project-health"
    )).rejects.toThrow("Analytics unavailable");
  });
});
describe("Audit service", () => {
  it("requests scoped audit logs with filters", async () => {
    request.mockResolvedValue(auditResponse());
    const result = await getAuditLogs(
      store,
      organizationId,
      {
        page: 1,
        limit: 20,
        outcome: "SUCCESS",
      }
    );
    expect(result.items).toHaveLength(1);
    expect(request).toHaveBeenCalledWith(
      store,
      `/organizations/${organizationId}/audit-logs?page=1&limit=20&outcome=SUCCESS`,
      expect.anything(),
      expect.anything()
    );
  });
  it("rejects cross-tenant audit records", async () => {
    request.mockResolvedValue(auditResponse([
      {
        ...auditEvent,
        organizationId: otherOrganizationId,
      },
    ]));
    await expect(getAuditLogs(
      store,
      organizationId
    )).rejects.toThrow("scope mismatch");
  });
  it("accepts empty audit results", async () => {
    request.mockResolvedValue(auditResponse([]));
    const result = await getAuditLogs(
      store,
      organizationId
    );
    expect(result.items).toEqual([]);
  });
  it("rejects invalid filters before API request", async () => {
    await expect(getAuditLogs(
      store,
      organizationId,
      { actorUserId: "invalid" }
    )).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it("propagates authorization failures", async () => {
    request.mockRejectedValue(
      new Error("Permission denied")
    );
    await expect(getAuditLogs(
      store,
      organizationId
    )).rejects.toThrow("Permission denied");
  });
});
