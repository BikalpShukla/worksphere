import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotificationIndicator } from "./NotificationIndicator";
const mocks = vi.hoisted(() => ({
  useUnreadCount: vi.fn(),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useUnreadCount: mocks.useUnreadCount,
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
describe("NotificationIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useUnreadCount.mockReturnValue({
      data: { unreadCount: 0 },
    });
  });
  it("uses the selected organization scope", () => {
    render(
      <NotificationIndicator
        organizationId={organizationId}
        workspace="manager"
      />
    );
    expect(mocks.useUnreadCount).toHaveBeenCalledWith(organizationId);
  });
  it.each(["organization", "manager", "member", "auditor"])(
    "links to the %s notification center",
    workspace => {
      render(
        <NotificationIndicator
          organizationId={organizationId}
          workspace={workspace}
        />
      );
      expect(screen.getByRole("link")).toHaveAttribute(
        "href",
        `/${workspace}/notifications`
      );
    }
  );
  it("displays unread notification count", () => {
    mocks.useUnreadCount.mockReturnValue({
      data: { unreadCount: 7 },
    });
    render(
      <NotificationIndicator
        organizationId={organizationId}
        workspace="manager"
      />
    );
    expect(
      screen.getByRole("link", { name: "Notifications, 7 unread" })
    ).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });
  it("caps the visual badge at 99+", () => {
    mocks.useUnreadCount.mockReturnValue({
      data: { unreadCount: 125 },
    });
    render(
      <NotificationIndicator
        organizationId={organizationId}
        workspace="member"
      />
    );
    expect(screen.getByText("99+")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Notifications, 125 unread" })
    ).toBeInTheDocument();
  });
  it("does not display a zero badge", () => {
    render(
      <NotificationIndicator
        organizationId={organizationId}
        workspace="member"
      />
    );
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });
  it("handles unavailable unread count", () => {
    mocks.useUnreadCount.mockReturnValue({
      data: undefined,
    });
    render(
      <NotificationIndicator
        organizationId={organizationId}
        workspace="member"
      />
    );
    expect(
      screen.getByRole("link", { name: "Notifications" })
    ).toBeInTheDocument();
  });
});
