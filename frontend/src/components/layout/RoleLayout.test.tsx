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
  WorkspaceNotificationIndicator: () => null,
}));