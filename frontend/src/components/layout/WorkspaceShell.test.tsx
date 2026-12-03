import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WorkspaceShell } from "./WorkspaceShell";
describe("WorkspaceShell", () => {
  it("renders children and starts expanded", () => {
    render(
      <WorkspaceShell>
        <div>Dashboard content</div>
      </WorkspaceShell>
    );
    expect(
      screen.getByText("Dashboard content")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" })
    ).toHaveAttribute("aria-expanded", "true");
  });
  it("collapses the sidebar", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceShell>
        <div>Dashboard content</div>
      </WorkspaceShell>
    );
    await user.click(
      screen.getByRole("button", { name: "Collapse sidebar" })
    );
    expect(
      screen.getByRole("button", { name: "Expand sidebar" })
    ).toHaveAttribute("aria-expanded", "false");
  });
  it("expands the sidebar again", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceShell>
        <div>Dashboard content</div>
      </WorkspaceShell>
    );
    await user.click(
      screen.getByRole("button", { name: "Collapse sidebar" })
    );
    await user.click(
      screen.getByRole("button", { name: "Expand sidebar" })
    );
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" })
    ).toHaveAttribute("aria-expanded", "true");
  });
  it("preserves mounted content while toggling", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceShell>
        <input aria-label="Draft task" />
      </WorkspaceShell>
    );
    const input = screen.getByRole("textbox", {
      name: "Draft task",
    });
    await user.type(input, "My unfinished task");
    await user.click(
      screen.getByRole("button", { name: "Collapse sidebar" })
    );
    expect(
      screen.getByRole("textbox", { name: "Draft task" })
    ).toBe(input);
    expect(input).toHaveValue("My unfinished task");
  });
});
