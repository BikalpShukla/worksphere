import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuditLogsPanel } from "./AuditLogsPanel";
const mocks = vi.hoisted(() => ({
  audit: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/hooks/useAuditLogs", () => ({
  useAuditLogs: mocks.audit,
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
const actorUserId = "22222222-2222-4222-8222-222222222222";
const auditEvent = {
  id: "33333333-3333-4333-8333-333333333333",
  organizationId,
  actorUserId,
  actorMembershipId: null,
  action: "TASK_UPDATED",
  resourceType: "TASK",
  resourceId: null,
  outcome: "SUCCESS",
  requestId: "request-123",
  createdAt: "2026-12-03T10:00:00.000Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.audit.mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: mocks.refetch,
    data: {
      items: [auditEvent],
      pagination: {
        page: 1,
        limit: 20,
        total: 40,
        totalPages: 2,
      },
    },
  });
});
function renderPanel(workspace = "organization") {
  return render(
    <AuditLogsPanel
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
describe("AuditLogsPanel", () => {
  it("renders recorded audit events", () => {
    renderPanel();
    expect(screen.getByText("TASK_UPDATED")).toBeInTheDocument();
    expect(screen.getByText("request-123")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
  it.each(["manager", "member", "platform"])(
    "blocks unauthorized workspace %s",
    workspace => {
      renderPanel(workspace);
      expect(screen.getByText("Access denied")).toBeInTheDocument();
      expect(mocks.audit).not.toHaveBeenCalled();
    }
  );
  it("allows auditor access", () => {
    renderPanel("auditor");
    expect(screen.getByText("TASK_UPDATED")).toBeInTheDocument();
  });
  it("applies server-side filters", () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("Action"), {
      target: { value: "TASK_UPDATED" },
    });
    fireEvent.change(screen.getByLabelText("Outcome"), {
      target: { value: "SUCCESS" },
    });
    fireEvent.change(screen.getByLabelText("Actor user ID"), {
      target: { value: actorUserId },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Apply filters" })
    );
    expect(mocks.audit).toHaveBeenLastCalledWith(
      organizationId,
      {
        page: 1,
        limit: 20,
        action: "TASK_UPDATED",
        outcome: "SUCCESS",
        actorUserId,
      }
    );
  });
  it("rejects invalid actor UUID", () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("Actor user ID"), {
      target: { value: "invalid-uuid" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Apply filters" })
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(mocks.audit).toHaveBeenLastCalledWith(
      organizationId,
      { page: 1, limit: 20 }
    );
  });
  it("resets filters", () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("Action"), {
      target: { value: "TASK_UPDATED" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Apply filters" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reset filters" })
    );
    expect(screen.getByLabelText("Action")).toHaveValue("");
    expect(mocks.audit).toHaveBeenLastCalledWith(
      organizationId,
      { page: 1, limit: 20 }
    );
  });
  it("loads the next page", () => {
    renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: "Next" })
    );
    expect(mocks.audit).toHaveBeenLastCalledWith(
      organizationId,
      { page: 2, limit: 20 }
    );
  });
  it("refreshes audit records", () => {
    renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh logs" })
    );
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
  it("renders an empty state", () => {
    mocks.audit.mockReturnValue({
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: mocks.refetch,
      data: {
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      },
    });
    renderPanel();
    expect(screen.getByText("No audit events")).toBeInTheDocument();
  });
  it("renders API failures", () => {
    mocks.audit.mockReturnValue({
      isPending: false,
      isError: true,
      isFetching: false,
      error: new Error("Audit API unavailable"),
      refetch: mocks.refetch,
    });
    renderPanel();
    expect(
      screen.getByText("Audit API unavailable")
    ).toBeInTheDocument();
  });
});
