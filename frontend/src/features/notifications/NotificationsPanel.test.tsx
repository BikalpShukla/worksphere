import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotificationsPanel } from "./NotificationsPanel";
const mocks = vi.hoisted(() => ({
  useNotifications: vi.fn(),
  useMarkNotificationAsRead: vi.fn(),
  useMarkAllNotificationsAsRead: vi.fn(),
  readOne: vi.fn(),
  readAll: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: mocks.useNotifications,
  useMarkNotificationAsRead: mocks.useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead: mocks.useMarkAllNotificationsAsRead,
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
const notification = {
  id: "22222222-2222-4222-8222-222222222222",
  type: "IN_APP",
  title: "Task assigned",
  message: "A task has been assigned to you.",
  activityEventId: null,
  workflowRuleId: null,
  sentAt: "2026-12-01T10:00:00.000Z",
  readAt: null,
  createdAt: "2026-12-01T10:00:00.000Z",
};
function queryResult(items = [notification], unreadCount = 1) {
  return {
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: mocks.refetch,
    data: {
      items,
      unreadCount,
      pagination: {
        page: 1,
        limit: 20,
        total: items.length,
        totalPages: items.length ? 1 : 0,
      },
    },
  };
}
describe("NotificationsPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useNotifications.mockReturnValue(queryResult());
    mocks.readOne.mockResolvedValue({});
    mocks.readAll.mockResolvedValue({});
    mocks.useMarkNotificationAsRead.mockReturnValue({
      isPending: false,
      mutateAsync: mocks.readOne,
    });
    mocks.useMarkAllNotificationsAsRead.mockReturnValue({
      isPending: false,
      mutateAsync: mocks.readAll,
    });
  });
  function mount() {
    return render(
      <NotificationsPanel organizationId={organizationId} />
    );
  }
  it("loads notifications within the selected organization", () => {
    mount();
    expect(mocks.useNotifications).toHaveBeenCalledWith(
      organizationId,
      { page: 1, limit: 20 }
    );
  });
  it("renders notification title and message", () => {
    mount();
    expect(screen.getByText(notification.title)).toBeInTheDocument();
    expect(screen.getByText(notification.message)).toBeInTheDocument();
  });
  it("renders an empty notification state", () => {
    mocks.useNotifications.mockReturnValue(queryResult([], 0));
    mount();
    expect(screen.getByText("No notifications")).toBeInTheDocument();
  });
  it("filters unread notifications", () => {
    mount();
    fireEvent.click(screen.getByLabelText("Unread only"));
    expect(mocks.useNotifications).toHaveBeenLastCalledWith(
      organizationId,
      { page: 1, limit: 20, unreadOnly: true }
    );
  });
  it("marks a single notification as read", async () => {
    mount();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Mark Task assigned as read",
      })
    );
    await waitFor(() => {
      expect(mocks.readOne).toHaveBeenCalledWith(notification.id);
    });
  });
  it("marks all notifications as read", async () => {
    mount();
    fireEvent.click(
      screen.getByRole("button", { name: "Mark all as read" })
    );
    await waitFor(() => {
      expect(mocks.readAll).toHaveBeenCalledTimes(1);
    });
  });
  it("disables mark-all when there are no unread notifications", () => {
    mocks.useNotifications.mockReturnValue(queryResult([], 0));
    mount();
    expect(
      screen.getByRole("button", { name: "Mark all as read" })
    ).toBeDisabled();
  });
  it("refreshes notifications", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
  it("displays mutation failures", async () => {
    mocks.readOne.mockRejectedValue(new Error("Notification update failed"));
    mount();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Mark Task assigned as read",
      })
    );
    expect(
      await screen.findByText("Notification update failed")
    ).toBeInTheDocument();
  });
  it("disables read operations while a mutation is pending", () => {
    mocks.useMarkNotificationAsRead.mockReturnValue({
      isPending: true,
      mutateAsync: mocks.readOne,
    });
    mount();
    expect(
      screen.getByRole("button", {
        name: "Mark Task assigned as read",
      })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Mark all as read" })
    ).toBeDisabled();
  });
});
