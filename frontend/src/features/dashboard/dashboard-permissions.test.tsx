import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NotificationSummary } from "./NotificationSummary";
import { AuditSummary } from "./AuditSummary";
const mocks = vi.hoisted(() => ({
  unread: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useUnreadCount: mocks.unread,
}));
vi.mock("@/hooks/useAuditLogs", () => ({
  useAuditLogs: mocks.audit,
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.unread.mockReturnValue({
    isPending: false,
    isError: false,
    data: { unreadCount: 7 },
  });
  mocks.audit.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      items: [],
      pagination: {
        page: 1,
        limit: 1,
        total: 25,
        totalPages: 25,
      },
    },
  });
});
describe("Dashboard notification permissions", () => {
  it.each(["organization", "manager", "member"])(
    "loads notifications for %s",
    workspace => {
      render(
        <NotificationSummary
          organizationId={organizationId}
          workspace={workspace}
        />
      );
      expect(mocks.unread).toHaveBeenCalledWith(organizationId);
      expect(screen.getByText("7")).toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: "Open notification center",
        })
      ).toHaveAttribute("href", `/${workspace}/notifications`);
    }
  );
  it.each(["auditor", "platform", "unknown"])(
    "does not query notifications for %s",
    workspace => {
      render(
        <NotificationSummary
          organizationId={organizationId}
          workspace={workspace}
        />
      );
      expect(mocks.unread).not.toHaveBeenCalled();
    }
  );
});
describe("Dashboard audit permissions", () => {
  it.each(["organization", "auditor"])(
    "loads audit metrics for %s",
    workspace => {
      render(
        <AuditSummary
          organizationId={organizationId}
          workspace={workspace}
        />
      );
      expect(mocks.audit).toHaveBeenCalledWith(
        organizationId,
        { page: 1, limit: 1 }
      );
      expect(mocks.audit).toHaveBeenCalledWith(
        organizationId,
        { page: 1, limit: 1, outcome: "FAILURE" }
      );
      expect(mocks.audit).toHaveBeenCalledWith(
        organizationId,
        { page: 1, limit: 1, outcome: "DENIED" }
      );
      expect(
        screen.getByRole("link", { name: "Review audit logs" })
      ).toHaveAttribute("href", `/${workspace}/audit-logs`);
    }
  );
  it.each(["manager", "member", "platform", "unknown"])(
    "does not query audit records for %s",
    workspace => {
      render(
        <AuditSummary
          organizationId={organizationId}
          workspace={workspace}
        />
      );
      expect(mocks.audit).not.toHaveBeenCalled();
    }
  );
});
