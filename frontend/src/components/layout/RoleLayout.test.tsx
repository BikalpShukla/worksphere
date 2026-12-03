import { vi } from "vitest";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import RoleLayout from "@/components/layout/RoleLayout";

describe("RoleLayout Component", () => {
  it("renders WorkSphere branding", () => {
    render(
      <RoleLayout role="Platform Administrator">
        <div>Dashboard Content</div>
      </RoleLayout>
    );

    expect(
      screen.getByRole("link", { name: "WorkSphere" })
    ).toBeInTheDocument();
  });

  it.each([
    ["Platform Administrator", "/platform/dashboard"],
    ["Organization Owner", "/organization/dashboard"],
    ["Project Manager", "/manager/dashboard"],
    ["Team Member", "/member/dashboard"],
  ] as const)(
    "renders the correct layout and navigation for %s",
    (role, dashboardPath) => {
      render(
        <RoleLayout role={role}>
          <div>Dashboard Content</div>
        </RoleLayout>
      );

      expect(
        screen.getByText(role)
      ).toBeInTheDocument();

      expect(
        screen.getByRole("link", { name: "Dashboard" })
      ).toHaveAttribute("href", dashboardPath);

      expect(
        screen.getByRole("link", { name: "WorkSphere" })
      ).toHaveAttribute("href", dashboardPath);
    }
  );

  it("renders children inside the main content area", () => {
    render(
      <RoleLayout role="Team Member">
        <h1>My Dashboard</h1>
      </RoleLayout>
    );

    expect(
      screen.getByRole("main")
    ).toContainElement(
      screen.getByRole("heading", {
        name: "My Dashboard",
      })
    );

    expect(
      screen.getByRole("main")
    ).toHaveAttribute("id", "main-content");
  });

  it("renders accessible navigation and header landmarks", () => {
    render(
      <RoleLayout role="Organization Owner">
        <div>Dashboard Content</div>
      </RoleLayout>
    );

    expect(
      screen.getByRole("banner")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("navigation", {
        name: "Main navigation",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("main")
    ).toBeInTheDocument();
  });

  it("supports keyboard navigation", async () => {
    const user = userEvent.setup();

    render(
      <RoleLayout role="Project Manager">
        <div>Dashboard Content</div>
      </RoleLayout>
    );

    await user.tab();

    expect(
      screen.getByRole("link", { name: "WorkSphere" })
    ).toHaveFocus();

    await user.tab();

    expect(
      screen.getByRole("link", { name: "Dashboard" })
    ).toHaveFocus();
  });
});
vi.mock("@/features/notifications/WorkspaceNotificationIndicator", () => ({
  WorkspaceNotificationIndicator: () => <span data-testid="notification-indicator" />,
}));
describe("RoleLayout notification permissions", () => {
  it.each([
    ["Organization Owner", "/organization/notifications"],
    ["Project Manager", "/manager/notifications"],
    ["Team Member", "/member/notifications"],
  ] as const)(
    "shows notifications for %s",
    (role, href) => {
      render(
        <RoleLayout role={role}>
          <div>Content</div>
        </RoleLayout>
      );
      expect(
        screen.getByRole("link", { name: "Notifications" })
      ).toHaveAttribute("href", href);
      expect(
        screen.getByTestId("notification-indicator")
      ).toBeInTheDocument();
    }
  );
  it.each([
    "Auditor",
    "Platform Administrator",
  ] as const)(
    "hides notifications for %s",
    role => {
      render(
        <RoleLayout role={role}>
          <div>Content</div>
        </RoleLayout>
      );
      expect(
        screen.queryByRole("link", { name: "Notifications" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("notification-indicator")
      ).not.toBeInTheDocument();
    }
  );
  it("preserves Auditor project navigation", () => {
    render(
      <RoleLayout role="Auditor">
        <div>Content</div>
      </RoleLayout>
    );
    expect(
      screen.getByRole("link", { name: "Projects" })
    ).toHaveAttribute("href", "/auditor/projects");
  });
});