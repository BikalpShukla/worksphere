import { render, screen } from "@testing-library/react";
import {
  describe,
  expect,
  it,
  vi,
  beforeEach,
} from "vitest";
import {
  WorkspaceNotificationIndicator,
} from "./WorkspaceNotificationIndicator";
const mocks = vi.hoisted(() => ({
  useAppSelector: vi.fn(),
  indicator: vi.fn(),
}));
vi.mock("@/store/hooks", () => ({
  useAppSelector: mocks.useAppSelector,
}));
vi.mock("./NotificationIndicator", () => ({
  NotificationIndicator: (props: {
    organizationId: string;
    workspace: string;
  }) => {
    mocks.indicator(props);
    return <span>Notification indicator</span>;
  },
}));
const organizationId =
  "11111111-1111-4111-8111-111111111111";
describe("WorkspaceNotificationIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAppSelector.mockReturnValue(organizationId);
  });
  it.each(["organization", "manager", "member"])(
    "renders notifications for %s",
    workspace => {
      render(
        <WorkspaceNotificationIndicator workspace={workspace} />
      );
      expect(mocks.indicator).toHaveBeenCalledWith({
        organizationId,
        workspace,
      });
      expect(
        screen.getByText("Notification indicator")
      ).toBeInTheDocument();
    }
  );
  it.each(["auditor", "platform", "unknown"])(
    "prevents notification queries for %s",
    workspace => {
      render(
        <WorkspaceNotificationIndicator workspace={workspace} />
      );
      expect(mocks.indicator).not.toHaveBeenCalled();
    }
  );
  it("requires a selected organization", () => {
    mocks.useAppSelector.mockReturnValue(null);
    render(
      <WorkspaceNotificationIndicator workspace="manager" />
    );
    expect(mocks.indicator).not.toHaveBeenCalled();
  });
});
